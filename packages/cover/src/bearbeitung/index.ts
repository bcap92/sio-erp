import liste from "./ci40-bearbeitungsarten.json";

/**
 * Bearbeitungsarten (Ci40-Bearbeitungsstamm OperationSfs mit Eigenschaften und NC-Codes, Export 18.12.2026).
 * Startwerte für den Stamm im neuen System: dort verwaltet SIO Werte und NC-Codes (ADR 0007), nichts davon steht
 * fest im Code. Platzhalter wie «§LocationX§» oder «§.location_x» sind Ci40-Syntax; was sie bedeuten, klärt die
 * NC-Ausgabe (C6). Ci40 ist nur Ideenquelle (CLAUDE.md Regel 6).
 */
export type BearbeitungZiel = "laufprofil" | "grp" | "glas";

export interface BearbeitungEigenschaft {
  /** Ci40-Suchcode, z. B. distanceBetween */
  code: string;
  name: string;
  /** Wert als Text (Zahl oder Ci40-Formel); leer = nicht gesetzt */
  wert: string;
}

export interface BearbeitungNc {
  maschine: string;
  /** NC-Code-Vorlage; Zeilen mit «|» getrennt (Emmegi, Felder mit «;») oder mit «;» (Mecal) */
  code: string;
  ebeneNoetig: boolean;
  zweiteAufspannung: boolean;
  wechselLinksRechts: boolean;
  profilLage: string | null;
}

export interface Bearbeitungsart {
  /** Ci40-Nummer (ItemNumber), eindeutig */
  nummer: string;
  name: string;
  beschreibung: string | null;
  ziel: BearbeitungZiel;
  /** Bearbeitungsebene am Profil (Ci40 OperationPlane) */
  ebene: number;
  referenzEbene: number;
  /** Lage (Ci40 LocationRefId): 0 frei, 1 unten, 2 oben, 3 unten und oben */
  lage: number;
  zweiteAufspannung: boolean;
  im3d: boolean;
  zeitMin: number;
  /** Kennzeichen im Rollenplan */
  rollenplan: string | null;
  eigenschaften: BearbeitungEigenschaft[];
  nc: BearbeitungNc[];
}

export const CI40_BEARBEITUNGSARTEN = liste as Bearbeitungsart[];

export const BEARBEITUNG_ZIEL_TEXT: Record<BearbeitungZiel, string> = { laufprofil: "Laufprofil", grp: "Glasrahmenprofil (GRP)", glas: "Glas" };
export const BEARBEITUNG_LAGE_TEXT: Record<number, string> = { 0: "frei", 1: "unten", 2: "oben", 3: "unten und oben" };

/** Prüft einen Eigenschaftswert: Text bis 200 Zeichen ohne Zeilenumbruch. */
export function eigenschaftWertPruefen(w: string): string | null {
  if (w.length > 200) return "Wert höchstens 200 Zeichen.";
  if (/[\r\n]/.test(w)) return "Wert ohne Zeilenumbruch.";
  return null;
}
export * from "./verschluss";
