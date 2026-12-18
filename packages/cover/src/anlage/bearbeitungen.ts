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

export type BearbeitungArt = "wasserschlitz" | "modul" | "alu_modul" | "montageloch" | "scharnierbohrung" | "oeffnung_anschlag" | "ausschnitt" | "eckwinkel" | "eckniete";

export const BEARBEITUNG_TEXT: Record<BearbeitungArt, string> = {
  wasserschlitz: "Wasserschlitz seitlich",
  modul: "Modul",
  alu_modul: "Alu-Modul",
  montageloch: "Montageloch",
  scharnierbohrung: "Bohrung Scharnierverschluss",
  oeffnung_anschlag: "Öffnung Anschlag",
  ausschnitt: "Ausschnitt / Leitteil",
  eckwinkel: "Eckwinkel",
  eckniete: "Niete zu Eckverbindung",
};

/**
 * Module und Montagelöcher (Laufprofil oben), Lagen in Zehntelmillimetern ab Seitenanfang aussen.
 *
 * Schiebepaneele (Burak 18.12.2026, aus R1; Ci40-Regel):
 * - je Schiebepaneel ein Modul «Modul ab Paneelkante» nach der Glaskante in Schieberichtung; keines, wenn der
 *   Nachbar in Schieberichtung ein Öffnungsflügel ist; schiebt das Paneel gegen das Seitenende (Ecke), sitzt das
 *   Modul «Modul ab Seitenende» vor dem Ende,
 * - am Seitenende, von dem die Paneele wegschieben, ein Modul: an der Ecke «Modul ab Seitenende» (200), am
 *   Wandende (Anfang der ersten / Ende der letzten Seite) «Modul ab Wandende» (130, R2 V1/V2),
 * - Montageloch oben «Versatz Montageloch» neben jedem Modul zur Paneelmitte hin, unten an der Modulstelle.
 *
 * Öffnungsflügel am Wandende (Burak 18.12.2026: Ci40-Regel, Masse als Vorgaben; Masse aus R1/R2, 9 Flügel):
 * - Drehpunkt: von AVOR eingegeben (ab Glaskante des Flügels am Seitenende) oder «Drehpunkt ab Seitenende» (130),
 * - Alu-Modul am Drehpunkt, Montageloch oben zum Seitenende hin,
 * - 2. Modul «Modul 2 ab Drehpunkt» (149) zur Seitenmitte hin, nur wenn die Öffnungseinheit (Flügel plus die
 *   Paneele, die zu ihm schieben, auch über Ecken) mindestens «Modul 2 ab Paneele» hat; Montageloch zur Mitte hin,
 * - Ausschnitt (Leitteil) «Ausschnitt ab Glaskante» (24) innerhalb der inneren Glaskante des Flügels; Alu-Modul
 *   «Modul 3 ab Ausschnitt» (64.7) davon zum Seitenende hin, Montageloch zum Seitenende hin.
 * Flügel mitten in der Anlage oder an einer Ecke und feste Paneele: noch ohne Regel (offene Frage 47).
 */
export interface FluegelModulRegeln {
  /** Vorgabe cover.drehpunkt_abstand_ende (130 mm) */
  drehpunktAbstandEnde: number;
  /** Vorgabe cover.modul2_abstand_drehpunkt (149 mm) */
  modul2AbstandDrehpunkt: number;
  /** Vorgabe cover.modul2_ab_paneele (4, Anzahl) */
  modul2AbPaneele: number;
  /** Vorgabe cover.ausschnitt_abstand_glaskante (24 mm) */
  ausschnittAbstandGlaskante: number;
  /** Vorgabe cover.modul3_abstand_ausschnitt (64.7 mm) */
  modul3AbstandAusschnitt: number;
}

export interface ModulRegeln {
  /** Vorgabe cover.modul_abstand_kante (26 mm) */
  abstandKante: number;
  /** Vorgabe cover.modul_abstand_ende (200 mm), an der Ecke */
  abstandEnde: number;
  /** Vorgabe cover.modul_abstand_wandende (130 mm) */
  abstandWandende: number;
  /** Vorgabe cover.montageloch_versatz (40 mm) */
  versatzMontageloch: number;
  /** null = Vorgaben für den Öffnungsflügel fehlen */
  fluegel: FluegelModulRegeln | null;
}

export interface FluegelLage {
  /** Paneel-Index auf der Seite */
  paneel: number;
  drehpunkt: number;
  ausschnitt: number;
  /** Paneele der Öffnungseinheit, Flügel mitgezählt */
  paneeleEinheit: number;
  /** Richtung zur Seitenmitte: 1 = Flügel am linken Ende, −1 = am rechten */
  innen: 1 | -1;
}

/**
 * Scharnierverschluss, Öffnungs-Anschlag und Ausschnitt am Öffnungsflügel (Ci40-Regel, Masse aus R1/R2):
 * - Bohrungen Scharnierverschluss ab Drehpunkt zur Seitenmitte, je «Abstand Scharnierbohrungen» (180), Anzahl =
 *   aufgerundet (Paneele der Öffnungseinheit / «Paneele je Scharnierbohrung» (6)) – Ci40: 6- und 3-teilige
 *   Scharnierverschlüsse; R2 3 Paneele 1 Bohrung, R1/R2 8–9 Paneele 2 Bohrungen,
 * - Öffnungs-Anschlag «Anschlag ab Drehpunkt» (90) zum Seitenende hin,
 * - Ausschnitt (Leitteil oben, Ausschnitt im Leitprofil oben und unten) an der Lage aus den Modulregeln,
 * alles oben und unten. Mehr als 9 Paneele und zusätzliche Anschläge eines Verschlusses: ungeprüft (Frage 48).
 */
export interface ScharnierRegeln {
  /** Vorgabe cover.scharnier_bohrung_abstand (180 mm) */
  bohrungAbstand: number;
  /** Vorgabe cover.scharnier_paneele_je_bohrung (6, Anzahl) */
  paneeleJeBohrung: number;
  /** Vorgabe cover.oeffnung_anschlag_abstand (90 mm) */
  anschlagAbstand: number;
}

/**
 * Eckverbindung (Burak 18.12.2026: nur an 90°-Ecken; R2 alle 90°-Ecken, R1 65° ohne): im Laufprofil oben und
 * unten Eckwinkel «Eckwinkel ab Ecke» (53.1) und Niete «Niete ab Ecke» (13.0) ab dem Profilende an der Ecke.
 */
export interface EckRegeln {
  /** Vorgabe cover.eckwinkel_abstand (53.1 mm) */
  eckwinkelAbstand: number;
  /** Vorgabe cover.eckniete_abstand (13.0 mm) */
  ecknieteAbstand: number;
}

/** Eckbearbeitungen einer Seite der Länge laenge (gleich oben und unten). */
export function eckBearbeitungen(a: AnlageEingabe, i: number, r: EckRegeln): ProfilBearbeitung[] {
  const s = a.seiten[i]!;
  const rechtwinklig = (k: number | null | undefined) => k != null && Math.abs(k) === 900;
  const liste: ProfilBearbeitung[] = [];
  if (i > 0 && rechtwinklig(a.seiten[i - 1]!.winkelNaechste)) liste.push({ art: "eckwinkel", x: r.eckwinkelAbstand }, { art: "eckniete", x: r.ecknieteAbstand });
  if (rechtwinklig(s.winkelNaechste) && i < a.seiten.length - 1) liste.push({ art: "eckwinkel", x: s.laenge - r.eckwinkelAbstand }, { art: "eckniete", x: s.laenge - r.ecknieteAbstand });
  return liste;
}

/** Bearbeitungen eines Öffnungsflügels (gleich oben und unten). */
export function fluegelBeschlaege(f: FluegelLage, r: ScharnierRegeln): ProfilBearbeitung[] {
  const n = Math.max(1, Math.ceil(f.paneeleEinheit / r.paneeleJeBohrung));
  const liste: ProfilBearbeitung[] = Array.from({ length: n }, (_, i) => ({ art: "scharnierbohrung" as const, x: f.drehpunkt + f.innen * i * r.bohrungAbstand }));
  liste.push({ art: "oeffnung_anschlag", x: f.drehpunkt - f.innen * r.anschlagAbstand });
  liste.push({ art: "ausschnitt", x: f.ausschnitt });
  return liste;
}

export interface SeiteModule {
  module: number[];
  /** Lagen der Module, die Alu-Module sind (Teilmenge von module) */
  aluModule: number[];
  montagelochOben: number[];
  montagelochUnten: number[];
  fluegel: FluegelLage[];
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

/** Paneele der Öffnungseinheit: Flügel plus alle anschliessenden Paneele, die zu ihm schieben (über Ecken). */
function paneeleEinheit(a: AnlageEingabe, i: number, k: number, d: 1 | -1): number {
  const liste = a.seiten.flatMap((s) => s.paneele);
  let pos = a.seiten.slice(0, i).reduce((n, s) => n + s.paneele.length, 0) + k;
  const zu = d === 1 ? "links" : "rechts";
  let n = 1;
  for (pos += d; pos >= 0 && pos < liste.length; pos += d) {
    const q = liste[pos]!;
    if (q.fluegel || q.bewegung !== zu) break;
    n++;
  }
  return n;
}

interface Modul {
  x: number;
  /** Richtung des Montagelochs oben ab Modul */
  richtung: 1 | -1;
  alu?: boolean;
}

/** Module und Montagelöcher je Seite (Lagen ab Seitenanfang aussen, Zehntelmillimeter). */
export function anlageModule(a: AnlageEingabe, regeln: AnlageRegeln, m: ModulRegeln): SeiteModule[] {
  const n = a.seiten.length;
  return a.seiten.map((s, i) => {
    const offen: string[] = [];
    const kanten = paneelGlasKanten(a, i, regeln);
    const module: Modul[] = [];
    const fluegel: FluegelLage[] = [];
    if (!kanten) return { module: [], aluModule: [], montagelochOben: [], montagelochUnten: [], fluegel: [], offen: ["Paneele nicht aufteilbar: keine Module gerechnet."] };
    const p = s.paneele;
    const L = s.laenge;
    p.forEach((q, k) => {
      if (q.fluegel) {
        const d: 1 | -1 | null = i === 0 && k === 0 ? 1 : i === n - 1 && k === p.length - 1 ? -1 : null;
        if (d === null) {
          offen.push(`Paneel ${k + 1}: Öffnungsflügel nicht am Wandende – Module noch ohne Regel (offene Frage 47).`);
          return;
        }
        const f = m.fluegel;
        if (!f) {
          offen.push(`Paneel ${k + 1}: Vorgaben für Module am Öffnungsflügel fehlen.`);
          return;
        }
        const [gl, gr] = kanten[k]!;
        const dp = q.drehpunktX ?? null;
        const drehpunkt = d === 1 ? (dp !== null ? gl + dp : f.drehpunktAbstandEnde) : dp !== null ? gr - dp : L - f.drehpunktAbstandEnde;
        const ausschnitt = (d === 1 ? gr : gl) - d * f.ausschnittAbstandGlaskante;
        const einheit = paneeleEinheit(a, i, k, d);
        fluegel.push({ paneel: k, drehpunkt, ausschnitt, paneeleEinheit: einheit, innen: d });
        module.push({ x: drehpunkt, richtung: d === 1 ? -1 : 1, alu: true });
        if (einheit >= f.modul2AbPaneele) module.push({ x: drehpunkt + d * f.modul2AbstandDrehpunkt, richtung: d });
        module.push({ x: ausschnitt - d * f.modul3AbstandAusschnitt, richtung: d === 1 ? -1 : 1, alu: true });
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
      if (rechts && k === p.length - 1) module.push({ x: L - (i < n - 1 ? m.abstandEnde : m.abstandWandende), richtung: -1 });
      else if (!rechts && k === 0) module.push({ x: i > 0 ? m.abstandEnde : m.abstandWandende, richtung: 1 });
      else module.push(rechts ? { x: r + m.abstandKante, richtung: -1 } : { x: l - m.abstandKante, richtung: 1 });
    });
    // Seitenende, von dem weggeschoben wird
    const erst = p[0];
    if (erst && erst.bewegung === "rechts" && !erst.fluegel) module.push({ x: i === 0 ? m.abstandWandende : m.abstandEnde, richtung: 1 });
    const letzt = p[p.length - 1];
    if (letzt && letzt.bewegung === "links" && !letzt.fluegel) module.push({ x: L - (i === n - 1 ? m.abstandWandende : m.abstandEnde), richtung: -1 });
    module.sort((x, y) => x.x - y.x);
    const af = a.ausfuehrung;
    return {
      module: module.map((x) => x.x),
      aluModule: module.filter((x) => x.alu).map((x) => x.x),
      montagelochOben: af.montageloecherOben ? module.map((x) => x.x + x.richtung * m.versatzMontageloch) : [],
      montagelochUnten: af.montageloecherUnten ? module.map((x) => x.x) : [],
      fluegel,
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
  /** Drehpunkt und Ausschnitt der Öffnungsflügel am Wandende */
  fluegel: FluegelLage[];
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
  module: { regeln: AnlageRegeln; modul: ModulRegeln; scharnier?: ScharnierRegeln | null } | null = null,
  ecken: EckRegeln | null = null,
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
      const alu = new Set(m.aluModule);
      for (const x of m.module) oben.push({ art: alu.has(x) ? "alu_modul" : "modul", x });
      for (const x of m.montagelochOben) oben.push({ art: "montageloch", x });
      for (const x of m.montagelochUnten) unten.push({ art: "montageloch", x });
      offen.push(...m.offen);
      if (m.fluegel.length && !module?.scharnier) offen.push("Vorgaben für Scharnierverschluss und Anschlag fehlen.");
      if (module?.scharnier)
        for (const f of m.fluegel) {
          for (const b of fluegelBeschlaege(f, module.scharnier)) {
            oben.push(b);
            unten.push({ ...b });
          }
          if (f.paneeleEinheit > 9) offen.push(`Paneel ${f.paneel + 1}: Scharnierverschluss bei mehr als 9 Paneelen ungeprüft (offene Frage 48).`);
          if (f.paneeleEinheit === 1) offen.push(`Paneel ${f.paneel + 1}: Flügel allein (Ci40 zusätzlicher Anschlag) noch ohne Regel (offene Frage 48).`);
        }
      if (s.anzahlModuleOben != null || s.anzahlMontageloecherOben != null || s.anzahlMontageloecherUnten != null) offen.push("Anzahl Module/Montagelöcher von Hand wird noch nicht berücksichtigt.");
    } else if (!module) offen.push("Vorgaben für Module fehlen.");
    const eck = ecken ? eckBearbeitungen(a, i, ecken) : [];
    if (!ecken && a.seiten.some((q) => q.winkelNaechste != null && Math.abs(q.winkelNaechste) === 900)) offen.push("Vorgaben für Eckwinkel fehlen.");
    for (const b of eck) {
      oben.push(b);
      unten.push({ ...b });
    }
    unten.sort((x, y) => x.x - y.x);
    oben.sort((x, y) => x.x - y.x);
    return { unten, oben, fluegel: m?.fluegel ?? [], offen };
  });
}
