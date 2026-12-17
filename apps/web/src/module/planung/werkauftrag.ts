import { arbeitsgang, arbeitsplan, arbeitsplatz, protokoll, werkauftrag, werkauftragGang, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { vorgabezeitSekunden } from "./stammdaten";

/**
 * Werkauftrag (Soll-Konzept «Werkauftrag und Planung»): entsteht aus der abgeschlossenen AB,
 * genau einer je AB (Entscheid Burak 17.12.2026). Für jede AB-Position, deren Artikel einen aktiven
 * Arbeitsplan hat, werden die Arbeitsgänge übernommen und die Vorgabezeit für die AB-Menge berechnet.
 * Positionen ohne Arbeitsplan (Zubehör, Montage-Pauschalen) erzeugen keine Arbeitsgänge.
 */

const UUID = /^[0-9a-f-]{36}$/i;

/** Was der Werkauftrag von der AB braucht; das Belegmodul liefert es (keine Abhängigkeit Planung -> Belege). */
export interface AbDaten {
  id: string;
  nummer: number;
  projektId: string;
  liefertermin: string | null;
  positionen: { pos: number; artikelId: string | null; text: string; mengeTausendstel: number }[];
}

export async function werkauftragAnlegen(db: Db, wer: Ausfuehrend, ab: AbDaten): Promise<Ergebnis<{ id: string; ohnePlan: number[] }>> {
  if (!darf(wer.rollen, "werkauftrag_planung", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Werkauftrag/Planung." };
  const artikelIds = [...new Set(ab.positionen.map((p) => p.artikelId).filter((x): x is string => x !== null))];
  const plaene = artikelIds.length
    ? await db
        .select({ planId: arbeitsplan.id, artikelId: arbeitsplan.artikelId })
        .from(arbeitsplan)
        .where(and(inArray(arbeitsplan.artikelId, artikelIds), eq(arbeitsplan.aktiv, true)))
    : [];
  const planJeArtikel = new Map(plaene.map((p) => [p.artikelId!, p.planId]));
  const gaenge = plaene.length
    ? await db.select().from(arbeitsgang).where(inArray(arbeitsgang.arbeitsplanId, plaene.map((p) => p.planId))).orderBy(asc(arbeitsgang.position))
    : [];

  return db.transaction(async (tx) => {
    const vorhanden = await tx.select({ id: werkauftrag.id }).from(werkauftrag).where(eq(werkauftrag.abBelegId, ab.id));
    if (vorhanden.length) return { ok: false, fehler: `Zur AB ${ab.nummer} gibt es schon einen Werkauftrag.` } as const;
    const [wa] = await tx
      .insert(werkauftrag)
      .values({ projektId: ab.projektId, abBelegId: ab.id, abNummer: ab.nummer, liefertermin: ab.liefertermin, erstelltVon: wer.id })
      .returning({ id: werkauftrag.id });
    const ohnePlan: number[] = [];
    const zeilen = [];
    for (const p of ab.positionen) {
      const planId = p.artikelId ? planJeArtikel.get(p.artikelId) : undefined;
      if (!planId) {
        ohnePlan.push(p.pos);
        continue;
      }
      for (const g of gaenge.filter((x) => x.arbeitsplanId === planId)) {
        zeilen.push({
          werkauftragId: wa!.id,
          abPos: p.pos,
          produkt: p.text,
          mengeTausendstel: p.mengeTausendstel,
          position: g.position,
          bezeichnung: g.bezeichnung,
          arbeitsplatzId: g.arbeitsplatzId,
          vorgabeSekunden: vorgabezeitSekunden(g, p.mengeTausendstel),
        });
      }
    }
    if (zeilen.length) await tx.insert(werkauftragGang).values(zeilen);
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "werkauftrag_angelegt",
      objektTyp: "werkauftrag",
      objektId: wa!.id,
      details: { ab: ab.nummer, arbeitsgaenge: zeilen.length, ohnePlan },
    });
    return { ok: true, wert: { id: wa!.id, ohnePlan } } as const;
  });
}

export async function werkauftragZuAb(db: Db, abBelegId: string): Promise<{ id: string } | null> {
  if (!UUID.test(abBelegId)) return null;
  const [w] = await db.select({ id: werkauftrag.id }).from(werkauftrag).where(eq(werkauftrag.abBelegId, abBelegId)).limit(1);
  return w ?? null;
}

export interface WerkauftragGangZeile {
  id: string;
  abPos: number;
  produkt: string;
  mengeTausendstel: number;
  position: number;
  bezeichnung: string;
  arbeitsplatzId: string;
  arbeitsplatz: string;
  vorgabeSekunden: number;
  planWoche: string | null;
}

export async function werkauftragLesen(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [w] = await db.select().from(werkauftrag).where(eq(werkauftrag.id, id)).limit(1);
  if (!w) return null;
  const gaenge: WerkauftragGangZeile[] = await db
    .select({
      id: werkauftragGang.id,
      abPos: werkauftragGang.abPos,
      produkt: werkauftragGang.produkt,
      mengeTausendstel: werkauftragGang.mengeTausendstel,
      position: werkauftragGang.position,
      bezeichnung: werkauftragGang.bezeichnung,
      arbeitsplatzId: werkauftragGang.arbeitsplatzId,
      arbeitsplatz: arbeitsplatz.kuerzel,
      vorgabeSekunden: werkauftragGang.vorgabeSekunden,
      planWoche: werkauftragGang.planWoche,
    })
    .from(werkauftragGang)
    .innerJoin(arbeitsplatz, eq(arbeitsplatz.id, werkauftragGang.arbeitsplatzId))
    .where(eq(werkauftragGang.werkauftragId, id))
    .orderBy(asc(werkauftragGang.abPos), asc(werkauftragGang.position));
  return { ...w, gaenge, vorgabeTotalSekunden: gaenge.reduce((s, g) => s + g.vorgabeSekunden, 0) };
}

export async function werkauftraegeListe(db: Db) {
  const liste = await db.select().from(werkauftrag).orderBy(desc(werkauftrag.abNummer));
  const summen = await db.select({ w: werkauftragGang.werkauftragId, s: werkauftragGang.vorgabeSekunden }).from(werkauftragGang);
  const total = new Map<string, number>();
  for (const z of summen) total.set(z.w, (total.get(z.w) ?? 0) + z.s);
  return liste.map((w) => ({ id: w.id, projektId: w.projektId, abBelegId: w.abBelegId, abNummer: w.abNummer, liefertermin: w.liefertermin, vorgabeTotalSekunden: total.get(w.id) ?? 0 }));
}

/** Sekunden als Stunden-Text mit einer Nachkommastelle, z. B. 5400 -> «1.5 h». */
export function stundenText(sekunden: number): string {
  return `${(Math.round(sekunden / 360) / 10).toFixed(1)} h`;
}

// ---------- Einplanen von Hand und Wochenbelastung ----------
// Entscheid Burak 17.12.2026: die AVOR setzt die Woche je Arbeitsgang selbst; das System schlägt nichts vor
// und zeigt nur die Belastung je Arbeitsplatz und Woche (Überlast wird markiert, nicht verschoben).

const TAG = 86_400_000;

function isoDatum(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Montag der Woche eines Datums (JJJJ-MM-TT), gerechnet in UTC ohne Zeitzonenfehler. */
export function montagDerWoche(datum: string): string {
  const d = new Date(`${datum}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Error("Datum ungültig");
  const wochentag = (d.getUTCDay() + 6) % 7; // Montag = 0
  return isoDatum(new Date(d.getTime() - wochentag * TAG));
}

export function wochePlus(montag: string, wochen: number): string {
  return isoDatum(new Date(new Date(`${montag}T00:00:00Z`).getTime() + wochen * 7 * TAG));
}

/** ISO-Kalenderwoche, z. B. «KW 12/2027». */
export function kalenderwoche(montag: string): string {
  const d = new Date(`${montag}T00:00:00Z`);
  const donnerstag = new Date(d.getTime() + 3 * TAG);
  const jahr = donnerstag.getUTCFullYear();
  const ersterDonnerstag = new Date(Date.UTC(jahr, 0, 4));
  const kw = 1 + Math.round(((donnerstag.getTime() - ersterDonnerstag.getTime()) / TAG - 3 + ((ersterDonnerstag.getUTCDay() + 6) % 7)) / 7);
  return `KW ${kw}/${jahr}`;
}

export async function gangWocheSetzen(db: Db, wer: Ausfuehrend, werkauftragId: string, gangId: string, woche: string | null): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "werkauftrag_planung", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Werkauftrag/Planung." };
  if (!UUID.test(werkauftragId) || !UUID.test(gangId)) return { ok: false, fehler: "Arbeitsgang nicht gefunden." };
  let montag: string | null = null;
  if (woche) {
    try {
      montag = montagDerWoche(woche);
    } catch {
      return { ok: false, fehler: "Woche ungültig." };
    }
  }
  return db.transaction(async (tx) => {
    const r = await tx
      .update(werkauftragGang)
      .set({ planWoche: montag })
      .where(and(eq(werkauftragGang.id, gangId), eq(werkauftragGang.werkauftragId, werkauftragId)))
      .returning({ pos: werkauftragGang.position, abPos: werkauftragGang.abPos });
    if (!r[0]) return { ok: false, fehler: "Arbeitsgang nicht gefunden." } as const;
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "werkauftrag_gang_eingeplant",
      objektTyp: "werkauftrag",
      objektId: werkauftragId,
      details: { abPos: r[0].abPos, position: r[0].pos, woche: montag },
    });
    return { ok: true, wert: null } as const;
  });
}

export interface Belastung {
  wochen: string[];
  plaetze: {
    id: string;
    kuerzel: string;
    bezeichnung: string;
    kapazitaetSekunden: number;
    /** Vorgabezeit je Woche in Sekunden, gleiche Reihenfolge wie wochen */
    jeWoche: number[];
    /** Vorgabezeit aller noch nicht eingeplanten Arbeitsgänge */
    ungeplant: number;
  }[];
}

/** Belastung je Arbeitsplatz für anzahl Wochen ab der Woche von «ab». */
export async function belastung(db: Db, ab: string, anzahl: number): Promise<Belastung> {
  const start = montagDerWoche(ab);
  const wochen = Array.from({ length: anzahl }, (_, i) => wochePlus(start, i));
  const ende = wochePlus(start, anzahl);
  const plaetze = await db.select().from(arbeitsplatz).orderBy(asc(arbeitsplatz.kuerzel));
  const geplant = await db
    .select({ platz: werkauftragGang.arbeitsplatzId, woche: werkauftragGang.planWoche, s: werkauftragGang.vorgabeSekunden })
    .from(werkauftragGang)
    .where(and(gte(werkauftragGang.planWoche, start), lt(werkauftragGang.planWoche, ende)));
  const offen = await db.select({ platz: werkauftragGang.arbeitsplatzId, s: werkauftragGang.vorgabeSekunden }).from(werkauftragGang).where(isNull(werkauftragGang.planWoche));
  const zeilen = plaetze.map((p) => ({
    id: p.id,
    kuerzel: p.kuerzel,
    bezeichnung: p.bezeichnung,
    aktiv: p.aktiv,
    kapazitaetSekunden: p.kapazitaetMinutenWoche * 60,
    jeWoche: wochen.map(() => 0),
    ungeplant: 0,
  }));
  const index = new Map(zeilen.map((z, i) => [z.id, i]));
  for (const g of geplant) {
    const z = zeilen[index.get(g.platz)!]!;
    const i = wochen.indexOf(g.woche!);
    z.jeWoche[i] = (z.jeWoche[i] ?? 0) + g.s;
  }
  for (const g of offen) zeilen[index.get(g.platz)!]!.ungeplant += g.s;
  return {
    wochen,
    plaetze: zeilen
      .filter((z) => z.aktiv || z.ungeplant > 0 || z.jeWoche.some((x) => x > 0))
      .map(({ aktiv: _a, ...rest }) => rest),
  };
}

export interface GangFuerZeit {
  id: string;
  werkauftragId: string;
  projektId: string;
  abNummer: number;
  produkt: string;
  bezeichnung: string;
  arbeitsplatz: string;
  planWoche: string | null;
}

/**
 * Arbeitsgänge für die Auftragszeit (Zeiterfassung): mit ids nur diese, sonst die Gänge der neuesten 200 Werkaufträge,
 * eingeplante zuerst (nach Woche), dann nicht eingeplante.
 */
export async function gaengeFuerZeit(db: Db, ids?: string[]): Promise<GangFuerZeit[]> {
  if (ids && ids.length === 0) return [];
  const gueltig = ids?.filter((i) => UUID.test(i));
  if (ids && gueltig!.length === 0) return [];
  const auswahl = db
    .select({
      id: werkauftragGang.id,
      werkauftragId: werkauftrag.id,
      projektId: werkauftrag.projektId,
      abNummer: werkauftrag.abNummer,
      produkt: werkauftragGang.produkt,
      bezeichnung: werkauftragGang.bezeichnung,
      arbeitsplatz: arbeitsplatz.kuerzel,
      planWoche: werkauftragGang.planWoche,
    })
    .from(werkauftragGang)
    .innerJoin(werkauftrag, eq(werkauftrag.id, werkauftragGang.werkauftragId))
    .innerJoin(arbeitsplatz, eq(arbeitsplatz.id, werkauftragGang.arbeitsplatzId));
  if (gueltig) return auswahl.where(inArray(werkauftragGang.id, gueltig));
  const neueste = await db.select({ id: werkauftrag.id }).from(werkauftrag).orderBy(desc(werkauftrag.abNummer)).limit(200);
  if (neueste.length === 0) return [];
  const liste = await auswahl.where(inArray(werkauftrag.id, neueste.map((w) => w.id))).orderBy(desc(werkauftrag.abNummer), asc(werkauftragGang.abPos), asc(werkauftragGang.position));
  return [...liste.filter((g) => g.planWoche).sort((a, b) => a.planWoche!.localeCompare(b.planWoche!)), ...liste.filter((g) => !g.planWoche)];
}
