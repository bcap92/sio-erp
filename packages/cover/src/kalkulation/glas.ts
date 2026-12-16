import type { Rappen } from "../einheiten";
import { aufRappen, pruefeMm, pruefeRappen } from "./grundlagen";

/** Kalkulationspreise eines Glasaufbaus in Rappen (Ci40: GlassSf.Precalculation). */
export interface GlasPreise {
  proM2: number;
  kantenProLaufmeter: number;
  heatSoakProM2: number;
  zuschlagGlasartProM2: number;
}

/** Firmenwerte für Glas (Ci40: Company.Precalculation). */
export interface GlasFirmenwerte {
  /** Energiekosten pro kg in Rappen */
  energieProKg: number;
  /** Schwerverkehrsabgabe pro m² in Rappen */
  schwerverkehrProM2: number;
  /** Montagekosten pro Feld in Rappen */
  montageProFeld: number;
  erfolgsfaktorGlas: number;
}

export interface GlaspreisEingabe {
  breite: number;
  hoehe: number;
  /** Glasdicke in mm */
  dicke: number;
  preise: GlasPreise;
  firma: GlasFirmenwerte;
  /** Standardglas zum Vergleich (Ci40: _glassStandard), sonst null */
  standard: GlasPreise | null;
}

export interface GlaspreisErgebnis {
  /** Gewicht in kg bei 2500 kg/m³ */
  gewichtKg: number;
  preis: Rappen;
  /** Preis, wenn das Feld mit Standardglas gebaut würde (ohne Standardglas = preis) */
  preisStandard: Rappen;
  teile: { glas: Rappen; pruefung: Rappen; kanten: Rappen; energie: Rappen; schwerverkehr: Rappen; glasart: Rappen };
}

const DICHTE_GLAS_KG_M3 = 2500;

/** Glaspreis eines Feldes (Ci40: Price4Glass). Der Erfolgsfaktor «Arbeit» wird in Ci40 berechnet, aber nicht verwendet. */
export function glaspreis(e: GlaspreisEingabe): GlaspreisErgebnis {
  const r = glaspreisRoh(e);
  return {
    gewichtKg: r.gewichtKg,
    preis: aufRappen(r.preis),
    preisStandard: aufRappen(r.preisStandard),
    teile: {
      glas: aufRappen(r.teile.glas),
      pruefung: aufRappen(r.teile.pruefung),
      kanten: aufRappen(r.teile.kanten),
      energie: aufRappen(r.teile.energie),
      schwerverkehr: aufRappen(r.teile.schwerverkehr),
      glasart: aufRappen(r.teile.glasart),
    },
  };
}

/** Ungerundete Werte (Rappen als Gleitkommazahl) für den Zusammenzug. */
export interface GlaspreisRoh {
  gewichtKg: number;
  /** Glasfläche in m² */
  flaeche: number;
  preis: number;
  preisStandard: number;
  teile: { glas: number; pruefung: number; kanten: number; energie: number; schwerverkehr: number; glasart: number };
}

export function glaspreisRoh(e: GlaspreisEingabe): GlaspreisRoh {
  pruefeMm("breite", e.breite);
  pruefeMm("hoehe", e.hoehe);
  pruefeMm("dicke", e.dicke);
  for (const p of [e.preise, ...(e.standard ? [e.standard] : [])]) for (const [k, v] of Object.entries(p)) pruefeRappen(k, v);
  for (const k of ["energieProKg", "schwerverkehrProM2", "montageProFeld"] as const) pruefeRappen(k, e.firma[k]);

  const flaeche = (e.breite / 1000) * (e.hoehe / 1000);
  const umfang = 2 * (e.breite / 1000 + e.hoehe / 1000);
  const gewichtKg = (DICHTE_GLAS_KG_M3 * e.dicke * e.breite * e.hoehe) / 1e9;
  const faktor = e.firma.erfolgsfaktorGlas;

  const glas = flaeche * e.preise.proM2;
  const pruefung = flaeche * e.preise.heatSoakProM2;
  const kanten = umfang * e.preise.kantenProLaufmeter;
  const glasart = flaeche * e.preise.zuschlagGlasartProM2;
  const energie = e.firma.energieProKg * gewichtKg * faktor;
  const schwerverkehr = flaeche * e.firma.schwerverkehrProM2 * faktor;
  const fix = energie + schwerverkehr + e.firma.montageProFeld;

  const preis = (glas + pruefung + kanten + glasart) * faktor + fix;
  const s = e.standard;
  const preisStandard = s
    ? (flaeche * (s.proM2 + s.heatSoakProM2 + s.zuschlagGlasartProM2) + umfang * s.kantenProLaufmeter) * faktor + fix
    : preis;

  return { gewichtKg, flaeche, preis, preisStandard, teile: { glas, pruefung, kanten, energie, schwerverkehr, glasart } };
}
