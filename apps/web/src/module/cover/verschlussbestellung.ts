import { anlageAusJson, anlageHoehen, anlageVerschlussTeile, leereAusfuehrung, verschlussPositionen, type VerschlussEintrag, type VerschlussPosition, type VerschlussTeil } from "@sio/cover";
import { coverAnlage, coverGlasbestellung, coverGlasbestellungScheibe, coverVerschlussbestellung, coverVerschlussbestellungTeil, projekt, protokoll, type Db } from "@sio/db";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { istLieferant, kontaktNamen } from "../kontakte/kontakte";
import { heute } from "../material/artikel";
import type { BestellStatus } from "../material/bestellung";
import { projektnummerText } from "../projekte/projekte";
import { glasRegeln } from "./anlage";
import { auswahlListe } from "./auswahl";
import { darfGlasBestellen } from "./glasbestellung";

/**
 * Bestellung Seil und Drehgriff (Ci40 «Einkauf → Seil / Drehgriff»): je Öffnungsflügel mit Verschluss der
 * Einkaufsgruppe Seil oder Drehgriff ein Teil, gleiche Teile als eine Position (Ci40 Locks4Purchase).
 * Ein Teil in einer nicht stornierten Bestellung gilt als bestellt. Rechte wie Materialbestellung.
 */

export type VerschlussGruppe = "seil" | "drehgriff";
export const VERSCHLUSS_GRUPPE_NAMEN: Record<VerschlussGruppe, string> = { seil: "Seil", drehgriff: "Drehgriff" };

const UUID = /^[0-9a-f-]{36}$/i;
const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung für Bestellungen." } as const;
const key = (anlageId: string, seite: number, paneel: number) => `${anlageId}:${seite}:${paneel}`;

export interface AnlageVerschluss {
  anlageId: string;
  anlage: string;
  teile: VerschlussTeil[];
  /** schon bestellt, Schlüssel seite:paneel */
  bestellt: Set<string>;
  offen: string[];
}

async function bereitsBestellt(db: Db, anlageIds: string[]): Promise<Set<string>> {
  if (!anlageIds.length) return new Set();
  const z = await db
    .select({ a: coverVerschlussbestellungTeil.anlageId, s: coverVerschlussbestellungTeil.seite, p: coverVerschlussbestellungTeil.paneel })
    .from(coverVerschlussbestellungTeil)
    .innerJoin(coverVerschlussbestellung, eq(coverVerschlussbestellung.id, coverVerschlussbestellungTeil.bestellungId))
    .where(and(inArray(coverVerschlussbestellungTeil.anlageId, anlageIds), ne(coverVerschlussbestellung.status, "storniert")));
  return new Set(z.map((x) => key(x.a, x.s, x.p)));
}

/** Bestellteile der Anlagen (ohne Ids: alle). Glashöhe aus den Vorgaben; fehlt eine, kommt ihr Name zurück. */
export async function verschlussTeileDerAnlagen(db: Db, anlageIds?: string[]): Promise<{ ok: true; anlagen: AnlageVerschluss[] } | { ok: false; fehlt: string }> {
  const regeln = await glasRegeln(db);
  if (!regeln.ok) return regeln;
  const ids = anlageIds?.filter((x) => UUID.test(x));
  const r = await db
    .select({ a: coverAnlage, p: projekt })
    .from(coverAnlage)
    .innerJoin(projekt, eq(projekt.id, coverAnlage.projektId))
    .where(ids ? (ids.length ? inArray(coverAnlage.id, ids) : sql`false`) : undefined)
    .orderBy(desc(projekt.jahr), desc(projekt.laufnummer), asc(coverAnlage.erstelltAm));
  if (!r.length) return { ok: true, anlagen: [] };
  const [auswahl, bestellt] = await Promise.all([auswahlListe(db), bereitsBestellt(db, r.map((x) => x.a.id))]);
  const nachId = new Map(auswahl.filter((e) => e.kategorie === "verschluss").map((e) => [e.id, e]));
  return {
    ok: true,
    anlagen: r.map(({ a, p }) => {
      const eingabe = anlageAusJson(a.eingabe) ?? { hoehe: a.hoehe, seiten: [], ausfuehrung: leereAusfuehrung() };
      const { teile, offen } = anlageVerschlussTeile({
        eingabe,
        glasHoehe: anlageHoehen(eingabe.hoehe, regeln.regeln).glas,
        verschluss: (id) => {
          const e = nachId.get(id);
          return e ? { name: e.bezeichnung, einkauf: e.einkauf } : null;
        },
      });
      return {
        anlageId: a.id,
        anlage: `${projektnummerText(p)} ${a.bezeichnung}`,
        teile,
        bestellt: new Set(teile.filter((t) => bestellt.has(key(a.id, t.seite, t.paneel))).map((t) => `${t.seite}:${t.paneel}`)),
        offen,
      };
    }),
  };
}

export interface VerschlussbestellungEingabe {
  lieferantId: string;
  gruppe: VerschlussGruppe;
  anlageIds: string[];
  liefertermin: string | null;
  bemerkung: string | null;
}

/** Legt eine Bestellung (Entwurf) mit allen noch nicht bestellten Teilen der Gruppe an; Anlagen mit offenen Punkten werden abgewiesen. */
export async function verschlussbestellungAnlegen(db: Db, wer: Ausfuehrend, e: VerschlussbestellungEingabe): Promise<Ergebnis<{ id: string; nummer: number; teile: number }>> {
  if (!darfGlasBestellen(wer.rollen)) return KEINE_BERECHTIGUNG;
  if (e.gruppe !== "seil" && e.gruppe !== "drehgriff") return { ok: false, fehler: "Seil oder Drehgriff wählen." };
  if (!UUID.test(e.lieferantId) || !(await istLieferant(db, e.lieferantId))) return { ok: false, fehler: "Lieferant nicht gefunden (Kontakt mit Rolle Lieferant)." };
  if (e.liefertermin && (!/^\d{4}-\d{2}-\d{2}$/.test(e.liefertermin) || Number.isNaN(Date.parse(e.liefertermin)))) return { ok: false, fehler: "Ungültiges Datum." };
  const ids = [...new Set(e.anlageIds)];
  if (!ids.length || ids.some((x) => !UUID.test(x))) return { ok: false, fehler: "Keine Anlage gewählt." };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await tx.select({ id: coverAnlage.id }).from(coverAnlage).where(inArray(coverAnlage.id, ids)).for("update");
    const g = await verschlussTeileDerAnlagen(t, ids);
    if (!g.ok) return { ok: false, fehler: `Vorgabe fehlt: ${g.fehlt}.` } as const;
    if (g.anlagen.length !== ids.length) return { ok: false, fehler: "Anlage nicht gefunden." } as const;
    const fehler = g.anlagen.flatMap((a) => a.offen.map((o) => `${a.anlage}: ${o}`));
    if (fehler.length) return { ok: false, fehler: fehler.join(" ") } as const;
    const werte = g.anlagen.flatMap((a) =>
      a.teile
        .filter((x) => x.gruppe === e.gruppe && !a.bestellt.has(`${x.seite}:${x.paneel}`))
        .map((x) => ({ anlageId: a.anlageId, seite: x.seite, paneel: x.paneel, daten: { anlage: a.anlage, teil: x } satisfies VerschlussEintrag })),
    );
    if (!werte.length) return { ok: false, fehler: `Keine offenen ${VERSCHLUSS_GRUPPE_NAMEN[e.gruppe]}-Teile in diesen Anlagen.` } as const;
    const [neu] = await tx
      .insert(coverVerschlussbestellung)
      .values({ lieferantId: e.lieferantId, gruppe: e.gruppe, datum: heute(), liefertermin: e.liefertermin || null, bemerkung: e.bemerkung?.trim() || null, erstelltVon: wer.id })
      .returning({ id: coverVerschlussbestellung.id, nummer: coverVerschlussbestellung.nummer });
    await tx.insert(coverVerschlussbestellungTeil).values(werte.map((w) => ({ ...w, bestellungId: neu!.id })));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_verschlussbestellung_angelegt", objektTyp: "cover_verschlussbestellung", objektId: neu!.id, details: { nummer: neu!.nummer, gruppe: e.gruppe, anlagen: ids, teile: werte.length } });
    return { ok: true, wert: { ...neu!, teile: werte.length } } as const;
  });
}

/** Status wie Glasbestellung: Entwurf → bestellt → erledigt (geliefert); Entwurf oder bestellt → storniert. */
export async function verschlussbestellungStatusSetzen(db: Db, wer: Ausfuehrend, id: string, ziel: "bestellt" | "erledigt" | "storniert"): Promise<Ergebnis<null>> {
  if (!darfGlasBestellen(wer.rollen)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(id)) return { ok: false, fehler: "Bestellung nicht gefunden." };
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(coverVerschlussbestellung).where(eq(coverVerschlussbestellung.id, id)).for("update").limit(1);
    if (!b) return { ok: false, fehler: "Bestellung nicht gefunden." } as const;
    const erlaubt: Record<typeof ziel, BestellStatus[]> = { bestellt: ["entwurf"], erledigt: ["bestellt"], storniert: ["entwurf", "bestellt"] };
    if (!erlaubt[ziel].includes(b.status)) return { ok: false, fehler: "Dieser Statuswechsel ist nicht möglich." } as const;
    await tx
      .update(coverVerschlussbestellung)
      .set(ziel === "bestellt" ? { status: ziel, bestelltAm: new Date(), datum: heute() } : { status: ziel })
      .where(eq(coverVerschlussbestellung.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: `cover_verschlussbestellung_${ziel}`, objektTyp: "cover_verschlussbestellung", objektId: id, details: { nummer: b.nummer } });
    return { ok: true, wert: null } as const;
  });
}

export interface VerschlussbestellungDaten {
  id: string;
  nummer: number;
  gruppe: VerschlussGruppe;
  status: BestellStatus;
  datum: string;
  liefertermin: string | null;
  bemerkung: string | null;
  lieferantId: string;
  lieferant: string;
  anlagen: string[];
  teile: number;
  positionen: VerschlussPosition[];
}

export async function verschlussbestellungLesen(db: Db, id: string): Promise<VerschlussbestellungDaten | null> {
  if (!UUID.test(id)) return null;
  const [b] = await db.select().from(coverVerschlussbestellung).where(eq(coverVerschlussbestellung.id, id)).limit(1);
  if (!b) return null;
  const z = await db
    .select({ daten: coverVerschlussbestellungTeil.daten })
    .from(coverVerschlussbestellungTeil)
    .where(eq(coverVerschlussbestellungTeil.bestellungId, id))
    .orderBy(asc(coverVerschlussbestellungTeil.seite), asc(coverVerschlussbestellungTeil.paneel));
  const eintraege = z.map((x) => x.daten as VerschlussEintrag);
  const name = (await kontaktNamen(db, [b.lieferantId])).get(b.lieferantId)?.name ?? "";
  return {
    id: b.id,
    nummer: b.nummer,
    gruppe: b.gruppe as VerschlussGruppe,
    status: b.status,
    datum: b.datum,
    liefertermin: b.liefertermin,
    bemerkung: b.bemerkung,
    lieferantId: b.lieferantId,
    lieferant: name,
    anlagen: [...new Set(eintraege.map((e) => e.anlage))],
    teile: eintraege.length,
    positionen: verschlussPositionen(eintraege),
  };
}

export async function verschlussbestellungenListe(db: Db) {
  const r = await db
    .select({
      id: coverVerschlussbestellung.id,
      nummer: coverVerschlussbestellung.nummer,
      gruppe: coverVerschlussbestellung.gruppe,
      status: coverVerschlussbestellung.status,
      datum: coverVerschlussbestellung.datum,
      liefertermin: coverVerschlussbestellung.liefertermin,
      lieferantId: coverVerschlussbestellung.lieferantId,
      teile: sql<number>`(select count(*)::int from "cover_verschlussbestellung_teil" t where t."bestellung_id" = "cover_verschlussbestellung"."id")`,
    })
    .from(coverVerschlussbestellung)
    .orderBy(desc(coverVerschlussbestellung.nummer))
    .limit(200);
  const namen = await kontaktNamen(db, [...new Set(r.map((x) => x.lieferantId))]);
  return r.map((x) => ({ ...x, gruppe: x.gruppe as VerschlussGruppe, lieferant: namen.get(x.lieferantId)?.name ?? "" }));
}

/** Nicht stornierte Glas-, Seil- und Drehgriff-Bestellungen einer Anlage (Hinweis beim Ändern). */
export async function bestellungenZurAnlage(db: Db, anlageId: string): Promise<{ id: string; art: "glas" | VerschlussGruppe; nummer: number; status: BestellStatus }[]> {
  if (!UUID.test(anlageId)) return [];
  const [glas, verschluss] = await Promise.all([
    db
      .selectDistinct({ id: coverGlasbestellung.id, nummer: coverGlasbestellung.nummer, status: coverGlasbestellung.status })
      .from(coverGlasbestellungScheibe)
      .innerJoin(coverGlasbestellung, eq(coverGlasbestellung.id, coverGlasbestellungScheibe.bestellungId))
      .where(and(eq(coverGlasbestellungScheibe.anlageId, anlageId), ne(coverGlasbestellung.status, "storniert"))),
    db
      .selectDistinct({ id: coverVerschlussbestellung.id, nummer: coverVerschlussbestellung.nummer, status: coverVerschlussbestellung.status, gruppe: coverVerschlussbestellung.gruppe })
      .from(coverVerschlussbestellungTeil)
      .innerJoin(coverVerschlussbestellung, eq(coverVerschlussbestellung.id, coverVerschlussbestellungTeil.bestellungId))
      .where(and(eq(coverVerschlussbestellungTeil.anlageId, anlageId), ne(coverVerschlussbestellung.status, "storniert"))),
  ]);
  return [...glas.map((g) => ({ ...g, art: "glas" as const })), ...verschluss.map(({ gruppe, ...v }) => ({ ...v, art: gruppe as VerschlussGruppe }))].sort((x, y) => x.nummer - y.nummer);
}
