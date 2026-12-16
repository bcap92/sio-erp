import type { Rappen } from "../einheiten";
import { aufRappen, pruefeMm, pruefeRappen, waehle, type LaengenRegel } from "./grundlagen";

/** Eine Profilstange (oder Summe gleicher Stangen) derselben Farbe. */
export interface BeschichtungsStange {
  stange: number;
  verwendet: number;
  nominal: number;
  /** Abwicklung (beschichtete Fläche) pro Meter in m² */
  flaecheProMeter: number;
  /** Eloxierte Fläche pro Meter in m² (0 = keine Angabe) */
  eloxiertProMeter: number;
}

export interface StaffelPreis {
  /** Untergrenze, exklusiv (m² bzw. mm) */
  von: number;
  /** Obergrenze, inklusiv */
  bis: number;
  /** Preis pro m² bzw. pro Meter in Rappen */
  preis: number;
}

/** Preisgruppe der Beschichtung (Ci40: PriceGroup mit PrecalculationProperties und ColorCostProperties). */
export interface Preisgruppe {
  /** Ci40 CalculationTypeId: 1 = pro Meter, 2 = pro m² */
  berechnungsart: "pro_meter" | "pro_m2";
  /** Ci40 SurfaceReferenceId: 2 = eloxierte Fläche, falls vorhanden */
  flaechenbezug: "gesamt" | "eloxiert";
  /** Ci40 IncludeCuttingWaste */
  verschnittEinschliessen: boolean;
  eigenschaften: {
    /** Ab diesem Rest (mm) wird nicht mehr die ganze Stange verrechnet */
    unbenutzteLaenge: number | null;
    /** Mindestbetrag in Rappen */
    mindestbetrag: number | null;
    /** Mischkosten in Rappen */
    mischkosten: number | null;
    /** > 0 = transportkostenrelevant */
    transport: number | null;
    verpackungProzent: number | null;
    /** Kleinmengenzuschlag: Betrag in Rappen, wenn Gesamtlaufmeter (m) <= bis */
    zuschlag: { betrag: number; bis: number } | null;
  };
  /** Staffel nach Fläche (m²) bzw. Länge (mm) */
  staffel: StaffelPreis[];
}

export interface BeschichtungsErgebnis extends LaengenRegel {
  total: Rappen;
  /** Nur zur Anzeige, auf Rappen gerundet */
  proMeter: Rappen;
  /** Nur zur Anzeige, auf Rappen gerundet */
  proM2: Rappen;
  transportrelevant: boolean;
  flaechenbezug: "gesamt" | "eloxiert";
}

function staffelpreis(staffel: StaffelPreis[], menge: number): number {
  const s = staffel.find((x) => x.von < menge && x.bis >= menge);
  if (!s) throw new RangeError(`Keine Preisstaffel für Menge ${menge}`);
  return s.preis;
}

/** Ungerundete Werte (Rappen als Gleitkommazahl) für den Zusammenzug in der Gesamtkalkulation. */
export interface BeschichtungRoh extends LaengenRegel {
  total: number;
  proMeter: number;
  proM2: number;
  transportrelevant: boolean;
  flaechenbezug: "gesamt" | "eloxiert";
  /** Summierte Längen der Farbe in mm */
  laengen: { stange: number; verwendet: number; nominal: number };
}

/**
 * Beschichtungspreis einer Farbe (Ci40: Price4Color), auf Rappen gerundet.
 * @param stangen alle Stangen derselben Farbe
 * @param gesamtLaufmeterMm Laufmeter des ganzen Auftrags in mm (Ci40: blm), für den Kleinmengenzuschlag
 */
export function beschichtungspreis(gruppe: Preisgruppe, stangen: BeschichtungsStange[], gesamtLaufmeterMm: number): BeschichtungsErgebnis {
  const r = beschichtungRoh(gruppe, stangen, gesamtLaufmeterMm);
  return {
    unbenutzteLaengeEinschliessen: r.unbenutzteLaengeEinschliessen,
    verschnittEinschliessen: r.verschnittEinschliessen,
    total: aufRappen(r.total),
    proMeter: aufRappen(r.proMeter),
    proM2: aufRappen(r.proM2),
    transportrelevant: r.transportrelevant,
    flaechenbezug: r.flaechenbezug,
  };
}

/** Wie beschichtungspreis, aber ungerundet (für den Zusammenzug). */
export function beschichtungRoh(gruppe: Preisgruppe, stangen: BeschichtungsStange[], gesamtLaufmeterMm: number): BeschichtungRoh {
  pruefeMm("gesamtLaufmeterMm", gesamtLaufmeterMm);
  const e = gruppe.eigenschaften;
  for (const [n, w] of [["mindestbetrag", e.mindestbetrag], ["mischkosten", e.mischkosten], ["zuschlag", e.zuschlag?.betrag ?? null]] as const) {
    if (w !== null) pruefeRappen(n, w);
  }
  for (const s of gruppe.staffel) pruefeRappen("staffel.preis", s.preis);

  // Summen wie in Ci40 (CalculationPre): Längen und Flächen je Farbe
  const l = { stange: 0, verwendet: 0, nominal: 0 };
  const f = { stange: 0, verwendet: 0, nominal: 0 };
  const el = { stange: 0, verwendet: 0, nominal: 0 };
  for (const s of stangen) {
    pruefeMm("stange", s.stange);
    pruefeMm("verwendet", s.verwendet);
    pruefeMm("nominal", s.nominal);
    for (const k of ["stange", "verwendet", "nominal"] as const) {
      l[k] += s[k];
      f[k] += (s.flaecheProMeter * s[k]) / 1000;
      if (s.eloxiertProMeter !== 0) el[k] += (s.eloxiertProMeter * s[k]) / 1000;
    }
  }

  const regel: LaengenRegel = {
    verschnittEinschliessen: gruppe.verschnittEinschliessen,
    unbenutzteLaengeEinschliessen: !(e.unbenutzteLaenge !== null && e.unbenutzteLaenge > 0 && l.stange - l.verwendet > e.unbenutzteLaenge),
  };
  let flaeche = waehle(regel, f);
  const laenge = waehle(regel, l);
  let bezug: "gesamt" | "eloxiert" = "gesamt";

  let total: number;
  let proMeter: number;
  let proM2: number;
  const zuschlagGilt = e.zuschlag !== null && gesamtLaufmeterMm / 1000 <= e.zuschlag.bis;

  if (gruppe.berechnungsart === "pro_m2") {
    const eloxiert = waehle(regel, el);
    if (gruppe.flaechenbezug === "eloxiert" && eloxiert !== 0) {
      flaeche = eloxiert;
      bezug = "eloxiert";
    }
    proM2 = staffelpreis(gruppe.staffel, flaeche);
    total = flaeche * proM2;
    if (e.mindestbetrag !== null && total < e.mindestbetrag) {
      total = e.mindestbetrag;
      proM2 = e.mindestbetrag / flaeche;
    }
    if (e.mischkosten) proM2 += e.mischkosten / flaeche;
    total += e.mischkosten ?? 0;
    if (zuschlagGilt) {
      total += e.zuschlag!.betrag;
      proM2 += e.zuschlag!.betrag / flaeche;
    }
    proMeter = (total / laenge) * 1000;
  } else {
    proMeter = staffelpreis(gruppe.staffel, laenge);
    total = (laenge / 1000) * proMeter;
    if (e.mindestbetrag !== null && total < e.mindestbetrag) total = e.mindestbetrag;
    if (e.mischkosten) proMeter += e.mischkosten / laenge;
    total += e.mischkosten ?? 0;
    if (zuschlagGilt) total += e.zuschlag!.betrag;
    proM2 = total / flaeche;
  }

  if (e.verpackungProzent !== null && e.verpackungProzent > 0) {
    total *= 1 + e.verpackungProzent / 100;
    proM2 = total / flaeche;
  }

  return {
    ...regel,
    total,
    proMeter,
    proM2,
    transportrelevant: e.transport !== null && e.transport > 0,
    flaechenbezug: bezug,
    laengen: l,
  };
}
