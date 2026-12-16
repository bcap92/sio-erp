import liste from "./ci40-vorgabewerte.json";

export interface Ci40Vorgabewert {
  schluessel: string;
  bereich: "cover_technik";
  bezeichnung: string;
  einheit: string | null;
  herkunft: string;
  /** Exakte Dezimalzahl als Text */
  wert: string;
}

/**
 * Technische COVER-Vorgabewerte, wie Ci40 sie am 24.10.2026 verwendet hat (aus dem Ci40-Protokoll).
 * Nur Startwerte für den Vorgabestamm: ungeprüft, im neuen System verwaltbar (ADR 0007).
 */
export const CI40_VORGABEWERTE = liste as Ci40Vorgabewert[];
