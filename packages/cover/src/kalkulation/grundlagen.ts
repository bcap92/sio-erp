import { rappen, type Rappen } from "../einheiten";

/**
 * Gemeinsame Bausteine der COVER-Vorkalkulation.
 *
 * Eingaben: Preise in ganzen Rappen, Längen in ganzen Millimetern, Faktoren und Prozente als Zahl.
 * Gerechnet wird mit Zwischenwerten in (gebrochenen) Rappen; gerundet wird erst das Ergebnis eines
 * Bausteins, kaufmännisch auf ganze Rappen. Ci40 rundet an dieser Stelle nicht (offene Frage 9).
 */

/** Rundet einen Zwischenwert (in Rappen) kaufmännisch auf ganze Rappen. */
export function aufRappen(wert: number): Rappen {
  if (!Number.isFinite(wert)) throw new RangeError(`Ungültiger Zwischenbetrag: ${wert}`);
  return rappen(Math.sign(wert) * Math.round(Math.abs(wert)));
}

export function pruefeRappen(name: string, wert: number) {
  if (!Number.isSafeInteger(wert)) throw new RangeError(`${name}: ganze Rappen erwartet, erhalten ${wert}`);
}

export function pruefeMm(name: string, wert: number) {
  if (!Number.isSafeInteger(wert) || wert < 0) throw new RangeError(`${name}: ganze Millimeter >= 0 erwartet, erhalten ${wert}`);
}

/** Längen einer Profilstange bzw. Summe gleicher Stangen, in mm. */
export interface StangenLaengen {
  /** Ganze Stangenlänge (Lagerlänge) */
  stange: number;
  /** Verwendet inkl. Verschnitt */
  verwendet: number;
  /** Nominal, Summe der Teile ohne Verschnitt */
  nominal: number;
}

/** Welche Länge wird verrechnet (Ci40: includeUnusedLength / includewaste)? */
export interface LaengenRegel {
  /** Ganze Stange verrechnen (unbenutzter Rest inbegriffen) */
  unbenutzteLaengeEinschliessen: boolean;
  /** Wenn nicht die ganze Stange: Verschnitt mitverrechnen (sonst nur Nominallänge) */
  verschnittEinschliessen: boolean;
}

export function waehle<T>(regel: LaengenRegel, werte: { stange: T; verwendet: T; nominal: T }): T {
  if (regel.unbenutzteLaengeEinschliessen) return werte.stange;
  return regel.verschnittEinschliessen ? werte.verwendet : werte.nominal;
}
