/**
 * Bearbeitungen je Verschluss (C4): Bohrbilder im Glas, die ein Verschluss am Öffnungsflügel oder am 2. Flügel
 * verlangt (Drehgriff, ARCOS, Junior Office). Burak 18.12.2026: diese macht der Glaslieferant; sie kommen mit
 * Zeichnung in die Glasbestellung, nicht in den Maschinenjob. Die Ausschnitte im Laufprofil sind
 * verschlussunabhängig und kommen immer beim Öffnungsflügel (Bearbeitungen am Flügel).
 * Ci40 hielt die Zuordnung in RelLockSfsOperationSfs; die Ci40-Einträge mit Ziel Glas dienen als Vorlage,
 * SIO pflegt die Liste je Verschluss (Auswahlliste «Verschluss») selbst.
 * Lage X: am Griff oder ein festes Mass; Z: Griffhöhe oder 0. Bezugskanten noch offen (offene Frage 49).
 */
import liste from "./ci40-verschluss-bearbeitungen.json";

export type VerschlussX = "griff" | "fest";
export type VerschlussZ = "griff" | "null";

export interface VerschlussBearbeitung {
  /** Nummer der Bearbeitungsart mit Ziel Glas (Stamm /cover/bearbeitungsarten) */
  nummer: string;
  x: VerschlussX;
  /** nur bei x = "fest": Mass in Zehntelmillimetern */
  xMass: number | null;
  z: VerschlussZ;
  /** am 2. Flügel (Nachbar des Öffnungsflügels) statt am Öffnungsflügel */
  zweiterFluegel: boolean;
}

export interface Ci40VerschlussVorlage {
  ci40Id: number;
  name: string;
  bearbeitungen: VerschlussBearbeitung[];
}

/** Vorlagen aus Ci40 (Zeilen mit Ziel Glas: 8 Verschlüsse, 12 Zeilen, Export 18.12.2026). */
export const CI40_VERSCHLUSS_VORLAGEN = liste as Ci40VerschlussVorlage[];

export const VERSCHLUSS_X_TEXT: Record<VerschlussX, string> = { griff: "am Griff", fest: "festes Mass" };
export const VERSCHLUSS_Z_TEXT: Record<VerschlussZ, string> = { griff: "Griffhöhe", null: "0" };

const XS: readonly VerschlussX[] = ["griff", "fest"];
const ZS: readonly VerschlussZ[] = ["griff", "null"];

/**
 * Prüft eine Liste aus dem Formular (JSON) gegen die Bearbeitungsarten mit Ziel Glas. Gibt die bereinigte Liste
 * oder die Fehler zurück. Höchstens 20 Zeilen; festes Mass 0 bis 2000 mm.
 */
export function verschlussBearbeitungenPruefen(
  roh: unknown,
  glasNummern: ReadonlySet<string>,
): { ok: true; liste: VerschlussBearbeitung[] } | { ok: false; fehler: string[] } {
  if (!Array.isArray(roh)) return { ok: false, fehler: ["Liste ungültig."] };
  if (roh.length > 20) return { ok: false, fehler: ["Höchstens 20 Bearbeitungen je Verschluss."] };
  const f: string[] = [];
  const liste: VerschlussBearbeitung[] = [];
  roh.forEach((r: Record<string, unknown>, i) => {
    const z = `Zeile ${i + 1}`;
    if (!r || typeof r !== "object") return void f.push(`${z}: ungültig.`);
    const nummer = String(r.nummer ?? "").trim();
    if (!glasNummern.has(nummer)) f.push(`${z}: «${nummer}» ist keine Bearbeitungsart am Glas.`);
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
    liste.push({ nummer, x, xMass, z: zz, zweiterFluegel: r.zweiterFluegel === true });
  });
  return f.length ? { ok: false, fehler: f } : { ok: true, liste };
}
