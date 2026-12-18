/**
 * C4 Bearbeitungen, Teil 1: seitliche Wasserschlitze im Laufprofil unten.
 *
 * Regel aus den Job-Dateien der Referenzanlagen R1 und R2 (alle 12 Laufprofile unten, docs/cover/referenzanlagen.md):
 * - erster und letzter Schlitz je «Start» ab Profilende (R1/R2: 140 mm, Vorgabe cover.wasserschlitz_start;
 *   je Seite übersteuerbar mit «Abstand erster Wasserschlitz»),
 * - dazwischen gleichmässig verteilt, Anzahl Abstände = aufgerundet (Länge − 2 × Start) / grösster Abstand
 *   (Vorgabe cover.wasserschlitz_abstand_max),
 * - Profil nicht länger als der grösste Abstand: ein Schlitz in der Mitte,
 * - Laufprofil unten aus Teillängen: jedes Stück für sich, am Stoss mit «Abstand am Stoss»
 *   (Vorgabe cover.wasserschlitz_abstand_stoss, Ci40 «distanceConnection»).
 * Werte bestätigt durch den Ci40-Bearbeitungsstamm (Bearbeitung 14/28/29: Anfangsabstand 140, Zwischenabstand 800,
 * Abstand Verbindung 140).
 * Die Schlitze kommen nur, wenn die Entwässerung der Seite (oder der Anlage) in der Auswahlliste als
 * «mit seitlichen Wasserschlitzen» markiert ist.
 * Masse in Zehntelmillimetern, gemessen ab dem linken Ende der Aussenkante des Laufprofils.
 */
import type { AnlageEingabe } from "./index";
import { anlageZuschnitt, type ProfilBreiten } from "./profile";

export interface WasserschlitzRegeln {
  /** Abstand erster und letzter Schlitz ab Profilende (Vorgabe cover.wasserschlitz_start) */
  start: number;
  /** grösster Abstand zwischen zwei Schlitzen (Vorgabe cover.wasserschlitz_abstand_max) */
  abstandMax: number;
  /** Abstand des Schlitzes zum Stoss zweier Teillängen (Vorgabe cover.wasserschlitz_abstand_stoss) */
  abstandStoss: number;
}

export type BearbeitungArt = "wasserschlitz";

export const BEARBEITUNG_TEXT: Record<BearbeitungArt, string> = {
  wasserschlitz: "Wasserschlitz seitlich",
};

export interface ProfilBearbeitung {
  art: BearbeitungArt;
  /** Lage ab linkem Profilende (Aussenkante), Zehntelmillimeter */
  x: number;
}

export interface SeiteBearbeitungen {
  unten: ProfilBearbeitung[];
  oben: ProfilBearbeitung[];
  /** Hinweise, was (noch) nicht gerechnet ist */
  offen: string[];
}

/**
 * Lagen der Wasserschlitze auf einem Profil der Länge laenge. anzahl (von AVOR übersteuert): so viele Schlitze
 * gleichmässig zwischen erstem und letztem (bei einem in der Mitte); null = automatisch.
 */
export function wasserschlitzLagen(laenge: number, r: Pick<WasserschlitzRegeln, "start" | "abstandMax">, anzahl: number | null = null, startRechts = r.start): number[] {
  if (laenge <= 0) return [];
  const innen = laenge - r.start - startRechts;
  if (anzahl !== null) {
    if (anzahl <= 0) return [];
    if (anzahl === 1 || innen <= 0) return [Math.round(laenge / 2)];
    return Array.from({ length: anzahl }, (_, i) => Math.round(r.start + (i * innen) / (anzahl - 1)));
  }
  if (laenge <= r.abstandMax || innen <= 0) return [Math.round(laenge / 2)];
  const abstaende = Math.ceil(innen / r.abstandMax);
  return Array.from({ length: abstaende + 1 }, (_, i) => Math.round(r.start + (i * innen) / abstaende));
}

/**
 * Wasserschlitze auf einem Laufprofil aus Teillängen (von links): jedes Stück für sich, aussen mit Start, am Stoss
 * mit Abstand Stoss. Lagen ab linkem Ende des ersten Stücks.
 */
export function wasserschlitzLagenTeile(teile: number[], r: WasserschlitzRegeln): number[] {
  const lagen: number[] = [];
  let ab = 0;
  teile.forEach((l, i) => {
    const links = i === 0 ? r.start : r.abstandStoss;
    const rechts = i === teile.length - 1 ? r.start : r.abstandStoss;
    for (const x of wasserschlitzLagen(l, { start: links, abstandMax: r.abstandMax }, null, rechts)) lagen.push(ab + x);
    ab += l;
  });
  return lagen;
}

/**
 * Bearbeitungen je Seite. mitWasserschlitzen sagt, ob ein Eintrag der Liste Entwässerung seitliche Wasserschlitze
 * verlangt. regeln null = Vorgaben fehlen (wird als offen gemeldet, nichts geschätzt).
 */
export function anlageBearbeitungen(
  a: AnlageEingabe,
  breiten: ProfilBreiten,
  regeln: WasserschlitzRegeln | null,
  mitWasserschlitzen: (entwaesserungId: string) => boolean,
): SeiteBearbeitungen[] {
  const zuschnitt = anlageZuschnitt(a, breiten);
  return a.seiten.map((s, i) => {
    const offen: string[] = [];
    const unten: ProfilBearbeitung[] = [];
    const entwaesserung = s.entwaesserung ?? a.ausfuehrung.entwaesserung;
    const lp = zuschnitt[i]!.unten;
    if (entwaesserung && mitWasserschlitzen(entwaesserung)) {
      if (!regeln) offen.push("Vorgaben für Wasserschlitze fehlen.");
      else if (!lp) offen.push("Laufprofil unten ohne Zuschnitt: Wasserschlitze nicht gerechnet.");
      else {
        const r = { ...regeln, start: s.wasserschlitzStart ?? regeln.start };
        const teile = s.teillaengenUnten?.length ? s.teillaengenUnten : null;
        const lagen = teile ? wasserschlitzLagenTeile(teile, r) : wasserschlitzLagen(lp.aussen, r, s.anzahlWasserschlitze ?? null);
        for (const x of lagen) unten.push({ art: "wasserschlitz", x });
        if (teile && s.anzahlWasserschlitze != null) offen.push("Anzahl Wasserschlitze von Hand gilt nicht bei Teillängen (je Stück automatisch).");
        if (teile && teile.reduce((a, b) => a + b, 0) !== lp.aussen) offen.push("Teillängen unten ergeben nicht die Länge des Laufprofils (offene Frage 42).");
        if (s.entwaesserungNurBeiPaneel) offen.push("«Entwässerung nur wo Paneel» noch ohne Regel (offene Frage 46).");
      }
    }
    return { unten, oben: [], offen };
  });
}
