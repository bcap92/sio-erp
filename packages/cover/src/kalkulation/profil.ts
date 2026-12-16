import type { Rappen } from "../einheiten";
import { aufRappen, pruefeMm, pruefeRappen, waehle, type LaengenRegel, type StangenLaengen } from "./grundlagen";

export interface ProfilpreisEingabe extends LaengenRegel {
  /** Einkaufs-/Kalkulationspreis pro Meter in Rappen */
  preisProMeter: number;
  laengen: StangenLaengen;
  /** Erfolgsfaktor Profil der Firma (Ci40: «SUCCESS FACTOR PROFILE») */
  erfolgsfaktor: number;
}

/** Profilpreis (Ci40: Price4Profile) = Preis/m × verrechnete Länge × Erfolgsfaktor. */
export function profilpreis(e: ProfilpreisEingabe): Rappen {
  pruefeRappen("preisProMeter", e.preisProMeter);
  pruefeMm("stange", e.laengen.stange);
  pruefeMm("verwendet", e.laengen.verwendet);
  pruefeMm("nominal", e.laengen.nominal);
  const laenge = waehle(e, e.laengen);
  return aufRappen((e.preisProMeter * laenge) / 1000 * e.erfolgsfaktor);
}
