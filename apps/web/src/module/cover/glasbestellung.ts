import { anlageAusJson, anlageGlas, anlageHoehen, anlageScheiben, glasPositionen, leereAusfuehrung, type GlasEintrag, type GlasPosition, type GlasScheibe } from "@sio/cover";
import { coverAnlage, coverGlasbestellung, coverGlasbestellungScheibe, projekt, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { istLieferant, kontaktNamen } from "../kontakte/kontakte";
import { artikelKurz, heute } from "../material/artikel";
import type { BestellStatus } from "../material/bestellung";
import { projektnummerText } from "../projekte/projekte";
import { glasRegeln, systemeFuerAnlage } from "./anlage";
import { auswahlListe } from "./auswahl";
import { bearbeitungsarten } from "./bearbeitungsarten";

/**
 * Glasbestellung (Ci40 «Einkauf → Glas»): Scheiben aus COVER-Anlagen an einen Glaslieferanten, gleiche Scheiben
 * als eine Position, Bohrbilder der Verschlüsse mit Zeichnung (Burak 18.12.2026). Eine Scheibe, die schon in einer
 * nicht stornierten Glasbestellung steht, gilt als bestellt und wird nicht nochmals vorgeschlagen.
 * Rechte wie Materialbestellung (Material bearbeiten).
 */

const UUID = /^[0-9a-f-]{36}$/i;
const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung für Bestellungen." } as const;

export function darfGlasBestellen(rollen: Ausfuehrend["rollen"]): boolean {
  return darf(rollen, "material", "bearbeiten");
}

const scheibenKey = (anlageId: string, seite: number, paneel: number) => `${anlageId}:${seite}:${paneel}`;

/** Gespeicherter Stand einer bestellten Scheibe */
interface ScheibenDaten extends Omit<GlasEintrag, "scheibe"> {
  scheibe: GlasScheibe;
}

export interface AnlageGlas {
  anlageId: string;
  projektId: string;
  /** «Projektnummer Bezeichnung» */
  anlage: string;
  projektStatus: string;
  glastypId: string;
  glastyp: string;
  glasstaerke: number | null;
  waermebehandlung: string | null;
  scheiben: GlasScheibe[];
  /** Scheiben, die schon bestellt sind (Schlüssel seite:paneel) */
  bestellt: Set<string>;
  offen: string[];
}

/** Scheiben, die schon in nicht stornierten Glasbestellungen stehen. */
async function bereitsBestellt(db: Db, anlageIds: string[]): Promise<Set<string>> {
  if (!anlageIds.length) return new Set();
  const z = await db
    .select({ a: coverGlasbestellungScheibe.anlageId, s: coverGlasbestellungScheibe.seite, p: coverGlasbestellungScheibe.paneel })
    .from(coverGlasbestellungScheibe)
    .innerJoin(coverGlasbestellung, eq(coverGlasbestellung.id, coverGlasbestellungScheibe.bestellungId))
    .where(and(inArray(coverGlasbestellungScheibe.anlageId, anlageIds), ne(coverGlasbestellung.status, "storniert")));
  return new Set(z.map((x) => scheibenKey(x.a, x.s, x.p)));
}

/**
 * Scheiben der Anlagen rechnen (ohne Ids: alle Anlagen). Fehlt eine Vorgabe, kommt der Name zurück.
 */
export async function glasDerAnlagen(db: Db, anlageIds?: string[]): Promise<{ ok: true; anlagen: AnlageGlas[] } | { ok: false; fehlt: string }> {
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
  const [systeme, auswahl, arten, kurz, bestellt] = await Promise.all([
    systemeFuerAnlage(db, true),
    auswahlListe(db),
    bearbeitungsarten(db),
    artikelKurz(db, [...new Set(r.map((x) => x.a.glastypId))]),
    bereitsBestellt(db, r.map((x) => x.a.id)),
  ]);
  const auswahlNachId = new Map(auswahl.map((e) => [e.id, e]));
  const artName = new Map(arten.map((b) => [b.nummer, b.name]));
  const anlagen = r.map(({ a, p }) => {
    const eingabe = anlageAusJson(a.eingabe) ?? { hoehe: a.hoehe, seiten: [], ausfuehrung: leereAusfuehrung() };
    const glasstaerke = systeme.find((s) => s.id === a.systemId)?.glastypen.find((g) => g.id === a.glastypId)?.glasstaerke ?? null;
    const gr = { ...regeln.regeln, glasstaerke };
    const { scheiben, offen } = anlageScheiben({
      eingabe,
      glas: anlageGlas(eingabe, gr),
      glasHoehe: anlageHoehen(eingabe.hoehe, gr).glas,
      glasRundung: gr.glasRundung,
      verschluss: (id) => {
        const e = auswahlNachId.get(id);
        return e && e.kategorie === "verschluss" ? { name: e.bezeichnung, bearbeitungen: e.bearbeitungen } : null;
      },
      bearbeitungName: (n) => artName.get(n) ?? `Bearbeitung ${n}`,
    });
    if (!eingabe.seiten.length) offen.push("Anlage ohne Seiten.");
    const g = kurz.get(a.glastypId);
    const w = eingabe.ausfuehrung.waermebehandlung ? auswahlNachId.get(eingabe.ausfuehrung.waermebehandlung)?.bezeichnung ?? null : null;
    return {
      anlageId: a.id,
      projektId: p.id,
      anlage: `${projektnummerText(p)} ${a.bezeichnung}`,
      projektStatus: p.status,
      glastypId: a.glastypId,
      glastyp: g ? `${g.nummer} ${g.bezeichnung}` : "?",
      glasstaerke,
      waermebehandlung: w,
      scheiben,
      bestellt: new Set(scheiben.filter((s) => bestellt.has(scheibenKey(a.id, s.seite, s.paneel))).map((s) => `${s.seite}:${s.paneel}`)),
      offen,
    };
  });
  return { ok: true, anlagen };
}

export interface GlasbestellungEingabe {
  lieferantId: string;
  anlageIds: string[];
  liefertermin: string | null;
  bemerkung: string | null;
}

/**
 * Legt eine Glasbestellung (Entwurf) mit allen noch nicht bestellten Scheiben der gewählten Anlagen an.
 * Anlagen mit offenen Punkten (Glasmasse nicht gerechnet, Griffposition fehlt) werden abgewiesen, damit keine
 * Scheibe mit falschem Mass oder ohne Bohrbild bestellt wird.
 */
export async function glasbestellungAnlegen(db: Db, wer: Ausfuehrend, e: GlasbestellungEingabe): Promise<Ergebnis<{ id: string; nummer: number; scheiben: number }>> {
  if (!darfGlasBestellen(wer.rollen)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(e.lieferantId) || !(await istLieferant(db, e.lieferantId))) return { ok: false, fehler: "Lieferant nicht gefunden (Kontakt mit Rolle Lieferant)." };
  if (e.liefertermin && (!/^\d{4}-\d{2}-\d{2}$/.test(e.liefertermin) || Number.isNaN(Date.parse(e.liefertermin)))) return { ok: false, fehler: "Ungültiges Datum." };
  const ids = [...new Set(e.anlageIds)];
  if (!ids.length || ids.some((x) => !UUID.test(x))) return { ok: false, fehler: "Keine Anlage gewählt." };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    // gleichzeitige Bestellungen derselben Anlagen nacheinander
    await tx.select({ id: coverAnlage.id }).from(coverAnlage).where(inArray(coverAnlage.id, ids)).for("update");
    const g = await glasDerAnlagen(t, ids);
    if (!g.ok) return { ok: false, fehler: `Vorgabe fehlt: ${g.fehlt}.` } as const;
    if (g.anlagen.length !== ids.length) return { ok: false, fehler: "Anlage nicht gefunden." } as const;
    const fehler = g.anlagen.flatMap((a) => a.offen.map((o) => `${a.anlage}: ${o}`));
    if (fehler.length) return { ok: false, fehler: fehler.join(" ") } as const;
    const werte = g.anlagen.flatMap((a) =>
      a.scheiben
        .filter((s) => !a.bestellt.has(`${s.seite}:${s.paneel}`))
        .map((s) => ({
          anlageId: a.anlageId,
          seite: s.seite,
          paneel: s.paneel,
          glastypId: a.glastypId,
          breite: s.breite,
          hoehe: s.hoehe,
          daten: { anlage: a.anlage, glastyp: a.glastyp, glasstaerke: a.glasstaerke, waermebehandlung: a.waermebehandlung, scheibe: s } satisfies ScheibenDaten,
        })),
    );
    if (!werte.length) return { ok: false, fehler: "Alle Scheiben dieser Anlagen sind schon bestellt." } as const;
    const [neu] = await tx
      .insert(coverGlasbestellung)
      .values({ lieferantId: e.lieferantId, datum: heute(), liefertermin: e.liefertermin || null, bemerkung: e.bemerkung?.trim() || null, erstelltVon: wer.id })
      .returning({ id: coverGlasbestellung.id, nummer: coverGlasbestellung.nummer });
    await tx.insert(coverGlasbestellungScheibe).values(werte.map((w) => ({ ...w, bestellungId: neu!.id })));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_glasbestellung_angelegt", objektTyp: "cover_glasbestellung", objektId: neu!.id, details: { nummer: neu!.nummer, anlagen: ids, scheiben: werte.length } });
    return { ok: true, wert: { ...neu!, scheiben: werte.length } } as const;
  });
}

/**
 * Status: Entwurf → bestellt; bestellt → erledigt (Glas geliefert); Entwurf oder bestellt → storniert
 * (die Scheiben werden wieder frei und erscheinen in der nächsten Bestellung).
 */
export async function glasbestellungStatusSetzen(db: Db, wer: Ausfuehrend, id: string, ziel: "bestellt" | "erledigt" | "storniert"): Promise<Ergebnis<null>> {
  if (!darfGlasBestellen(wer.rollen)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(id)) return { ok: false, fehler: "Bestellung nicht gefunden." };
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(coverGlasbestellung).where(eq(coverGlasbestellung.id, id)).for("update").limit(1);
    if (!b) return { ok: false, fehler: "Bestellung nicht gefunden." } as const;
    const erlaubt: Record<typeof ziel, BestellStatus[]> = { bestellt: ["entwurf"], erledigt: ["bestellt"], storniert: ["entwurf", "bestellt"] };
    if (!erlaubt[ziel].includes(b.status)) return { ok: false, fehler: "Dieser Statuswechsel ist nicht möglich." } as const;
    await tx
      .update(coverGlasbestellung)
      .set(ziel === "bestellt" ? { status: ziel, bestelltAm: new Date(), datum: heute() } : { status: ziel })
      .where(eq(coverGlasbestellung.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: `cover_glasbestellung_${ziel}`, objektTyp: "cover_glasbestellung", objektId: id, details: { nummer: b.nummer } });
    return { ok: true, wert: null } as const;
  });
}

export interface GlasbestellungDaten {
  id: string;
  nummer: number;
  status: BestellStatus;
  datum: string;
  liefertermin: string | null;
  bemerkung: string | null;
  lieferantId: string;
  lieferant: string;
  anlagen: string[];
  scheiben: number;
  positionen: GlasPosition[];
}

export async function glasbestellungLesen(db: Db, id: string): Promise<GlasbestellungDaten | null> {
  if (!UUID.test(id)) return null;
  const [b] = await db.select().from(coverGlasbestellung).where(eq(coverGlasbestellung.id, id)).limit(1);
  if (!b) return null;
  const z = await db
    .select({ daten: coverGlasbestellungScheibe.daten })
    .from(coverGlasbestellungScheibe)
    .where(eq(coverGlasbestellungScheibe.bestellungId, id))
    .orderBy(asc(coverGlasbestellungScheibe.seite), asc(coverGlasbestellungScheibe.paneel));
  const eintraege = z.map((x) => x.daten as ScheibenDaten);
  const name = (await kontaktNamen(db, [b.lieferantId])).get(b.lieferantId)?.name ?? "";
  return {
    id: b.id,
    nummer: b.nummer,
    status: b.status,
    datum: b.datum,
    liefertermin: b.liefertermin,
    bemerkung: b.bemerkung,
    lieferantId: b.lieferantId,
    lieferant: name,
    anlagen: [...new Set(eintraege.map((e) => e.anlage))],
    scheiben: eintraege.length,
    positionen: glasPositionen(eintraege),
  };
}

export async function glasbestellungenListe(db: Db) {
  const r = await db
    .select({
      id: coverGlasbestellung.id,
      nummer: coverGlasbestellung.nummer,
      status: coverGlasbestellung.status,
      datum: coverGlasbestellung.datum,
      liefertermin: coverGlasbestellung.liefertermin,
      lieferantId: coverGlasbestellung.lieferantId,
      scheiben: sql<number>`(select count(*)::int from "cover_glasbestellung_scheibe" s where s."bestellung_id" = "cover_glasbestellung"."id")`,
    })
    .from(coverGlasbestellung)
    .orderBy(desc(coverGlasbestellung.nummer))
    .limit(200);
  const namen = await kontaktNamen(db, [...new Set(r.map((x) => x.lieferantId))]);
  return r.map((x) => ({ ...x, lieferant: namen.get(x.lieferantId)?.name ?? "" }));
}
