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
import { eckAbzug, paneelBreiten, seiteGlasLaenge, stossKorrektur, type AnlageEingabe, type AnlageRegeln } from "./index";
import { anlageZuschnitt, type ProfilBreiten } from "./profile";

export interface WasserschlitzRegeln {
  /** Abstand erster und letzter Schlitz ab Profilende (Vorgabe cover.wasserschlitz_start) */
  start: number;
  /** grösster Abstand zwischen zwei Schlitzen (Vorgabe cover.wasserschlitz_abstand_max) */
  abstandMax: number;
  /** Abstand des Schlitzes zum Stoss zweier Teillängen (Vorgabe cover.wasserschlitz_abstand_stoss) */
  abstandStoss: number;
}

export type BearbeitungArt = "wasserschlitz" | "modul" | "montageloch";

export const BEARBEITUNG_TEXT: Record<BearbeitungArt, string> = {
  wasserschlitz: "Wasserschlitz seitlich",
  modul: "Modul",
  montageloch: "Montageloch",
};

/**
 * Module und Montagelöcher bei Schiebepaneelen (Burak 18.12.2026, aus R1):
 * - je Schiebepaneel ein Modul im Laufprofil oben, Abstand «Modul ab Paneelkante» nach der Glaskante in
 *   Schieberichtung; keines, wenn der Nachbar in Schieberichtung ein Öffnungsflügel ist,
 * - am Seitenende, von dem die Paneele wegschieben, ein Modul «Modul ab Seitenende» ab dem Ende,
 * - Montageloch oben «Versatz Montageloch» neben jedem Modul zur Paneelmitte hin, Montageloch unten an der
 *   Modulstelle (nur wenn in der Ausführung eingeschaltet).
 * Module am Öffnungsflügel und an festen Paneelen: noch ohne Regel (offene Frage 47).
 */
export interface ModulRegeln {
  /** Vorgabe cover.modul_abstand_kante (26 mm) */
  abstandKante: number;
  /** Vorgabe cover.modul_abstand_ende (200 mm) */
  abstandEnde: number;
  /** Vorgabe cover.montageloch_versatz (40 mm) */
  versatzMontageloch: number;
}

export interface SeiteModule {
  module: number[];
  montagelochOben: number[];
  montagelochUnten: number[];
  offen: string[];
}

/** Glaskanten der Paneele einer Seite ab Seitenanfang (aussen): [links, rechts] je Paneel; null = nicht aufteilbar. */
export function paneelGlasKanten(a: AnlageEingabe, i: number, regeln: AnlageRegeln): [number, number][] | null {
  const s = a.seiten[i]!;
  const breiten = paneelBreiten(seiteGlasLaenge(a.seiten, i, regeln), s.paneele);
  if (!breiten) return null;
  const vorher = i > 0 ? a.seiten[i - 1]!.winkelNaechste : null;
  const links = vorher === null ? regeln.luftWandende : (eckAbzug(vorher, regeln) ?? 0);
  const korr = stossKorrektur(s, regeln);
  let x = links + regeln.grpUeberstand;
  return breiten.map((b) => {
    const k: [number, number] = [x, x + b];
    x += b + 2 * regeln.grpUeberstand + korr;
    return k;
  });
}

/** Module und Montagelöcher je Seite (Lagen ab Seitenanfang aussen, Zehntelmillimeter). */
export function anlageModule(a: AnlageEingabe, regeln: AnlageRegeln, m: ModulRegeln): SeiteModule[] {
  return a.seiten.map((s, i) => {
    const offen: string[] = [];
    const kanten = paneelGlasKanten(a, i, regeln);
    const module: { x: number; richtung: 1 | -1 }[] = [];
    if (!kanten) return { module: [], montagelochOben: [], montagelochUnten: [], offen: ["Paneele nicht aufteilbar: keine Module gerechnet."] };
    const p = s.paneele;
    p.forEach((q, k) => {
      if (q.fluegel) {
        offen.push(`Paneel ${k + 1}: Module am Öffnungsflügel noch ohne Regel (offene Frage 47).`);
        return;
      }
      if (q.bewegung === "fest") {
        offen.push(`Paneel ${k + 1}: Module an festen Paneelen noch ohne Regel (offene Frage 47).`);
        return;
      }
      const rechts = q.bewegung === "rechts";
      const nachbar = p[rechts ? k + 1 : k - 1];
      if (nachbar?.fluegel) return;
      const [l, r] = kanten[k]!;
      module.push(rechts ? { x: r + m.abstandKante, richtung: -1 } : { x: l - m.abstandKante, richtung: 1 });
    });
    // Seitenende, von dem weggeschoben wird
    if (p.length && p[0]!.bewegung === "rechts" && !p[0]!.fluegel) module.push({ x: m.abstandEnde, richtung: 1 });
    const letzt = p[p.length - 1];
    if (letzt && letzt.bewegung === "links" && !letzt.fluegel) module.push({ x: s.laenge - m.abstandEnde, richtung: -1 });
    module.sort((x, y) => x.x - y.x);
    const af = a.ausfuehrung;
    return {
      module: module.map((x) => x.x),
      montagelochOben: af.montageloecherOben ? module.map((x) => x.x + x.richtung * m.versatzMontageloch) : [],
      montagelochUnten: af.montageloecherUnten ? module.map((x) => x.x) : [],
      offen,
    };
  });
}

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
  module: { regeln: AnlageRegeln; modul: ModulRegeln } | null = null,
): SeiteBearbeitungen[] {
  const zuschnitt = anlageZuschnitt(a, breiten);
  const mod = module ? anlageModule(a, module.regeln, module.modul) : null;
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
    const oben: ProfilBearbeitung[] = [];
    const m = mod?.[i];
    if (m) {
      for (const x of m.module) oben.push({ art: "modul", x });
      for (const x of m.montagelochOben) oben.push({ art: "montageloch", x });
      for (const x of m.montagelochUnten) unten.push({ art: "montageloch", x });
      offen.push(...m.offen);
      if (s.anzahlModuleOben != null || s.anzahlMontageloecherOben != null || s.anzahlMontageloecherUnten != null) offen.push("Anzahl Module/Montagelöcher von Hand wird noch nicht berücksichtigt.");
    } else if (!module) offen.push("Vorgaben für Module fehlen.");
    unten.sort((x, y) => x.x - y.x);
    oben.sort((x, y) => x.x - y.x);
    return { unten, oben, offen };
  });
}
