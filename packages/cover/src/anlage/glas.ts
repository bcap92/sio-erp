/**
 * Glas- und GRP-Masse je Paneel (C3). Nur Regeln, die Burak bestätigt hat und die die Referenzanlagen R1/R2 treffen:
 * Glasbreite aus der Aufteilung (seiteGlasLaenge), Glas bestellt ganze mm (ab Rundungswert auf-, sonst abrunden),
 * GRP = Glas + 2 × Überstand. GRP an Öffnungsflügel, Nachbar des Flügels und an Ecken: Schnitt noch ohne Regel.
 */
import { paneelBreiten, seiteGlasLaenge, type AnlageEingabe, type AnlageRegeln } from "./index";

export interface GlasRegeln extends AnlageRegeln {
  /** Nachkommawert in Zehntelmillimetern, ab dem auf ganze mm aufgerundet wird (Vorgabe cover.glas_rundung, 0.7) */
  glasRundung: number;
  /** Elementhöhe = Höhe − dieser Wert (Vorgabe cover.abzug_element_hoehe), Zehntelmillimeter */
  abzugElementHoehe: number;
  /** Glashöhe = Elementhöhe − dieser Wert (Vorgabe cover.abzug_glas_hoehe), Zehntelmillimeter */
  abzugGlasHoehe: number;
}

/** Element- und Glashöhe aus der eingegebenen Höhe (wie Ci40-Feld «Höhe», Burak 18.12.2026). */
export function anlageHoehen(hoehe: number, regeln: Pick<GlasRegeln, "abzugElementHoehe" | "abzugGlasHoehe">): { element: number; glas: number } {
  const element = hoehe - regeln.abzugElementHoehe;
  return { element, glas: element - regeln.abzugGlasHoehe };
}

export interface PaneelGlas {
  /** Glasbreite gerechnet, Zehntelmillimeter */
  breite: number;
  /** Glasbreite bestellt, ganze mm (in Zehntelmillimetern) */
  bestellt: number;
  /** GRP-Länge in Zehntelmillimetern; null = Schnitt noch ohne Regel */
  grp: number | null;
}

export interface SeiteGlas {
  paneele: PaneelGlas[] | null;
  offen: string[];
}

/** Glasbreite für die Bestellung: ganze mm, ab dem Rundungswert aufgerundet (R1: 795.91 → 796, 635.63 → 635). */
export function glasBestellt(breite: number, rundung: number): number {
  const rest = breite % 10;
  return breite - rest + (rest >= rundung ? 10 : 0);
}

export function anlageGlas(a: AnlageEingabe, regeln: GlasRegeln): SeiteGlas[] {
  return a.seiten.map((s, i) => {
    const b = paneelBreiten(seiteGlasLaenge(a.seiten, i, regeln), s.paneele);
    if (!b) return { paneele: null, offen: ["Aufteilung geht nicht auf."] };
    const offen: string[] = [];
    const eckeLinks = i > 0;
    const eckeRechts = i < a.seiten.length - 1;
    const paneele = b.map((breite, k) => {
      const p = s.paneele[k]!;
      const nachbarFluegel = (k > 0 && s.paneele[k - 1]!.fluegel) || (k < s.paneele.length - 1 && s.paneele[k + 1]!.fluegel);
      const anEcke = (k === 0 && eckeLinks) || (k === s.paneele.length - 1 && eckeRechts);
      const sonder = p.fluegel || nachbarFluegel || anEcke;
      if (sonder) offen.push(`Paneel ${k + 1}: GRP-Schnitt ${p.fluegel ? "am Öffnungsflügel" : nachbarFluegel ? "neben dem Öffnungsflügel" : "an der Ecke"} noch ohne Regel.`);
      return { breite, bestellt: glasBestellt(breite, regeln.glasRundung), grp: sonder ? null : breite + 2 * regeln.grpUeberstand };
    });
    return { paneele, offen };
  });
}
