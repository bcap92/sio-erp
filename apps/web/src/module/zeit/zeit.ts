import { absenz, arbeitszeitmodell, auftragszeit, feiertag, monatsabschluss, protokoll, stempelung, zeitkorrektur, type Db } from "@sio/db";
import { darf, RECHTE_MATRIX, type Rolle } from "@sio/rechte";
import { and, asc, eq, gte, lt, lte, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { benutzerNamen, mitarbeitendeAuswahl } from "../verwaltung/benutzer";
import { absenzGutschrift, naechsterZustand, sollMinuten, type AbsenzArt, tagAuswerten, tagesbeginn, tageZwischen, tagVon, type StempelArt, type Zustand } from "./berechnung";

/**
 * Zeiterfassung: Stempeln (eigene Zeit), Arbeitszeitmodelle, Feiertage, Nachträge/Stornos und Tagesauswertung.
 * Pausen werden gestempelt; fehlt die gesetzliche Mindestpause, zieht das System den Rest ab (Entscheid Burak 17.12.2026).
 */

export type StempelQuelle = "browser" | "terminal" | "tablet" | "handy";
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const ARTEN: readonly StempelArt[] = ["kommen", "gehen", "pause_beginn", "pause_ende"];

/**
 * Zeiten anderer sehen: Rollen mit Recht «Zeit andere» ohne Team-Einschränkung (Geschäftsleitung, Buchhaltung/Personal,
 * Administrator). Teams (Auftragsabwicklung, Montage-Leitung) folgen, sobald Teams im System geführt werden.
 */
export function darfZeitAndereSehen(rollen: readonly Rolle[]): boolean {
  return rollen.some((r) => RECHTE_MATRIX[r].zeit_andere.stufe !== "-" && !RECHTE_MATRIX[r].zeit_andere.einschraenkung);
}

/** Modelle, Feiertage, Nachträge und Stornos: Buchhaltung/Personal. */
export function darfZeitVerwalten(rollen: readonly Rolle[]): boolean {
  return darf(rollen, "zeit_andere", "bearbeiten");
}

const KEIN_RECHT = { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." } as const;

// ---------- Sperre abgeschlossener Monate ----------

/** Erster abgeschlossener (bestätigter oder freigegebener) Monat der Person im Zeitraum, sonst null. */
export async function gesperrterMonat(db: Db, benutzerId: string | null, von: string, bis: string): Promise<string | null> {
  const [r] = await db
    .select({ monat: monatsabschluss.monat })
    .from(monatsabschluss)
    .where(and(benutzerId ? eq(monatsabschluss.benutzerId, benutzerId) : sql`true`, gte(monatsabschluss.monat, von.slice(0, 7)), lte(monatsabschluss.monat, bis.slice(0, 7))))
    .orderBy(asc(monatsabschluss.monat))
    .limit(1);
  return r?.monat ?? null;
}

export function sperrText(monat: string): string {
  return `Der Monat ${monat.slice(5, 7)}.${monat.slice(0, 4)} ist abgeschlossen. Die Personalabteilung kann ihn wieder öffnen.`;
}

// ---------- Arbeitszeitmodell ----------

export async function modellSetzen(
  db: Db,
  wer: Ausfuehrend,
  benutzerId: string,
  m: { gueltigAb: string; wochenMinuten100: number; pensumBp: number },
): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return KEIN_RECHT;
  if (!DATUM.test(m.gueltigAb) || Number.isNaN(Date.parse(m.gueltigAb))) return { ok: false, fehler: "Ungültiges Datum." };
  if (!Number.isSafeInteger(m.wochenMinuten100) || m.wochenMinuten100 < 1 || m.wochenMinuten100 > 4200) return { ok: false, fehler: "Wochen-Sollzeit zwischen 0:01 und 70:00 Stunden." };
  if (!Number.isSafeInteger(m.pensumBp) || m.pensumBp < 1 || m.pensumBp > 10000) return { ok: false, fehler: "Pensum zwischen 0,01 und 100 %." };
  const namen = await benutzerNamen(db, [benutzerId]);
  if (!namen.has(benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  const sperre = await gesperrterMonat(db, benutzerId, m.gueltigAb, "9999-12-31");
  if (sperre) return { ok: false, fehler: sperrText(sperre) };
  await db.transaction(async (tx) => {
    await tx.delete(arbeitszeitmodell).where(and(eq(arbeitszeitmodell.benutzerId, benutzerId), eq(arbeitszeitmodell.gueltigAb, m.gueltigAb)));
    await tx.insert(arbeitszeitmodell).values({ benutzerId, ...m, erfasstVon: wer.id });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "arbeitszeitmodell_gesetzt", objektTyp: "benutzer", objektId: benutzerId, details: m });
  });
  return { ok: true, wert: null };
}

export async function modelleVon(db: Db, benutzerId: string) {
  return db
    .select({ gueltigAb: arbeitszeitmodell.gueltigAb, wochenMinuten100: arbeitszeitmodell.wochenMinuten100, pensumBp: arbeitszeitmodell.pensumBp })
    .from(arbeitszeitmodell)
    .where(eq(arbeitszeitmodell.benutzerId, benutzerId))
    .orderBy(asc(arbeitszeitmodell.gueltigAb));
}

type Modell = { gueltigAb: string; wochenMinuten100: number; pensumBp: number };
function modellAm(modelle: Modell[], tag: string): Modell | null {
  let m: Modell | null = null;
  for (const x of modelle) if (x.gueltigAb <= tag) m = x;
  return m;
}

// ---------- Feiertage ----------

export async function feiertagSetzen(db: Db, wer: Ausfuehrend, f: { datum: string; bezeichnung: string; anteilProzent: number }): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return KEIN_RECHT;
  if (!DATUM.test(f.datum) || Number.isNaN(Date.parse(f.datum))) return { ok: false, fehler: "Ungültiges Datum." };
  const bezeichnung = f.bezeichnung.trim();
  if (!bezeichnung) return { ok: false, fehler: "Bezeichnung fehlt." };
  if (f.anteilProzent !== 100 && f.anteilProzent !== 50) return { ok: false, fehler: "Ganzer oder halber Tag wählen." };
  const sperre = await gesperrterMonat(db, null, f.datum, f.datum);
  if (sperre) return { ok: false, fehler: `Für den Monat ${sperre.slice(5, 7)}.${sperre.slice(0, 4)} sind schon Monatsabschlüsse vorhanden. Zuerst wieder öffnen.` };
  await db.transaction(async (tx) => {
    await tx.insert(feiertag).values({ datum: f.datum, bezeichnung, anteilProzent: f.anteilProzent }).onConflictDoUpdate({ target: feiertag.datum, set: { bezeichnung, anteilProzent: f.anteilProzent } });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "feiertag_gesetzt", objektTyp: "feiertag", objektId: f.datum, details: { bezeichnung, anteilProzent: f.anteilProzent } });
  });
  return { ok: true, wert: null };
}

export async function feiertagEntfernen(db: Db, wer: Ausfuehrend, datum: string): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return KEIN_RECHT;
  if (!DATUM.test(datum)) return { ok: false, fehler: "Ungültiges Datum." };
  const sperre = await gesperrterMonat(db, null, datum, datum);
  if (sperre) return { ok: false, fehler: `Für den Monat ${sperre.slice(5, 7)}.${sperre.slice(0, 4)} sind schon Monatsabschlüsse vorhanden. Zuerst wieder öffnen.` };
  await db.transaction(async (tx) => {
    await tx.delete(feiertag).where(eq(feiertag.datum, datum));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "feiertag_entfernt", objektTyp: "feiertag", objektId: datum });
  });
  return { ok: true, wert: null };
}

export async function feiertage(db: Db, von: string, bis: string) {
  return db.select().from(feiertag).where(and(gte(feiertag.datum, von), lte(feiertag.datum, bis))).orderBy(asc(feiertag.datum));
}

// ---------- Stempeln ----------

function folgetag(tag: string): string {
  return new Date(new Date(`${tag}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
}

async function stempelImZeitraum(db: Db, benutzerId: string, von: string, bis: string) {
  return db
    .select({ id: stempelung.id, zeitpunkt: stempelung.zeitpunkt, art: stempelung.art, quelle: stempelung.quelle, grund: stempelung.grund, storniert: stempelung.storniert })
    .from(stempelung)
    .where(and(eq(stempelung.benutzerId, benutzerId), gte(stempelung.zeitpunkt, tagesbeginn(von)), lt(stempelung.zeitpunkt, tagesbeginn(folgetag(bis)))))
    .orderBy(asc(stempelung.zeitpunkt));
}

/** Aktueller Zustand heute (aus, anwesend, Pause) aus den gültigen Stempelungen des Tages. */
export async function zustandHeute(db: Db, benutzerId: string, jetzt = new Date()): Promise<Zustand> {
  const tag = tagVon(jetzt);
  const s = (await stempelImZeitraum(db, benutzerId, tag, tag)).filter((x) => !x.storniert && x.zeitpunkt <= jetzt);
  return tagAuswerten(s, jetzt).zustand;
}

/** Eigene Stempelung jetzt. Prüft die Reihenfolge (z. B. kein «Gehen» ohne «Kommen»). */
export async function stempeln(db: Db, wer: Ausfuehrend, art: string, quelle: StempelQuelle, jetzt = new Date()): Promise<Ergebnis<{ zustand: Zustand }>> {
  if (!darf(wer.rollen, "zeit_eigene", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung zum Stempeln." };
  if (!ARTEN.includes(art as StempelArt)) return { ok: false, fehler: "Unbekannte Stempelung." };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    // gleichzeitige Stempelungen derselben Person nacheinander prüfen
    await tx.execute(sql_lock(wer.id));
    const sperre = await gesperrterMonat(t, wer.id, tagVon(jetzt), tagVon(jetzt));
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    const z = await zustandHeute(t, wer.id, jetzt);
    const neu = naechsterZustand(z, art as StempelArt);
    if (neu === null) return { ok: false, fehler: z === "aus" ? "Zuerst «Kommen» stempeln." : z === "pause" ? "Sie sind in der Pause: zuerst «Pause Ende» oder «Gehen»." : "Sie sind schon angemeldet." } as const;
    await tx.insert(stempelung).values({ benutzerId: wer.id, zeitpunkt: jetzt, art: art as StempelArt, quelle, erfasstVon: wer.id });
    // Pause und Gehen stoppen einen laufenden Arbeitsgang (Auftragszeit)
    if (art === "pause_beginn" || art === "gehen") {
      await tx
        .update(auftragszeit)
        .set({ ende: jetzt, minuten: sql`greatest(0, round(extract(epoch from (${jetzt.toISOString()}::timestamptz - ${auftragszeit.start})) / 60))::int` })
        .where(and(eq(auftragszeit.benutzerId, wer.id), sql`${auftragszeit.ende} is null`, sql`${auftragszeit.start} is not null`, eq(auftragszeit.storniert, false)));
    }
    return { ok: true, wert: { zustand: neu } } as const;
  });
}

function sql_lock(benutzerId: string) {
  return sql`select pg_advisory_xact_lock(hashtext(${`stempel:${benutzerId}`}))`;
}

/** Nachtrag einer vergessenen Stempelung (Personal), mit Grund. */
export async function stempelNachtragen(
  db: Db,
  wer: Ausfuehrend,
  e: { benutzerId: string; zeitpunkt: Date; art: string; grund: string },
  jetzt = new Date(),
): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return KEIN_RECHT;
  if (!ARTEN.includes(e.art as StempelArt)) return { ok: false, fehler: "Unbekannte Stempelung." };
  if (Number.isNaN(e.zeitpunkt.getTime())) return { ok: false, fehler: "Ungültige Zeit." };
  if (e.zeitpunkt.getTime() > jetzt.getTime()) return { ok: false, fehler: "Nachträge nur für vergangene Zeiten." };
  const grund = e.grund.trim();
  if (!grund) return { ok: false, fehler: "Grund für den Nachtrag angeben." };
  if (!(await benutzerNamen(db, [e.benutzerId])).has(e.benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  const sperre = await gesperrterMonat(db, e.benutzerId, tagVon(e.zeitpunkt), tagVon(e.zeitpunkt));
  if (sperre) return { ok: false, fehler: sperrText(sperre) };
  await db.transaction(async (tx) => {
    const [neu] = await tx.insert(stempelung).values({ benutzerId: e.benutzerId, zeitpunkt: e.zeitpunkt, art: e.art as StempelArt, quelle: "nachtrag", grund, erfasstVon: wer.id }).returning({ id: stempelung.id });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "stempel_nachtrag", objektTyp: "stempelung", objektId: neu!.id, details: { fuer: e.benutzerId, zeitpunkt: e.zeitpunkt.toISOString(), art: e.art, grund } });
  });
  return { ok: true, wert: null };
}

/** Stempelung stornieren (Personal), mit Grund; sie bleibt sichtbar, zählt aber nicht mehr. */
export async function stempelStornieren(db: Db, wer: Ausfuehrend, id: string, grund: string): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return KEIN_RECHT;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, fehler: "Stempelung nicht gefunden." };
  const g = grund.trim();
  if (!g) return { ok: false, fehler: "Grund für das Stornieren angeben." };
  return db.transaction(async (tx) => {
    const [s] = await tx.select().from(stempelung).where(eq(stempelung.id, id)).limit(1);
    if (!s) return { ok: false, fehler: "Stempelung nicht gefunden." } as const;
    if (s.storniert) return { ok: false, fehler: "Schon storniert." } as const;
    const sperre = await gesperrterMonat(tx as unknown as Db, s.benutzerId, tagVon(s.zeitpunkt), tagVon(s.zeitpunkt));
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    await tx.update(stempelung).set({ storniert: true, grund: s.grund ? `${s.grund}; Storno: ${g}` : `Storno: ${g}` }).where(eq(stempelung.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "stempel_storniert", objektTyp: "stempelung", objektId: id, details: { fuer: s.benutzerId, grund: g } });
    return { ok: true, wert: null } as const;
  });
}

// ---------- Auswertung ----------

export interface TagZeile {
  tag: string;
  soll: number;
  ist: number;
  saldo: number;
  pauseGestempelt: number;
  pauseAbzug: number;
  feiertag: string | null;
  /** bewilligte oder beantragte Absenz an diesem Tag; nur bewilligte schreiben Zeit gut */
  absenz: { art: AbsenzArt; halbtag: boolean; status: "beantragt" | "bewilligt" } | null;
  gutschrift: number;
  /** Saldobuchungen (Auszahlung, Korrektur); bewilligte wirken im Saldo */
  korrekturen: { art: "auszahlung" | "korrektur"; minuten: number; status: "beantragt" | "bewilligt"; grund: string }[];
  fehler: string[];
  stempel: { id: string; zeitpunkt: Date; art: StempelArt; quelle: string; grund: string | null; storniert: boolean }[];
}

/**
 * Tagesauswertung von «von» bis «bis». Der heutige Tag zählt bis «jetzt»; künftige Tage haben weder Soll noch Ist.
 * Vor dem ersten Arbeitszeitmodell gibt es kein Soll.
 */
export async function zeitraumAuswerten(db: Db, benutzerId: string, von: string, bis: string, jetzt = new Date()): Promise<TagZeile[]> {
  const heute = tagVon(jetzt);
  const [modelle, stempel, ft, abs] = await Promise.all([modelleVon(db, benutzerId), stempelImZeitraum(db, benutzerId, von, bis), feiertage(db, von, bis), absenzenImZeitraum(db, benutzerId, von, bis)]);
  const korr = await korrekturenImZeitraum(db, benutzerId, von, bis);
  return tageZwischen(von, bis).map((tag) => {
    const eigene = stempel.filter((s) => tagVon(s.zeitpunkt) === tag);
    const gueltig = eigene.filter((s) => !s.storniert);
    const f = ft.find((x) => x.datum === tag) ?? null;
    const ab = abs.find((x) => x.von <= tag && x.bis >= tag && x.status === "bewilligt") ?? abs.find((x) => x.von <= tag && x.bis >= tag) ?? null;
    const absenzTag = ab ? { art: ab.art, halbtag: ab.halbtag, status: ab.status as "beantragt" | "bewilligt" } : null;
    const korrekturen = korr.filter((k) => k.tag === tag).map((k) => ({ art: k.art, minuten: k.minuten, status: k.status as "beantragt" | "bewilligt", grund: k.grund }));
    const korrSumme = korrekturen.filter((k) => k.status === "bewilligt").reduce((x, k) => x + k.minuten, 0);
    if (tag > heute) {
      return { tag, soll: 0, ist: 0, saldo: korrSumme, pauseGestempelt: 0, pauseAbzug: 0, feiertag: f?.bezeichnung ?? null, absenz: absenzTag, gutschrift: 0, korrekturen, fehler: [], stempel: eigene };
    }
    const a = tagAuswerten(gueltig, tag === heute ? jetzt : null);
    const soll = sollMinuten(tag, modellAm(modelle, tag), f?.anteilProzent ?? 0);
    const gutschrift = ab && ab.status === "bewilligt" ? absenzGutschrift(soll, ab.art, ab.halbtag) : 0;
    const ist = a.ist + gutschrift;
    return { tag, soll, ist, saldo: ist - soll + korrSumme, pauseGestempelt: a.pauseGestempelt, pauseAbzug: a.pauseAbzug, feiertag: f?.bezeichnung ?? null, absenz: absenzTag, gutschrift, korrekturen, fehler: a.fehler, stempel: eigene };
  });
}

/** Offene und bewilligte Absenzen einer Person, die den Zeitraum berühren. */
export async function absenzenImZeitraum(db: Db, benutzerId: string, von: string, bis: string) {
  return db
    .select()
    .from(absenz)
    .where(and(eq(absenz.benutzerId, benutzerId), lte(absenz.von, bis), gte(absenz.bis, von), sql`${absenz.status} in ('beantragt', 'bewilligt')`))
    .orderBy(asc(absenz.von));
}

/** Offene und bewilligte Saldobuchungen einer Person im Zeitraum. */
export async function korrekturenImZeitraum(db: Db, benutzerId: string, von: string, bis: string) {
  return db
    .select()
    .from(zeitkorrektur)
    .where(and(eq(zeitkorrektur.benutzerId, benutzerId), gte(zeitkorrektur.tag, von), lte(zeitkorrektur.tag, bis), sql`${zeitkorrektur.status} in ('beantragt', 'bewilligt')`))
    .orderBy(asc(zeitkorrektur.tag));
}

/** Gleitzeitsaldo kumuliert vom ersten Arbeitszeitmodell bis einschliesslich «bis» (in Minuten). */
export async function saldoBis(db: Db, benutzerId: string, bis: string, jetzt = new Date()): Promise<number> {
  const modelle = await modelleVon(db, benutzerId);
  if (modelle.length === 0 || modelle[0]!.gueltigAb > bis) return 0;
  const tage = await zeitraumAuswerten(db, benutzerId, modelle[0]!.gueltigAb, bis, jetzt);
  return tage.reduce((s, t) => s + t.saldo, 0);
}

/** Übersicht für Personal: alle Personen mit Zustand heute und Saldo. */
export async function zeitUebersicht(db: Db, jetzt = new Date()) {
  const personen = await mitarbeitendeAuswahl(db);
  const heute = tagVon(jetzt);
  return Promise.all(
    personen.map(async (p) => {
      const modelle = await modelleVon(db, p.id);
      const aktuell = modellAm(modelle, heute);
      return {
        id: p.id,
        name: p.name,
        pensumBp: aktuell?.pensumBp ?? null,
        zustand: await zustandHeute(db, p.id, jetzt),
        saldo: await saldoBis(db, p.id, heute, jetzt),
      };
    }),
  );
}

