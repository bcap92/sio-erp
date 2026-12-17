import { absenz, feiertag, ferienanspruch, protokoll, type Db } from "@sio/db";
import { RECHTE_MATRIX, type Rolle } from "@sio/rechte";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { benutzerNamen } from "../verwaltung/benutzer";
import { ABSENZ_ARTEN, ferientageZehntel, tageZwischen, wochentag, type AbsenzArt } from "./berechnung";
import { darfZeitVerwalten, gesperrterMonat, sperrText } from "./zeit";

/**
 * Ferien und Absenzen: Antrag durch die Person, Freigabe durch Geschäftsleitung oder Buchhaltung/Personal
 * (Entscheid Burak 17.12.2026, bis Teams geführt werden). Personal kann Absenzen auch direkt bewilligt erfassen
 * (z. B. Krankheit) und bewilligte stornieren. Ferienkonto je Jahr mit Übertrag des Vorjahresrests.
 */

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f-]{36}$/i;

/** Freigeben: Rollen mit «Zeit andere» freigeben oder bearbeiten ohne Team-Einschränkung (GL, Buchhaltung/Personal). */
export function darfAbsenzFreigeben(rollen: readonly Rolle[]): boolean {
  return rollen.some((r) => ["F", "B"].includes(RECHTE_MATRIX[r].zeit_andere.stufe) && !RECHTE_MATRIX[r].zeit_andere.einschraenkung);
}

export interface AbsenzEingabe {
  art: string;
  von: string;
  bis: string;
  halbtag: boolean;
  bemerkung?: string;
}

function gueltigesDatum(t: string): boolean {
  return DATUM.test(t) && !Number.isNaN(Date.parse(t)) && new Date(`${t}T00:00:00Z`).toISOString().startsWith(t);
}

function pruefen(e: AbsenzEingabe): string | null {
  if (!ABSENZ_ARTEN.includes(e.art as AbsenzArt)) return "Art der Absenz wählen.";
  if (!gueltigesDatum(e.von) || !gueltigesDatum(e.bis)) return "Von und bis als gültiges Datum eingeben.";
  if (e.bis < e.von) return "«Bis» liegt vor «von».";
  if (e.halbtag && e.von !== e.bis) return "Halber Tag nur für einen einzelnen Tag.";
  if (tageZwischen(e.von, e.bis).length > 366) return "Höchstens ein Jahr am Stück.";
  if (!tageZwischen(e.von, e.bis).some((t) => wochentag(t) <= 5)) return "Der Zeitraum enthält keinen Arbeitstag (Mo–Fr).";
  return null;
}

async function ueberschneidung(db: Db, benutzerId: string, von: string, bis: string): Promise<boolean> {
  const [r] = await db
    .select({ id: absenz.id })
    .from(absenz)
    .where(and(eq(absenz.benutzerId, benutzerId), lte(absenz.von, bis), gte(absenz.bis, von), sql`${absenz.status} in ('beantragt', 'bewilligt')`))
    .limit(1);
  return !!r;
}

async function anlegen(db: Db, wer: Ausfuehrend, benutzerId: string, e: AbsenzEingabe, status: "beantragt" | "bewilligt", jetzt: Date): Promise<Ergebnis<{ id: string }>> {
  const f = pruefen(e);
  if (f) return { ok: false, fehler: f };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`absenz:${benutzerId}`}))`);
    const sperre = await gesperrterMonat(t, benutzerId, e.von, e.bis);
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    if (await ueberschneidung(t, benutzerId, e.von, e.bis)) return { ok: false, fehler: "In diesem Zeitraum gibt es schon eine Absenz oder einen offenen Antrag." } as const;
    const bemerkung = e.bemerkung?.trim() || null;
    const [neu] = await tx
      .insert(absenz)
      .values({
        benutzerId,
        art: e.art as AbsenzArt,
        von: e.von,
        bis: e.bis,
        halbtag: e.halbtag,
        bemerkung,
        status,
        erfasstVon: wer.id,
        ...(status === "bewilligt" ? { entschiedenVon: wer.id, entschiedenAm: jetzt } : {}),
      })
      .returning({ id: absenz.id });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: status === "beantragt" ? "absenz_beantragt" : "absenz_erfasst", objektTyp: "absenz", objektId: neu!.id, details: { fuer: benutzerId, art: e.art, von: e.von, bis: e.bis, halbtag: e.halbtag } });
    return { ok: true, wert: { id: neu!.id } } as const;
  });
}

/** Eigener Antrag (jede Person mit eigener Zeiterfassung). */
export async function absenzBeantragen(db: Db, wer: Ausfuehrend, e: AbsenzEingabe, jetzt = new Date()): Promise<Ergebnis<{ id: string }>> {
  return anlegen(db, wer, wer.id, e, "beantragt", jetzt);
}

/** Personal erfasst eine Absenz direkt bewilligt (z. B. Krankmeldung). */
export async function absenzErfassen(db: Db, wer: Ausfuehrend, benutzerId: string, e: AbsenzEingabe, jetzt = new Date()): Promise<Ergebnis<{ id: string }>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  if (!(await benutzerNamen(db, [benutzerId])).has(benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  return anlegen(db, wer, benutzerId, e, "bewilligt", jetzt);
}

async function laden(db: Db, id: string) {
  if (!ID.test(id)) return null;
  const [a] = await db.select().from(absenz).where(eq(absenz.id, id)).limit(1);
  return a ?? null;
}

/** Antrag bewilligen oder ablehnen (Ablehnung mit Grund). Eigene Anträge gibt eine andere Person frei. */
export async function absenzEntscheiden(db: Db, wer: Ausfuehrend, id: string, bewilligen: boolean, grund: string, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!darfAbsenzFreigeben(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung zum Freigeben." };
  const g = grund.trim();
  if (!bewilligen && !g) return { ok: false, fehler: "Grund für die Ablehnung angeben." };
  return db.transaction(async (tx) => {
    const a = await laden(tx as unknown as Db, id);
    if (!a) return { ok: false, fehler: "Antrag nicht gefunden." } as const;
    if (a.benutzerId === wer.id) return { ok: false, fehler: "Eigene Anträge gibt eine andere Person frei." } as const;
    if (a.status !== "beantragt") return { ok: false, fehler: "Der Antrag ist nicht mehr offen." } as const;
    const sperre = bewilligen ? await gesperrterMonat(tx as unknown as Db, a.benutzerId, a.von, a.bis) : null;
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    await tx.update(absenz).set({ status: bewilligen ? "bewilligt" : "abgelehnt", entschiedenVon: wer.id, entschiedenAm: jetzt, grund: g || null }).where(eq(absenz.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: bewilligen ? "absenz_bewilligt" : "absenz_abgelehnt", objektTyp: "absenz", objektId: id, details: { fuer: a.benutzerId, grund: g || null } });
    return { ok: true, wert: null } as const;
  });
}

/** Eigenen offenen Antrag zurückziehen. */
export async function absenzZurueckziehen(db: Db, wer: Ausfuehrend, id: string): Promise<Ergebnis<null>> {
  return db.transaction(async (tx) => {
    const a = await laden(tx as unknown as Db, id);
    if (!a || a.benutzerId !== wer.id) return { ok: false, fehler: "Antrag nicht gefunden." } as const;
    if (a.status !== "beantragt") return { ok: false, fehler: "Nur offene Anträge lassen sich zurückziehen. Bewilligte storniert die Personalabteilung." } as const;
    await tx.update(absenz).set({ status: "zurueckgezogen" }).where(eq(absenz.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "absenz_zurueckgezogen", objektTyp: "absenz", objektId: id });
    return { ok: true, wert: null } as const;
  });
}

/** Bewilligte Absenz stornieren (Personal), mit Grund. */
export async function absenzStornieren(db: Db, wer: Ausfuehrend, id: string, grund: string): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  const g = grund.trim();
  if (!g) return { ok: false, fehler: "Grund für das Stornieren angeben." };
  return db.transaction(async (tx) => {
    const a = await laden(tx as unknown as Db, id);
    if (!a) return { ok: false, fehler: "Absenz nicht gefunden." } as const;
    if (a.status !== "bewilligt") return { ok: false, fehler: "Nur bewilligte Absenzen lassen sich stornieren." } as const;
    const sperre = await gesperrterMonat(tx as unknown as Db, a.benutzerId, a.von, a.bis);
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    await tx.update(absenz).set({ status: "storniert", grund: g }).where(eq(absenz.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "absenz_storniert", objektTyp: "absenz", objektId: id, details: { fuer: a.benutzerId, grund: g } });
    return { ok: true, wert: null } as const;
  });
}

/** Alle Absenzen einer Person, die das Jahr berühren (alle Status), neueste zuerst. */
export async function absenzenVon(db: Db, benutzerId: string, jahr: number) {
  return db
    .select()
    .from(absenz)
    .where(and(eq(absenz.benutzerId, benutzerId), lte(absenz.von, `${jahr}-12-31`), gte(absenz.bis, `${jahr}-01-01`)))
    .orderBy(sql`${absenz.von} desc`);
}

/** Offene Anträge aller Personen ausser der eigenen, älteste zuerst, mit Namen. */
export async function offeneAntraege(db: Db, wer: Ausfuehrend) {
  if (!darfAbsenzFreigeben(wer.rollen)) return [];
  const liste = await db.select().from(absenz).where(eq(absenz.status, "beantragt")).orderBy(asc(absenz.von));
  const fremd = liste.filter((a) => a.benutzerId !== wer.id);
  const namen = await benutzerNamen(db, [...new Set(fremd.map((a) => a.benutzerId))]);
  return fremd.map((a) => ({ ...a, name: namen.get(a.benutzerId) ?? "?" }));
}

/** Anzahl offener Anträge für die Navigation bzw. Übersicht. */
export async function anzahlOffeneAntraege(db: Db, wer: Ausfuehrend): Promise<number> {
  return (await offeneAntraege(db, wer)).length;
}

// ---------- Ferienkonto ----------

export async function ferienanspruchSetzen(db: Db, wer: Ausfuehrend, benutzerId: string, jahr: number, tageZehntel: number): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  if (!Number.isInteger(jahr) || jahr < 2000 || jahr > 2100) return { ok: false, fehler: "Ungültiges Jahr." };
  if (!Number.isInteger(tageZehntel) || tageZehntel < 0 || tageZehntel > 3650) return { ok: false, fehler: "Ferientage zwischen 0 und 365, höchstens eine Nachkommastelle." };
  if (!(await benutzerNamen(db, [benutzerId])).has(benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  await db.transaction(async (tx) => {
    await tx
      .insert(ferienanspruch)
      .values({ benutzerId, jahr, tageZehntel, erfasstVon: wer.id })
      .onConflictDoUpdate({ target: [ferienanspruch.benutzerId, ferienanspruch.jahr], set: { tageZehntel, erfasstVon: wer.id, erfasstAm: new Date() } });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "ferienanspruch_gesetzt", objektTyp: "benutzer", objektId: benutzerId, details: { jahr, tageZehntel } });
  });
  return { ok: true, wert: null };
}

export interface Ferienkonto {
  jahr: number;
  /** Anspruch des Jahres; null = noch nicht erfasst */
  anspruch: number | null;
  /** Rest aus dem Vorjahr (kann negativ sein) */
  uebertrag: number;
  /** bewilligte Ferien im Jahr (auch künftige) */
  bewilligt: number;
  /** offene Anträge im Jahr */
  beantragt: number;
  /** Anspruch + Übertrag − bewilligt */
  rest: number;
}

/** Ferientage (Zehntel) einer Absenz innerhalb eines Jahres, Feiertage abgezogen. */
export function ferientageImJahr(a: { von: string; bis: string; halbtag: boolean }, jahr: number, feiertagProzent: (tag: string) => number): number {
  const von = a.von < `${jahr}-01-01` ? `${jahr}-01-01` : a.von;
  const bis = a.bis > `${jahr}-12-31` ? `${jahr}-12-31` : a.bis;
  return bis < von ? 0 : ferientageZehntel(von, bis, a.halbtag, feiertagProzent);
}

/** Ferienkonto je Jahr; der Übertrag läuft ab dem ersten Jahr mit erfasstem Anspruch. Alles in Zehnteltagen. */
export async function ferienkonto(db: Db, benutzerId: string, jahr: number): Promise<Ferienkonto> {
  const ansprueche = await db.select().from(ferienanspruch).where(and(eq(ferienanspruch.benutzerId, benutzerId), lte(ferienanspruch.jahr, jahr))).orderBy(asc(ferienanspruch.jahr));
  const erstes = ansprueche[0]?.jahr ?? jahr;
  const ferien = await db
    .select()
    .from(absenz)
    .where(and(eq(absenz.benutzerId, benutzerId), eq(absenz.art, "ferien"), gte(absenz.bis, `${erstes}-01-01`), lte(absenz.von, `${jahr}-12-31`), sql`${absenz.status} in ('beantragt', 'bewilligt')`));
  const ft = await db.select().from(feiertag).where(and(gte(feiertag.datum, `${erstes}-01-01`), lte(feiertag.datum, `${jahr}-12-31`)));
  const ftMap = new Map(ft.map((f) => [f.datum, f.anteilProzent]));
  const fp = (tag: string) => ftMap.get(tag) ?? 0;
  let uebertrag = 0;
  let konto: Ferienkonto = { jahr, anspruch: null, uebertrag: 0, bewilligt: 0, beantragt: 0, rest: 0 };
  for (let j = erstes; j <= jahr; j++) {
    const anspruch = ansprueche.find((a) => a.jahr === j)?.tageZehntel ?? null;
    const bewilligt = ferien.filter((a) => a.status === "bewilligt").reduce((s, a) => s + ferientageImJahr(a, j, fp), 0);
    const beantragt = ferien.filter((a) => a.status === "beantragt").reduce((s, a) => s + ferientageImJahr(a, j, fp), 0);
    const rest = (anspruch ?? 0) + uebertrag - bewilligt;
    konto = { jahr: j, anspruch, uebertrag, bewilligt, beantragt, rest };
    uebertrag = rest;
  }
  return konto;
}
