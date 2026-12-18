/**
 * Glas- und GRP-Masse je Paneel (C3). Nur Regeln, die Burak bestätigt hat und die die Referenzanlagen R1/R2 treffen:
 * Glasbreite aus der Aufteilung (seiteGlasLaenge), Glas bestellt ganze mm (ab Rundungswert auf-, sonst abrunden),
 * GRP = Glas + Überstand je Ende. Zwischen Öffnungsflügel und Nachbar eine schräge Fuge (R2: 95°/85°, Burak 18.12.2026),
 * auf der Seite gegen die Schieberichtung (links schiebend: rechts). An einer Ecke nach innen Gehrung (180° − Knick) / 2,
 * Ende innen = Glasabstand / sin(Gehrung) − Rückmass / tan(Gehrung) (Ci40-Regel; R2 45°: −1.5, R1 57.5°: −0.39).
 * Ecke nach aussen: dieselbe Formel mit Gehrung über 90° (Ci40 H3, Knick −20°: innen +2.77, Formel +2.8).
 */
import { paneelBreiten, seiteGlasLaenge, type AnlageEingabe, type AnlageRegeln } from "./index";

export interface GlasRegeln extends AnlageRegeln {
  /** Nachkommawert in Zehntelmillimetern, ab dem auf ganze mm aufgerundet wird (Vorgabe cover.glas_rundung, 0.7) */
  glasRundung: number;
  /** Elementhöhe = Höhe − dieser Wert (Vorgabe cover.abzug_element_hoehe), Zehntelmillimeter */
  abzugElementHoehe: number;
  /** Glashöhe = Elementhöhe − dieser Wert (Vorgabe cover.abzug_glas_hoehe), Zehntelmillimeter */
  abzugGlasHoehe: number;
  /** Schnittwinkel GRP am Flügel zur schrägen Fuge, Zehntelgrad (Vorgabe cover.grp_fluegel_winkel); Nachbar 1800 − Wert */
  grpFluegelWinkel: number;
  /** Überstand GRP am Flügel bzw. Nachbarn zur schrägen Fuge, Zehntelmillimeter */
  grpFluegelUeberstand: number;
  grpFluegelNachbarUeberstand: number;
  /** GRP an der Ecke: Rückmass, Zehntelmillimeter (Vorgabe cover.grp_ecke_rueckmass 43); Glasabstand aus AnlageRegeln */
  grpEckeRueckmass: number;
  /** Tiefe des GRP am Gehrungsschnitt, Zehntelmillimeter (Vorgabe cover.grp_schnitt_tiefe, 235) */
  grpSchnittTiefe: number;
}

export interface GrpEnde {
  /** Schnittwinkel in Zehntelgrad (900 = gerade) */
  winkel: number;
  /** Überstand über die Glaskante, innen gemessen, Zehntelmillimeter */
  ueberstand: number;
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
  /** GRP-Länge innen in Zehntelmillimetern; null = Schnitt noch ohne Regel */
  grp: number | null;
  /** GRP-Länge aussen in Zehntelmillimetern (innen + Tiefe / tan Schnittwinkel je Ende); null = Schnitt ohne Regel */
  grpAussen: number | null;
  /** Schnitt links und rechts; null = noch ohne Regel */
  grpLinks: GrpEnde | null;
  grpRechts: GrpEnde | null;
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

/**
 * GRP-Länge aussen aus der Länge innen: je Ende + Tiefe / tan(Schnittwinkel), auf 0.1 mm gerundet.
 * 90° = gleich lang (Ci40: innen = aussen), 45° = + Tiefe (Ci40 R2 L1 9R: innen 683.45, aussen 706.95),
 * über 90° wird es aussen kürzer, unter 90° länger.
 */
export function grpAussenLaenge(innen: number, links: GrpEnde, rechts: GrpEnde, tiefe: number): number {
  const zu = (w: number) => (w === 900 ? 0 : tiefe / Math.tan((w / 10) * (Math.PI / 180)));
  return Math.round(innen + zu(links.winkel) + zu(rechts.winkel));
}

/**
 * GRP-Ende an einer Ecke (Knick ≠ 0, Zehntelgrad, positiv = nach innen): Gehrung (180° − Knick) / 2,
 * Überstand innen über die Glaskante = Glasabstand / sin(Gehrung) − Rückmass / tan(Gehrung), auf 0.1 mm.
 * Gilt nach innen (R1, R2) und nach aussen (Ci40 H3, Knick −20°, Gehrung 100°). Gerade (0): null.
 */
export function grpEckeEnde(knick: number, regeln: Pick<GlasRegeln, "eckeGlasabstand" | "grpEckeRueckmass">): GrpEnde | null {
  if (knick === 0 || !(knick > -1800 && knick < 1800)) return null;
  const winkel = (1800 - knick) / 2;
  const w = (winkel / 10) * (Math.PI / 180);
  return { winkel: Math.round(winkel), ueberstand: Math.round(regeln.eckeGlasabstand / Math.sin(w) - regeln.grpEckeRueckmass / Math.tan(w)) };
}

export function anlageGlas(a: AnlageEingabe, regeln: GlasRegeln): SeiteGlas[] {
  return a.seiten.map((s, i) => {
    const b = paneelBreiten(seiteGlasLaenge(a.seiten, i, regeln), s.paneele);
    if (!b) return { paneele: null, offen: ["Aufteilung geht nicht auf."] };
    const offen: string[] = [];
    const n = s.paneele.length;
    // schräge Fuge rechts von Paneel k (zwischen k und k + 1): Flügel, der links schiebt, oder Nachbar eines rechts schiebenden
    const fuge = new Map<number, "fluegelLinks" | "fluegelRechts">();
    s.paneele.forEach((p, k) => {
      if (!p.fluegel) return;
      if (p.bewegung === "links" && k < n - 1) fuge.set(k, "fluegelLinks");
      else if (p.bewegung === "rechts" && k > 0) fuge.set(k - 1, "fluegelRechts");
      else offen.push(`Paneel ${k + 1}: Öffnungsflügel ohne Nachbar in Gegenrichtung der Schieberichtung, Fuge offen.`);
    });
    const normal: GrpEnde = { winkel: 900, ueberstand: regeln.grpUeberstand };
    const fl: GrpEnde = { winkel: regeln.grpFluegelWinkel, ueberstand: regeln.grpFluegelUeberstand };
    const na: GrpEnde = { winkel: 1800 - regeln.grpFluegelWinkel, ueberstand: regeln.grpFluegelNachbarUeberstand };
    const paneele = b.map((breite, k) => {
      // Knick an diesem Ende, wenn es an einer Ecke liegt
      const ecke = (seite: "links" | "rechts"): number | null =>
        seite === "links" ? (k === 0 && i > 0 ? a.seiten[i - 1]!.winkelNaechste : null) : k === n - 1 && i < a.seiten.length - 1 ? s.winkelNaechste : null;
      const ende = (seite: "links" | "rechts"): GrpEnde | null => {
        const knick = ecke(seite);
        if (knick !== null) return grpEckeEnde(knick, regeln);
        const f = fuge.get(seite === "rechts" ? k : k - 1);
        if (!f) return normal;
        // Flügel ist links der Fuge, wenn er links schiebt
        const istFluegel = seite === "rechts" ? f === "fluegelLinks" : f === "fluegelRechts";
        return istFluegel ? fl : na;
      };
      const grpLinks = ende("links");
      const grpRechts = ende("rechts");
      if (!grpLinks || !grpRechts) offen.push(`Paneel ${k + 1}: GRP-Schnitt an dieser Ecke ohne Regel.`);
      const grp = grpLinks && grpRechts ? breite + grpLinks.ueberstand + grpRechts.ueberstand : null;
      return {
        breite,
        bestellt: glasBestellt(breite, regeln.glasRundung),
        grp,
        grpAussen: grp !== null && grpLinks && grpRechts ? grpAussenLaenge(grp, grpLinks, grpRechts, regeln.grpSchnittTiefe) : null,
        grpLinks,
        grpRechts,
      };
    });
    return { paneele, offen };
  });
}
