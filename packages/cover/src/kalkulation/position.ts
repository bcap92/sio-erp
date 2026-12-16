import type { Rappen } from "../einheiten";
import { aufRappen, pruefeMm, pruefeRappen } from "./grundlagen";
import type { StangenPreis } from "./stangen";

/** Pauschalen pro Laufmeter Seite in Rappen (Ci40: Company.Precalculation). */
export interface SeitenPauschalen {
  kleben: number;
  montageProfile: number;
  verpackung: number;
  lizenz: number;
  marketing: number;
  /** Erfolgsfaktor Profil; gilt für alle Pauschalen ausser Verpackung */
  erfolgsfaktorProfil: number;
}

/** Pauschalen einer aktiven Seite (Ci40: Kleben, Montage Profile, Verpackung, Lizenz COVER, Marketing), ungerundet. */
export function seitenpauschalenRoh(laengeMm: number, p: SeitenPauschalen): number {
  pruefeMm("laengeMm", laengeMm);
  for (const k of ["kleben", "montageProfile", "verpackung", "lizenz", "marketing"] as const) pruefeRappen(k, p[k]);
  const m = laengeMm / 1000;
  return m * (p.kleben + p.montageProfile + p.lizenz + p.marketing) * p.erfolgsfaktorProfil + m * p.verpackung;
}

export interface PositionsEingabe {
  /** Anzahl der Auftragsposition */
  menge: number;
  /** Laufmeter der aktiven Seiten in mm */
  seiten: number[];
  /** Verwendete Profile: Führungsprofile mit Länge, Glasprofile mit der grösseren von Innen-/Aussenlänge */
  profile: { artikel: string; farbe: string; laenge: number }[];
  /** Ungerundete Glaspreise der aktiven Felder in Rappen (glaspreisRoh().preis) und Glasmasse */
  felder: { glaspreis: number; breite: number; hoehe: number }[];
  /** Teile, Schlösser und Dichtungen der Position, bereits mit Menge, in Rappen */
  teile: number[];
}

export interface PositionsErgebnis {
  preis: Rappen;
  anteile: { profile: Rappen; glas: Rappen; teile: Rappen; pauschalen: Rappen };
  /** Glasfläche einer Position in m² */
  flaecheM2: number;
  laufmeter: number;
  felder: number;
}

/**
 * Preis einer Auftragsposition wie Ci40 CalculationPre (priceOrderPos).
 * Ci40 multipliziert Profile und Glas mit der Positionsmenge, Teile und Seitenpauschalen aber nicht (offene Frage 12).
 */
export function positionspreis(e: PositionsEingabe, stangen: StangenPreis[], pauschalen: SeitenPauschalen): PositionsErgebnis {
  if (!Number.isInteger(e.menge) || e.menge < 0) throw new RangeError(`Positionsmenge: ganze Zahl erwartet, erhalten ${e.menge}`);
  let profile = 0;
  for (const p of e.profile) {
    pruefeMm("laenge", p.laenge);
    // Ci40 rechnet jede passende Stange (Artikel + Farbe); nach dem Zusammenfassen gibt es höchstens eine.
    for (const s of stangen.filter((x) => x.artikel === p.artikel && x.farbe === p.farbe)) profile += (p.laenge / 1000) * s.proMeterGenau * e.menge;
  }
  let glas = 0;
  let flaecheM2 = 0;
  for (const f of e.felder) {
    pruefeMm("breite", f.breite);
    pruefeMm("hoehe", f.hoehe);
    glas += f.glaspreis * e.menge;
    flaecheM2 += (f.hoehe / 1000) * (f.breite / 1000);
  }
  let teile = 0;
  for (const t of e.teile) {
    pruefeRappen("teile", t);
    teile += t;
  }
  const pauschal = e.seiten.reduce((s, l) => s + seitenpauschalenRoh(l, pauschalen), 0);
  return {
    preis: aufRappen(profile + glas + teile + pauschal),
    anteile: { profile: aufRappen(profile), glas: aufRappen(glas), teile: aufRappen(teile), pauschalen: aufRappen(pauschal) },
    flaecheM2,
    laufmeter: e.seiten.reduce((s, l) => s + l, 0) / 1000,
    felder: e.felder.length,
  };
}
