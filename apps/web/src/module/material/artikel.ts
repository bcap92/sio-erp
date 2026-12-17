import { artikel, artikelPreis, einheit, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, ilike, inArray, lte, or } from "drizzle-orm";

/**
 * Artikelstamm (Materialwirtschaft). Preise werden am Artikel mit Gültigkeit geführt (ADR 0007);
 * die Kalkulation holt sie über aktuellerPreis/preiseZumStichtag, nie aus dem Code.
 */

export const BESCHAFFUNGEN = ["lagergefuehrt", "auftragsbezogen"] as const;
export type Beschaffung = (typeof BESCHAFFUNGEN)[number];

export const PREISARTEN = ["einstand", "kalkulation"] as const;
export type Preisart = (typeof PREISARTEN)[number];
export const PREISART_NAMEN: Record<Preisart, string> = { einstand: "Einstandspreis", kalkulation: "Kalkulationspreis" };

export type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";

export interface ArtikelEingabe {
  nummer: string;
  bezeichnung: string;
  einheit: string;
  beschaffung?: string;
  lagerlaengeMm?: number | null;
  abwicklungMm?: number | null;
  abwicklungEloxiertMm?: number | null;
  mindestbestand?: number | null;
  zielbestand?: number | null;
}


const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, den Artikelstamm zu bearbeiten." } as const;

function ganzzahl(name: string, w: number | null | undefined): string | null {
  if (w === null || w === undefined) return null;
  return Number.isSafeInteger(w) && w >= 0 ? null : `${name}: ganze Zahl >= 0 erwartet.`;
}

function pruefen(e: ArtikelEingabe): string | null {
  if (!e.nummer.trim()) return "Artikelnummer fehlt.";
  if (!e.bezeichnung.trim()) return "Bezeichnung fehlt.";
  if (!e.einheit.trim()) return "Einheit fehlt.";
  if (e.beschaffung !== undefined && !(BESCHAFFUNGEN as readonly string[]).includes(e.beschaffung)) return "Unbekannte Beschaffungsart.";
  return (
    ganzzahl("Stangenlänge", e.lagerlaengeMm) ??
    ganzzahl("Abwicklung", e.abwicklungMm) ??
    ganzzahl("Abwicklung eloxiert", e.abwicklungEloxiertMm) ??
    ganzzahl("Mindestbestand", e.mindestbestand) ??
    ganzzahl("Zielbestand", e.zielbestand) ??
    (e.zielbestand != null && e.mindestbestand != null && e.zielbestand < e.mindestbestand ? "Der Zielbestand darf nicht kleiner als der Mindestbestand sein." : null)
  );
}

export async function artikelAnlegen(db: Db, wer: Ausfuehrend, e: ArtikelEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const fehler = pruefen(e);
  if (fehler) return { ok: false, fehler };
  const nummer = e.nummer.trim();
  return db.transaction(async (tx) => {
    const [eh] = await tx.select({ aktiv: einheit.aktiv }).from(einheit).where(eq(einheit.kuerzel, e.einheit.trim())).limit(1);
    if (!eh?.aktiv) return { ok: false, fehler: "Unbekannte oder deaktivierte Einheit." } as const;
    const vorhanden = await tx.select({ id: artikel.id }).from(artikel).where(eq(artikel.nummer, nummer)).limit(1);
    if (vorhanden.length > 0) return { ok: false, fehler: `Artikelnummer ${nummer} gibt es schon.` } as const;
    const [neu] = await tx
      .insert(artikel)
      .values({
        nummer,
        bezeichnung: e.bezeichnung.trim(),
        einheit: e.einheit.trim(),
        beschaffung: (e.beschaffung as Beschaffung | undefined) ?? "lagergefuehrt",
        lagerlaengeMm: e.lagerlaengeMm ?? null,
        abwicklungMm: e.abwicklungMm ?? null,
        abwicklungEloxiertMm: e.abwicklungEloxiertMm ?? null,
        mindestbestand: e.mindestbestand ?? null,
        zielbestand: e.zielbestand ?? null,
      })
      .returning({ id: artikel.id });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "artikel_angelegt", objektTyp: "artikel", objektId: neu!.id, details: { nummer } });
    return { ok: true, wert: { id: neu!.id } } as const;
  });
}

/** Datum als «JJJJ-MM-TT» (Schweizer Zeit), wie es in der Datenbank steht. */
export function heute(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(new Date());
}

export async function preisSetzen(
  db: Db,
  wer: Ausfuehrend,
  artikelId: string,
  preisart: string,
  betragRappen: number,
  gueltigAb: string,
): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!(PREISARTEN as readonly string[]).includes(preisart)) return { ok: false, fehler: "Unbekannte Preisart." };
  if (!Number.isSafeInteger(betragRappen) || betragRappen < 0) return { ok: false, fehler: "Preis: ganze Rappen >= 0 erwartet." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gueltigAb) || Number.isNaN(Date.parse(gueltigAb))) return { ok: false, fehler: "Ungültiges Datum." };
  return db.transaction(async (tx) => {
    const a = await tx.select({ id: artikel.id }).from(artikel).where(eq(artikel.id, artikelId)).limit(1);
    if (a.length === 0) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
    const art = preisart as Preisart;
    const alt = await tx
      .select({ betrag: artikelPreis.betragRappen })
      .from(artikelPreis)
      .where(and(eq(artikelPreis.artikelId, artikelId), eq(artikelPreis.preisart, art), eq(artikelPreis.gueltigAb, gueltigAb)));
    await tx
      .insert(artikelPreis)
      .values({ artikelId, preisart: art, betragRappen, gueltigAb, erfasstVon: wer.id })
      .onConflictDoUpdate({
        target: [artikelPreis.artikelId, artikelPreis.preisart, artikelPreis.gueltigAb],
        set: { betragRappen, erfasstVon: wer.id, erfasstAm: new Date() },
      });
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "preis_gesetzt",
      objektTyp: "artikel",
      objektId: artikelId,
      details: { preisart: art, gueltigAb, vorher: alt[0]?.betrag ?? null, nachher: betragRappen },
    });
    return { ok: true, wert: null } as const;
  });
}

/** Gültiger Preis (Rappen pro Einheit) am Stichtag: jüngster Eintrag mit gueltig_ab <= Stichtag; null = kein Preis. */
export async function aktuellerPreis(db: Db, artikelId: string, preisart: Preisart, stichtag: string = heute()): Promise<number | null> {
  const [p] = await db
    .select({ betrag: artikelPreis.betragRappen })
    .from(artikelPreis)
    .where(and(eq(artikelPreis.artikelId, artikelId), eq(artikelPreis.preisart, preisart), lte(artikelPreis.gueltigAb, stichtag)))
    .orderBy(desc(artikelPreis.gueltigAb))
    .limit(1);
  return p?.betrag ?? null;
}

export interface ArtikelZeile {
  id: string;
  nummer: string;
  bezeichnung: string;
  einheit: string;
  beschaffung: Beschaffung;
  lagerlaengeMm: number | null;
  abwicklungMm: number | null;
  abwicklungEloxiertMm: number | null;
  mindestbestand: number | null;
  zielbestand: number | null;
  aktiv: boolean;
  /** null = Preise für diese Person ausgeblendet (darfPreiseSehen) */
  preise: Record<Preisart, number | null> | null;
}

/**
 * Artikel mit den am Stichtag gültigen Preisen; Suche in Nummer und Bezeichnung.
 * Ohne mitPreisen werden keine Preise gelesen (Werkstatt und Montage, offene Frage 15).
 */
export async function artikelListe(db: Db, suche = "", stichtag: string = heute(), mitPreisen = true): Promise<ArtikelZeile[]> {
  const s = suche.trim();
  const filter = s ? or(ilike(artikel.nummer, `%${s}%`), ilike(artikel.bezeichnung, `%${s}%`)) : undefined;
  const zeilen = await db.select().from(artikel).where(filter).orderBy(asc(artikel.nummer)).limit(500);
  if (zeilen.length === 0) return [];
  const preise = !mitPreisen
    ? []
    : await db
    .select()
    .from(artikelPreis)
    .where(and(inArray(artikelPreis.artikelId, zeilen.map((z) => z.id)), lte(artikelPreis.gueltigAb, stichtag)))
    .orderBy(desc(artikelPreis.gueltigAb));
  return zeilen.map((a) => {
    const p = (art: Preisart) => preise.find((x) => x.artikelId === a.id && x.preisart === art)?.betragRappen ?? null;
    return {
      id: a.id,
      nummer: a.nummer,
      bezeichnung: a.bezeichnung,
      einheit: a.einheit,
      beschaffung: a.beschaffung,
      lagerlaengeMm: a.lagerlaengeMm,
      abwicklungMm: a.abwicklungMm,
      abwicklungEloxiertMm: a.abwicklungEloxiertMm,
      mindestbestand: a.mindestbestand,
      zielbestand: a.zielbestand,
      aktiv: a.aktiv,
      preise: mitPreisen ? { einstand: p("einstand"), kalkulation: p("kalkulation") } : null,
    };
  });
}

/** Preisverlauf eines Artikels, neueste zuerst. */
export async function preisVerlauf(db: Db, artikelId: string) {
  return db
    .select({ preisart: artikelPreis.preisart, betragRappen: artikelPreis.betragRappen, gueltigAb: artikelPreis.gueltigAb })
    .from(artikelPreis)
    .where(eq(artikelPreis.artikelId, artikelId))
    .orderBy(desc(artikelPreis.gueltigAb), asc(artikelPreis.preisart));
}

/** Ein Artikel mit Stammdaten (für die Detailseite). */
export async function artikelLesen(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [a] = await db.select().from(artikel).where(eq(artikel.id, id)).limit(1);
  return a ?? null;
}

/** Artikel über die Artikelnummer finden (für andere Module, z. B. Arbeitsplan je Produkt). */
export async function artikelNachNummer(db: Db, nummer: string): Promise<{ id: string; nummer: string; bezeichnung: string } | null> {
  const n = nummer.trim();
  if (!n) return null;
  const [a] = await db.select({ id: artikel.id, nummer: artikel.nummer, bezeichnung: artikel.bezeichnung }).from(artikel).where(eq(artikel.nummer, n)).limit(1);
  return a ?? null;
}

/** Kurzangaben zu Artikeln (für andere Module, z. B. COVER-Produktstamm). */
export async function artikelKurz(db: Db, ids: string[]): Promise<Map<string, { nummer: string; bezeichnung: string; aktiv: boolean }>> {
  const gueltig = ids.filter((i) => /^[0-9a-f-]{36}$/i.test(i));
  if (gueltig.length === 0) return new Map();
  const r = await db.select({ id: artikel.id, nummer: artikel.nummer, bezeichnung: artikel.bezeichnung, aktiv: artikel.aktiv }).from(artikel).where(inArray(artikel.id, gueltig));
  return new Map(r.map((a) => [a.id, { nummer: a.nummer, bezeichnung: a.bezeichnung, aktiv: a.aktiv }]));
}
