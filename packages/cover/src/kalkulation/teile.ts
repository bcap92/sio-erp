import type { Rappen } from "../einheiten";
import { aufRappen, pruefeRappen } from "./grundlagen";

export interface TeilpreisEingabe {
  /** Kalkulationspreis pro Stück in Rappen */
  preis: number;
  /** Menge pro Position (bei Teilen auch Dezimalmengen, z. B. Meter Dichtung) */
  menge: number;
  /** Anzahl der Auftragsposition; Ci40 multipliziert sie nur bei Schlössern */
  positionsmenge?: number;
}

/** Schloss (Ci40: Price4Lock): Preis × Menge × Positionsmenge; Mengen ganzzahlig. */
export function schlosspreis(e: TeilpreisEingabe): { mengeTotal: number; total: Rappen } {
  pruefeRappen("preis", e.preis);
  const positionsmenge = e.positionsmenge ?? 1;
  if (!Number.isInteger(e.menge) || !Number.isInteger(positionsmenge)) throw new RangeError("Schlösser: ganze Mengen erwartet");
  const mengeTotal = e.menge * positionsmenge;
  return { mengeTotal, total: aufRappen(e.preis * mengeTotal) };
}

/** Teil (Ci40: Price4Part): Preis × Menge; die Positionsmenge wird in Ci40 hier nicht berücksichtigt. */
export function teilpreis(e: TeilpreisEingabe): { mengeTotal: number; total: Rappen } {
  pruefeRappen("preis", e.preis);
  return { mengeTotal: e.menge, total: aufRappen(e.preis * e.menge) };
}
