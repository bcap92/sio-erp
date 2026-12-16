import type { Rappen } from "../einheiten";
import { beschichtungRoh, type Preisgruppe } from "./beschichtung";
import { aufRappen, pruefeMm, pruefeRappen, waehle } from "./grundlagen";

/**
 * Zusammenzug der Profilstangen eines Auftrags (Ci40: erster Teil von CalculationPre).
 *
 * Ablauf wie Ci40:
 *   1. gleiche Stangen (Artikel + Farbe) zusammenfassen, Längen addieren
 *   2. je Farbe den Beschichtungspreis pro m² bestimmen (Preisgruppe der Farbe)
 *   3. Transportkosten Beschichtung auf die Laufmeter der transportrelevanten Farben umlegen
 *   4. je Stange: Profilpreis + Beschichtung (× Erfolgsfaktor Oberfläche) + Transportanteil
 *
 * Entscheid Burak 16.12.2026 (offene Frage 11, korrigiert gegenüber Ci40):
 *   - Profil und Beschichtung je Stange werden auf die Länge gerechnet, die die Preisgruppe der Farbe verrechnet
 *     (ganze Stange, verwendet oder nominal). So ist die Beschichtung einer Farbe genau einmal verteilt.
 *   - Der Transportanteil je Stange wird auf dieselbe Länge gerechnet wie die Umlage; die Transportkosten werden ganz verteilt.
 * Der Preis pro Meter bezieht sich weiterhin auf die Nominallänge (Länge, die in den Positionen verbaut wird).
 */

export interface AuftragsStange {
  artikel: string;
  farbe: string;
  stange: number;
  verwendet: number;
  nominal: number;
  /** Preis pro Meter in Rappen */
  preisProMeter: number;
  flaecheProMeter: number;
  eloxiertProMeter: number;
}

export interface StangenFirmenwerte {
  erfolgsfaktorProfil: number;
  erfolgsfaktorOberflaeche: number;
  /** Transportkosten zum Beschichter pro Auftrag in Rappen (Ci40: «TRANSPORTCOST COLOR») */
  transportkostenBeschichtung: number;
}

export interface Preisgruppen {
  gruppen: Record<string, Preisgruppe>;
  /** Farbe -> Schlüssel der Preisgruppe */
  farbGruppe: Record<string, string>;
  /** Preisgruppe für Farben ohne Zuordnung und für Nicht-RAL/NCS/ANO-Oberflächen (Ci40: Gruppe 3) */
  standard: string;
}

export interface StangenPreis {
  artikel: string;
  farbe: string;
  laengen: { stange: number; verwendet: number; nominal: number };
  profil: Rappen;
  beschichtung: Rappen;
  total: Rappen;
  proMeter: Rappen;
  /** Ungerundeter Preis pro Meter in Rappen, für Positionspreise */
  proMeterGenau: number;
}

export interface StangenErgebnis {
  stangen: StangenPreis[];
  /** Ungerundeter Transportanteil pro Meter in Rappen */
  transportProMeter: number;
}

/** Preisgruppe einer Farbe wie Ci40: nur RAL, NCS und ANO haben eigene Gruppen. */
export function preisgruppeFuerFarbe(farbe: string, p: Preisgruppen): Preisgruppe {
  const f = farbe.toUpperCase();
  const eigene = f.startsWith("RAL") || f.startsWith("NCS") || f.startsWith("ANO") ? p.farbGruppe[farbe] : undefined;
  const gruppe = (eigene !== undefined ? p.gruppen[eigene] : undefined) ?? p.gruppen[p.standard];
  if (!gruppe) throw new RangeError(`Keine Preisgruppe für Farbe ${farbe}`);
  return gruppe;
}

export function stangenpreise(
  stangen: AuftragsStange[],
  preisgruppen: Preisgruppen,
  firma: StangenFirmenwerte,
  gesamtLaufmeterMm: number,
): StangenErgebnis {
  pruefeRappen("transportkostenBeschichtung", firma.transportkostenBeschichtung);

  // 1. gleiche Stangen zusammenfassen (Werte pro Meter von der ersten Stange)
  const gruppiert: AuftragsStange[] = [];
  for (const s of stangen) {
    pruefeRappen("preisProMeter", s.preisProMeter);
    for (const k of ["stange", "verwendet", "nominal"] as const) pruefeMm(k, s[k]);
    const g = gruppiert.find((x) => x.artikel === s.artikel && x.farbe === s.farbe);
    if (g) {
      g.stange += s.stange;
      g.verwendet += s.verwendet;
      g.nominal += s.nominal;
    } else gruppiert.push({ ...s });
  }

  // 2. Beschichtung je Farbe
  const farben = [...new Set(gruppiert.map((s) => s.farbe))];
  const jeFarbe = new Map(
    farben.map((farbe) => [farbe, beschichtungRoh(preisgruppeFuerFarbe(farbe, preisgruppen), gruppiert.filter((s) => s.farbe === farbe), gesamtLaufmeterMm)]),
  );

  // 3. Transportumlage
  let transportMeterMm = 0;
  for (const b of jeFarbe.values()) {
    if (b.transportrelevant) transportMeterMm += b.unbenutzteLaengeEinschliessen ? b.laengen.stange : b.laengen.verwendet;
  }
  const transportProMeter = transportMeterMm > 0 ? firma.transportkostenBeschichtung / (transportMeterMm / 1000) : 0;

  // 4. Preis je Stange
  return {
    transportProMeter,
    stangen: gruppiert.map((s) => {
      if (s.nominal === 0) throw new RangeError(`Nominallänge 0 bei ${s.artikel} ${s.farbe}`);
      const b = jeFarbe.get(s.farbe)!;
      const laenge = waehle(b, s);
      const transportLaenge = b.unbenutzteLaengeEinschliessen ? s.stange : s.verwendet;
      const flaeche = ((b.flaechenbezug === "gesamt" ? s.flaecheProMeter : s.eloxiertProMeter) * laenge) / 1000;
      const beschichtung =
        flaeche * b.proM2 * firma.erfolgsfaktorOberflaeche + (b.transportrelevant ? (transportLaenge / 1000) * transportProMeter : 0);
      const profil = ((s.preisProMeter * laenge) / 1000) * firma.erfolgsfaktorProfil;
      const total = profil + beschichtung;
      const proMeterGenau = (total / s.nominal) * 1000;
      return {
        artikel: s.artikel,
        farbe: s.farbe,
        laengen: { stange: s.stange, verwendet: s.verwendet, nominal: s.nominal },
        profil: aufRappen(profil),
        beschichtung: aufRappen(beschichtung),
        total: aufRappen(total),
        proMeter: aufRappen(proMeterGenau),
        proMeterGenau,
      };
    }),
  };
}
