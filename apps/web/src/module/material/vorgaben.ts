import { protokoll, vorgabe, vorgabeWert, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import { heute, type Ausfuehrend, type Ergebnis } from "./artikel";

/**
 * Vorgabewerte: technische COVER-Masse und Kalkulationswerte (z. B. Erfolgsfaktoren), mit Gültigkeit.
 * Bearbeiten nur mit Recht «Einstellungen bearbeiten» (Administrator).
 */

export const VORGABE_BEREICHE = ["cover_technik", "kalkulation"] as const;
export type VorgabeBereich = (typeof VORGABE_BEREICHE)[number];
export const VORGABE_BEREICH_NAMEN: Record<VorgabeBereich, string> = { cover_technik: "COVER Technik", kalkulation: "Kalkulation" };

export interface VorgabeDefinition {
  schluessel: string;
  bereich: VorgabeBereich;
  bezeichnung: string;
  einheit: string | null;
  herkunft: string | null;
  wert: string;
}

const DEZIMAL = /^-?\d+(\.\d+)?$/;
/** Technische Masse werden auf 0,1 mm genau geführt (Entscheid Burak 16.12.2026, offene Frage 16). */
const ZEHNTEL_MM = /^-?\d+(\.\d)?$/;

function wertPruefen(wert: string, einheit: string | null): string | null {
  if (!DEZIMAL.test(wert)) return "Wert: Zahl erwartet (Dezimalpunkt).";
  if (einheit === "mm" && !ZEHNTEL_MM.test(wert)) return "Masse in mm höchstens auf 0.1 mm genau.";
  if (einheit === "grad" && !ZEHNTEL_MM.test(wert)) return "Winkel höchstens auf 0.1° genau.";
  return null;
}

/** Legt fehlende Vorgaben mit Startwert an; vorhandene bleiben unverändert. Gibt die Anzahl neuer Vorgaben zurück. */
export async function vorgabenEinspielen(db: Db, wer: Ausfuehrend, liste: VorgabeDefinition[], gueltigAb: string): Promise<Ergebnis<number>> {
  if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Vorgabewerte." };
  for (const v of liste) if (wertPruefen(v.wert, v.einheit)) return { ok: false, fehler: `Ungültiger Wert bei ${v.schluessel}: ${v.wert}` };
  return db.transaction(async (tx) => {
    const vorhanden = new Set((await tx.select({ s: vorgabe.schluessel }).from(vorgabe)).map((x) => x.s));
    const neu = liste.filter((v) => !vorhanden.has(v.schluessel));
    if (neu.length > 0) {
      await tx.insert(vorgabe).values(neu.map(({ schluessel, bereich, bezeichnung, einheit, herkunft }) => ({ schluessel, bereich, bezeichnung, einheit, herkunft })));
      await tx.insert(vorgabeWert).values(neu.map((v) => ({ schluessel: v.schluessel, wert: v.wert, gueltigAb, erfasstVon: wer.id })));
      await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "vorgaben_eingespielt", objektTyp: "vorgabe", details: { anzahl: neu.length } });
    }
    return { ok: true, wert: neu.length } as const;
  });
}

export async function vorgabeSetzen(db: Db, wer: Ausfuehrend, schluessel: string, wert: string, gueltigAb: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Vorgabewerte." };
  const w = wert.trim().replace(",", ".");
  if (!DEZIMAL.test(w)) return { ok: false, fehler: "Wert: Zahl erwartet (Dezimalpunkt)." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gueltigAb) || Number.isNaN(Date.parse(gueltigAb))) return { ok: false, fehler: "Ungültiges Datum." };
  return db.transaction(async (tx) => {
    const v = await tx.select().from(vorgabe).where(eq(vorgabe.schluessel, schluessel)).limit(1);
    if (v.length === 0) return { ok: false, fehler: "Vorgabe nicht gefunden." } as const;
    const fehler = wertPruefen(w, v[0]!.einheit);
    if (fehler) return { ok: false, fehler } as const;
    await tx
      .insert(vorgabeWert)
      .values({ schluessel, wert: w, gueltigAb, erfasstVon: wer.id })
      .onConflictDoUpdate({ target: [vorgabeWert.schluessel, vorgabeWert.gueltigAb], set: { wert: w, erfasstVon: wer.id, erfasstAm: new Date() } });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "vorgabe_gesetzt", objektTyp: "vorgabe", objektId: schluessel, details: { wert: w, gueltigAb } });
    return { ok: true, wert: null } as const;
  });
}

export interface VorgabeZeile {
  schluessel: string;
  bereich: VorgabeBereich;
  bezeichnung: string;
  einheit: string | null;
  herkunft: string | null;
  /** Am Stichtag gültiger Wert als exakte Dezimalzahl (Text), null = noch keiner gültig */
  wert: string | null;
}

export async function vorgabenListe(db: Db, bereich?: VorgabeBereich, stichtag: string = heute()): Promise<VorgabeZeile[]> {
  const defs = await db.select().from(vorgabe).where(bereich ? eq(vorgabe.bereich, bereich) : undefined).orderBy(asc(vorgabe.schluessel));
  const werte = await db.select().from(vorgabeWert).where(lte(vorgabeWert.gueltigAb, stichtag)).orderBy(desc(vorgabeWert.gueltigAb));
  return defs.map((d) => ({ ...d, wert: werte.find((w) => w.schluessel === d.schluessel)?.wert ?? null }));
}

/** Einzelner Wert für Berechnungen; wirft, wenn die Vorgabe fehlt (keine stillen Standardwerte im Code). */
export async function vorgabeWertLesen(db: Db, schluessel: string, stichtag: string = heute()): Promise<string> {
  const [w] = await db
    .select({ wert: vorgabeWert.wert })
    .from(vorgabeWert)
    .where(and(eq(vorgabeWert.schluessel, schluessel), lte(vorgabeWert.gueltigAb, stichtag)))
    .orderBy(desc(vorgabeWert.gueltigAb))
    .limit(1);
  if (!w) throw new Error(`Vorgabewert ${schluessel} fehlt (Stichtag ${stichtag}).`);
  return w.wert;
}

/**
 * Technisches Mass für Berechnungen als Ganzzahl in Zehntelmillimetern (25.9 mm -> 259), ohne Gleitkomma.
 * Wirft, wenn die Vorgabe fehlt, nicht in mm geführt wird oder genauer als 0,1 mm ist.
 */
export async function vorgabeMassLesen(db: Db, schluessel: string, stichtag: string = heute()): Promise<number> {
  return zehntelLesen(db, schluessel, "mm", stichtag);
}

/** Winkel-Vorgabe (Einheit grad) in Zehntelgrad. */
export async function vorgabeWinkelLesen(db: Db, schluessel: string, stichtag: string = heute()): Promise<number> {
  return zehntelLesen(db, schluessel, "grad", stichtag);
}

async function zehntelLesen(db: Db, schluessel: string, einheit: "mm" | "grad", stichtag: string): Promise<number> {
  const [d] = await db.select({ einheit: vorgabe.einheit }).from(vorgabe).where(eq(vorgabe.schluessel, schluessel)).limit(1);
  if (!d) throw new Error(`Vorgabe ${schluessel} fehlt.`);
  if (d.einheit !== einheit) throw new Error(`Vorgabe ${schluessel} ist kein Wert in ${einheit}.`);
  const w = await vorgabeWertLesen(db, schluessel, stichtag);
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(w);
  const nachkomma = (m?.[3] ?? "").replace(/0+$/, "");
  if (!m || nachkomma.length > 1) throw new Error(`Vorgabe ${schluessel}: ${w} ist genauer als 0,1 ${einheit}.`);
  const zehntel = Number(m[2]) * 10 + Number(nachkomma || "0");
  return m[1] === "-" ? -zehntel : zehntel;
}
