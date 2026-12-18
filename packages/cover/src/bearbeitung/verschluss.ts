/**
 * Bearbeitungen je Verschluss (C4): welche Bearbeitungen ein Verschluss am Öffnungsflügel (oder am 2. Flügel)
 * im Laufprofil oben oder unten verlangt. Ci40 hielt das in RelLockSfsOperationSfs; die Ci40-Einträge dienen nur
 * als Vorlage, SIO pflegt die Liste je Verschluss (Auswahlliste «Verschluss») selbst.
 * Lage X: ab Griff, am Ausschnitt, am 2. Ausschnitt oder ein festes Mass; Z: Griffhöhe oder 0.
 * Wie Griff und festes Mass gemessen werden, ist noch offen (offene Frage 49); die Lagen werden daher noch
 * nicht gerechnet.
 */
import liste from "./ci40-verschluss-bearbeitungen.json";

export type VerschlussX = "griff" | "ausschnitt" | "ausschnitt2" | "fest";
export type VerschlussZ = "griff" | "null";
export type LpUnten = "aufgesetzt" | "versenkt";

export interface VerschlussBearbeitung {
  /** Nummer der Bearbeitungsart (Stamm /cover/bearbeitungsarten) */
  nummer: string;
  x: VerschlussX;
  /** nur bei x = "fest": Mass in Zehntelmillimetern */
  xMass: number | null;
  z: VerschlussZ;
  /** am 2. Flügel (Nachbar des Öffnungsflügels) statt am Öffnungsflügel */
  zweiterFluegel: boolean;
  lage: "oben" | "unten";
  /** nur wenn das Laufprofil unten so angeordnet ist; null = immer */
  nurLpUnten: LpUnten | null;
}

export interface Ci40VerschlussVorlage {
  ci40Id: number;
  name: string;
  bearbeitungen: VerschlussBearbeitung[];
}

/** Vorlagen aus Ci40 (15 Verschlüsse, 105 Zeilen, Export 18.12.2026). */
export const CI40_VERSCHLUSS_VORLAGEN = liste as Ci40VerschlussVorlage[];

export const VERSCHLUSS_X_TEXT: Record<VerschlussX, string> = {
  griff: "am Griff",
  ausschnitt: "am Ausschnitt",
  ausschnitt2: "am 2. Ausschnitt",
  fest: "festes Mass",
};
export const VERSCHLUSS_Z_TEXT: Record<VerschlussZ, string> = { griff: "Griffhöhe", null: "0" };
export const LP_UNTEN_TEXT: Record<LpUnten, string> = { aufgesetzt: "nur LP unten aufgesetzt", versenkt: "nur LP unten versenkt" };

const XS: readonly VerschlussX[] = ["griff", "ausschnitt", "ausschnitt2", "fest"];
const ZS: readonly VerschlussZ[] = ["griff", "null"];
const LPS: readonly LpUnten[] = ["aufgesetzt", "versenkt"];

/**
 * Prüft eine Liste aus dem Formular (JSON) gegen die vorhandenen Bearbeitungsarten. Gibt die bereinigte Liste
 * oder die Fehler zurück. Höchstens 40 Zeilen; festes Mass 0 bis 2000 mm.
 */
export function verschlussBearbeitungenPruefen(
  roh: unknown,
  nummern: ReadonlySet<string>,
): { ok: true; liste: VerschlussBearbeitung[] } | { ok: false; fehler: string[] } {
  if (!Array.isArray(roh)) return { ok: false, fehler: ["Liste ungültig."] };
  if (roh.length > 40) return { ok: false, fehler: ["Höchstens 40 Bearbeitungen je Verschluss."] };
  const f: string[] = [];
  const liste: VerschlussBearbeitung[] = [];
  roh.forEach((r: Record<string, unknown>, i) => {
    const z = `Zeile ${i + 1}`;
    if (!r || typeof r !== "object") return void f.push(`${z}: ungültig.`);
    const nummer = String(r.nummer ?? "").trim();
    if (!nummern.has(nummer)) f.push(`${z}: Bearbeitungsart «${nummer}» gibt es nicht.`);
    const x = r.x as VerschlussX;
    if (!XS.includes(x)) f.push(`${z}: Lage X ungültig.`);
    let xMass: number | null = null;
    if (x === "fest") {
      const m = Number(r.xMass);
      if (!Number.isSafeInteger(m) || m < 0 || m > 20000) f.push(`${z}: festes Mass 0 bis 2000 mm angeben.`);
      else xMass = m;
    }
    const zz = r.z as VerschlussZ;
    if (!ZS.includes(zz)) f.push(`${z}: Lage Z ungültig.`);
    const lage = r.lage;
    if (lage !== "oben" && lage !== "unten") f.push(`${z}: Laufprofil oben oder unten wählen.`);
    const lp = r.nurLpUnten === null || r.nurLpUnten === undefined || r.nurLpUnten === "" ? null : (r.nurLpUnten as LpUnten);
    if (lp !== null && !LPS.includes(lp)) f.push(`${z}: Bedingung LP unten ungültig.`);
    liste.push({ nummer, x, xMass, z: zz, zweiterFluegel: r.zweiterFluegel === true, lage: lage as "oben" | "unten", nurLpUnten: lp });
  });
  return f.length ? { ok: false, fehler: f } : { ok: true, liste };
}
