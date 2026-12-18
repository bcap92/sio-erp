/**
 * C4 Bearbeitungen, Teil 1: seitliche Wasserschlitze im Laufprofil unten.
 *
 * Regel aus den Job-Dateien der Referenzanlagen R1 und R2 (alle 12 Laufprofile unten, docs/cover/referenzanlagen.md):
 * - erster und letzter Schlitz je «Start» ab Profilende (R1/R2: 140 mm, Vorgabe cover.wasserschlitz_start;
 *   je Seite übersteuerbar mit «Abstand erster Wasserschlitz»),
 * - dazwischen gleichmässig verteilt, Anzahl Abstände = aufgerundet (Länge − 2 × Start) / grösster Abstand
 *   (Vorgabe cover.wasserschlitz_abstand_max),
 * - Profil nicht länger als der grösste Abstand: ein Schlitz in der Mitte.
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
export function wasserschlitzLagen(laenge: number, r: WasserschlitzRegeln, anzahl: number | null = null): number[] {
  if (laenge <= 0) return [];
  const innen = laenge - 2 * r.start;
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
        for (const x of wasserschlitzLagen(lp.aussen, r, s.anzahlWasserschlitze ?? null)) unten.push({ art: "wasserschlitz", x });
        if (s.teillaengenUnten?.length) offen.push("Laufprofil unten in Teillängen: Wasserschlitze an den Stössen noch ohne Regel (offene Frage 46).");
        if (s.entwaesserungNurBeiPaneel) offen.push("«Entwässerung nur wo Paneel» noch ohne Regel (offene Frage 46).");
      }
    }
    return { unten, oben: [], offen };
  });
}
