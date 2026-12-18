/**
 * COVER-Anlage (Etappe C2): Eingaben einer Anlage, formale Prüfung und Skizze von oben.
 *
 * Hier wird noch nichts konstruiert: keine Eckkorrektur, keine Paneelbreiten, keine Glasmasse (das ist C3 und
 * braucht von SIO bestätigte Regeln). Die Bedeutung der Eingaben ist aus Ci40 übernommen und noch zu bestätigen
 * (offene Frage 35). Masse in Zehntelmillimetern, Winkel in Zehntelgrad, alles Ganzzahlen.
 */

/** Ci40 «SlideDirection»: 0 fest, 1 schiebt nach links, 2 schiebt nach rechts (Blick von innen, zu bestätigen). */
export type PaneelBewegung = "fest" | "links" | "rechts";
/** Ci40 «ClosingDirection» beim Öffnungsflügel (zu bestätigen). */
export type FluegelRichtung = "innen" | "aussen";

/**
 * Aufteilung einer Seite in Paneele (Burak 17.12.2026): automatisch auf höchstens die Paneelbreite aus dem
 * Vorgabestamm (cover.paneel_max_breite, 800 mm) oder nach Anzahl, die AVOR eingibt. Einzelne Paneele können ein
 * Fixmass haben, der Rest teilt sich gleichmässig auf.
 */
export type Aufteilung = "automatisch" | "anzahl";

export interface PaneelEingabe {
  bewegung: PaneelBewegung;
  /** Fixmass in Zehntelmillimetern; null = Breite wird aufgeteilt */
  fixBreite: number | null;
  /** Öffnungsflügel (Ci40 «IsOpenPanel»): Paneel lässt sich drehen */
  fluegel: boolean;
  /** nur bei Öffnungsflügel */
  oeffnet: FluegelRichtung | null;
  /**
   * Paneel-Details wie Ci40-Reiter «Allgemein» und «Ausschnitt» (Tabelle Panels); fehlt/null = nicht angegeben.
   * Auswahlen sind Einträge der Auswahllisten Verschluss, Arretierung, Einlaufwinkel.
   */
  verschluss?: string | null;
  arretierungOben?: string | null;
  arretierungUnten?: string | null;
  einlaufwinkel?: string | null;
  /** Griffposition: Abstand ab Paneelkante (Ci40 LocationXHandlingunit) und Höhe (LocationZHandlingunit), Zehntelmillimeter */
  griffX?: number | null;
  griffZ?: number | null;
  /** Lage des Drehpunkts beim Öffnungsflügel, Abstand ab Paneelkante (Ci40 LocationXRotPntUser), Zehntelmillimeter */
  drehpunktX?: number | null;
  /** zweiter Ausschnitt: Lage ab Paneelkante (Ci40 HasCutout2nd/LocationXCutout2nd); null = keiner */
  ausschnitt2X?: number | null;
  /** Zusatzbauteile am Paneel (Ci40 Reiter «Zusatzbauteile», Tabelle RelPanelsParts); fehlt = keine */
  zusatzbauteile?: Zusatzbauteil[];
}

/** Auswahlfelder eines Paneels mit Liste und Titel, in Anzeigereihenfolge. */
export const PANEEL_AUSWAHL: readonly { feld: "verschluss" | "arretierungOben" | "arretierungUnten" | "einlaufwinkel"; kategorie: AuswahlKategorie; titel: string }[] = [
  { feld: "verschluss", kategorie: "verschluss", titel: "Verschluss" },
  { feld: "arretierungOben", kategorie: "arretierung", titel: "Arretierung oben" },
  { feld: "arretierungUnten", kategorie: "arretierung", titel: "Arretierung unten" },
  { feld: "einlaufwinkel", kategorie: "einlaufwinkel", titel: "Einlaufwinkel" },
];

/** Massfelder eines Paneels (Zehntelmillimeter, ab 0); Drehpunkt nur beim Öffnungsflügel. */
export const PANEEL_MASSE: readonly { feld: "griffX" | "griffZ" | "drehpunktX" | "ausschnitt2X"; titel: string; hilfe: string; nurFluegel: boolean }[] = [
  { feld: "griffX", titel: "Griff ab Kante", hilfe: "Abstand des Griffs ab Paneelkante; leer = nicht angegeben", nurFluegel: false },
  { feld: "griffZ", titel: "Griffhöhe", hilfe: "Höhe des Griffs; leer = nicht angegeben", nurFluegel: false },
  { feld: "drehpunktX", titel: "Drehpunkt ab Kante", hilfe: "Lage des Drehpunkts; leer = nicht angegeben", nurFluegel: true },
  { feld: "ausschnitt2X", titel: "2. Ausschnitt ab Kante", hilfe: "leer = kein zweiter Ausschnitt", nurFluegel: false },
];

export interface SeiteEingabe extends SeiteDetails {
  /** Seitenlänge in Zehntelmillimetern: Aussenmass der Anlage, fertige Aussenkante der Laufprofile (Burak 17.12.2026) */
  laenge: number;
  /**
   * Knickwinkel zur nächsten Seite in Zehntelgrad (Burak 17.12.2026): 0 = gerade weiter, 900 = rechtwinklige Ecke.
   * Positiv = Knick nach innen (Raumseite), negativ = nach aussen (Burak 17.12.2026). Bei der letzten Seite null.
   */
  winkelNaechste: number | null;
  /** Wandanschluss links/rechts: Winkel zur Wand in Zehntelgrad, null = kein Wandanschluss */
  wandLinks: number | null;
  wandRechts: number | null;
  /** zusätzlicher Abstand zur Wand in Zehntelmillimetern (nur mit Wandanschluss) */
  wandabstand: number | null;
  /**
   * Korrektur Länge je Elementstoss in Zehntelmillimetern für diese Seite; null = Vorgabe aus dem Vorgabestamm
   * (Burak 17.12.2026: optional anpassbar).
   */
  korrekturJeStoss: number | null;
  aufteilung: Aufteilung;
  paneele: PaneelEingabe[];
  /** Anordnung LP unten und Entwässerung abweichend von der Anlage (Ci40 Sides); fehlt/null = wie Anlage */
  anordnungUnten?: string | null;
  entwaesserung?: string | null;
}

/** Korrektur je Elementstoss, die für eine Seite gilt: eigener Wert oder Vorgabe. */
export function stossKorrektur(s: Pick<SeiteEingabe, "korrekturJeStoss">, regeln: Pick<AnlageRegeln, "korrekturJeStoss">): number {
  return s.korrekturJeStoss ?? regeln.korrekturJeStoss;
}

/** Regeln aus dem Vorgabestamm, die die Prüfung braucht. */
export interface AnlageRegeln {
  /** höchste Paneelbreite in Zehntelmillimetern (Vorgabe cover.paneel_max_breite) */
  paneelMaxBreite: number;
  /** Korrektur Länge je Elementstoss in Zehntelmillimetern (Vorgabe cover.korrektur_je_stoss) */
  korrekturJeStoss: number;
  /** Überstand GRP über das Glas je Ende in Zehntelmillimetern (Vorgabe cover.grp_ueberstand) */
  grpUeberstand: number;
  /** Luft je Ende der Anlage (erste Seite links, letzte Seite rechts) in Zehntelmillimetern (Vorgabe cover.luft_wandende) */
  luftWandende: number;
  /** Eckmass für den Glasabzug an einer Ecke nach innen, Zehntelmillimeter (Vorgabe cover.abzug_ecke_mass, 267) */
  abzugEckeMass: number;
  /** Glasabstand an der Ecke, Zehntelmillimeter (Vorgabe cover.ecke_glasabstand, 20); auch für das GRP-Ende */
  eckeGlasabstand: number;
  /** Fasenbreite Glas, Zehntelmillimeter (Vorgabe cover.glas_fase, 12); für den Glasabzug an Ecken nach aussen */
  glasFase: number;
  /** Glasstärke des gewählten Glastyps, Zehntelmillimeter (Produktstamm, nicht Vorgabe); null = unbekannt */
  glasstaerke?: number | null;
}

/**
 * Anzahl Paneele bei automatischer Aufteilung: Fixmass-Paneele plus so viele weitere, dass keines breiter als die
 * Höchstbreite wird. Gerechnet auf der eingegebenen Seitenlänge (Aussenmass); Abzüge für Profile, Fugen und Ecken
 * kommen mit C3.
 */
export function paneelAnzahlAutomatisch(laenge: number, fixBreiten: number[], maxBreite: number, korrekturJeStoss: number, grpUeberstand: number): number {
  const fixSumme = fixBreiten.reduce((a, b) => a + b, 0);
  if (!(maxBreite > 0) || laenge - fixSumme <= 0) return Math.max(1, fixBreiten.length);
  // jedes weitere Paneel bringt einen Stoss mehr; kleinste Anzahl, bei der kein freies Paneel zu breit wird
  for (let frei = 1; frei <= ANLAGE_GRENZEN.paneeleJeSeite; frei++) {
    const n = fixBreiten.length + frei;
    if (aufteilLaenge(laenge, n, korrekturJeStoss, grpUeberstand) - fixSumme <= frei * maxBreite) return n;
  }
  return fixBreiten.length + ANLAGE_GRENZEN.paneeleJeSeite;
}

/**
 * Glaslänge, die auf die Paneele aufgeteilt wird (Burak 17.12.2026): Seitenlänge minus Korrektur je Elementstoss
 * × (Anzahl − 1) minus 2 × Überstand GRP je Paneel. So ergeben alle GRP (Glas + 2 × Überstand) plus Korrektur
 * genau die Seitenlänge, bündig an beiden Enden. Ecken: offene Fragen 39 und 44.
 */
export function aufteilLaenge(laenge: number, anzahlPaneele: number, korrekturJeStoss: number, grpUeberstand: number): number {
  return laenge - Math.max(0, anzahlPaneele - 1) * korrekturJeStoss - anzahlPaneele * 2 * grpUeberstand;
}

type GlasSeite = Pick<SeiteEingabe, "laenge" | "korrekturJeStoss" | "paneele" | "winkelNaechste">;
type GlasRegeln = Pick<AnlageRegeln, "korrekturJeStoss" | "grpUeberstand" | "luftWandende" | "abzugEckeMass" | "eckeGlasabstand"> &
  Partial<Pick<AnlageRegeln, "glasFase" | "glasstaerke">>;

/**
 * Glasabzug je Seite an einer Ecke nach innen (Ci40-Regel, Burak 18.12.2026): Gehrung G = (180° − Knick) / 2,
 * Abzug = Eckmass / tan(G) + Glasabstand / sin(G) − Glasabstand. 90° → 27.5 (R2).
 * Ecke nach aussen (Ci40-Regel, G > 90°, d = G − 90°): Abzug = −((Eckmass − Glasstärke + 2 × Fase) × tan d − (Glasabstand / cos d − Glasabstand)),
 * negativ = Glas wird länger (H3 −20°, Glas 8 mm: −3.7; Ci40 Front −2.3, Seite −4.3). null = gerade oder Glasstärke/Fase fehlt.
 */
export function eckAbzug(knick: number, regeln: Pick<AnlageRegeln, "abzugEckeMass" | "eckeGlasabstand"> & Partial<Pick<AnlageRegeln, "glasFase" | "glasstaerke">>): number | null {
  if (knick < 0 && knick > -1800) {
    const t = regeln.glasstaerke;
    if (t == null || t <= 0 || regeln.glasFase === undefined) return null;
    const d = (-knick / 20) * (Math.PI / 180);
    const g = regeln.eckeGlasabstand;
    return Math.round(-((regeln.abzugEckeMass - t + 2 * regeln.glasFase) * Math.tan(d) - (g / Math.cos(d) - g)));
  }
  if (!(knick > 0 && knick < 1800)) return null;
  const g = ((1800 - knick) / 20) * (Math.PI / 180);
  return Math.round(regeln.abzugEckeMass / Math.tan(g) + regeln.eckeGlasabstand / Math.sin(g) - regeln.eckeGlasabstand);
}

/** Knick an den beiden Enden einer Seite; null = Ende der Anlage (Wand oder frei). */
function knickeAnEnden(seiten: readonly GlasSeite[], i: number): [number | null, number | null] {
  return [i > 0 ? seiten[i - 1]!.winkelNaechste : null, i < seiten.length - 1 ? seiten[i]!.winkelNaechste : null];
}

/**
 * Abzug an den Enden einer Seite vor dem Aufteilen (Burak 18.12.2026): am Ende der Anlage die Luft am Wandende,
 * an einer Ecke der Eckabzug (eckAbzug). Ecke nach aussen ohne Glasstärke: kein Abzug, siehe eckenOhneRegel.
 */
export function seiteAbzugEnden(seiten: readonly GlasSeite[], i: number, regeln: GlasRegeln): number {
  return knickeAnEnden(seiten, i).reduce<number>((summe, k) => summe + (k === null ? regeln.luftWandende : (eckAbzug(k, regeln) ?? 0)), 0);
}

/** Hinweise zu Ecken, für die es noch keine Regel gibt (Glasbreite dort zu gross, offene Frage 44). */
export function eckenOhneRegel(seiten: readonly GlasSeite[], regeln?: Parameters<typeof eckAbzug>[1]): string[] {
  return seiten.slice(0, -1).flatMap((s, i) =>
    s.winkelNaechste !== null && s.winkelNaechste !== 0 && (regeln ? eckAbzug(s.winkelNaechste, regeln) === null : !(s.winkelNaechste > 0 && s.winkelNaechste < 1800))
      ? [`Ecke Seite ${i + 1}/${i + 2} (Knick ${s.winkelNaechste / 10}°): Glasabzug ohne Regel (Ecke nach aussen braucht die Glasstärke des Glastyps), Glas wird zu breit gerechnet.`]
      : [],
  );
}

/** Glaslänge einer Seite zum Aufteilen (Seite − Abzug an den Enden − Korrektur − Überstand GRP). */
export function seiteGlasLaenge(seiten: readonly GlasSeite[], i: number, regeln: GlasRegeln): number {
  const s = seiten[i]!;
  return aufteilLaenge(s.laenge - seiteAbzugEnden(seiten, i, regeln), s.paneele.length, stossKorrektur(s, regeln), regeln.grpUeberstand);
}

/** Länge GRP eines Paneels: Glasbreite + 2 × Überstand. */
export function grpLaenge(glasBreite: number, grpUeberstand: number): number {
  return glasBreite + 2 * grpUeberstand;
}

/**
 * Breiten der Paneele einer Seite in Zehntelmillimetern: Fixmasse bleiben, der Rest teilt sich gleichmässig;
 * nicht teilbare Zehntel gehen an die ersten freien Paneele (Rundung vorläufig, mit C3 zu bestätigen).
 * Gibt null zurück, wenn die Aufteilung nicht aufgeht.
 */
export function paneelBreiten(laenge: number, paneele: Pick<PaneelEingabe, "fixBreite">[]): number[] | null {
  if (!(laenge > 0) || paneele.length === 0) return null;
  const fix = paneele.reduce((a, p) => a + (p.fixBreite ?? 0), 0);
  const frei = paneele.filter((p) => p.fixBreite === null).length;
  const rest = laenge - fix;
  if (frei === 0) return rest === 0 ? paneele.map((p) => p.fixBreite!) : null;
  if (rest < frei) return null;
  const basis = Math.floor(rest / frei);
  let uebrig = rest - basis * frei;
  return paneele.map((p) => {
    if (p.fixBreite !== null) return p.fixBreite;
    const b = basis + (uebrig > 0 ? 1 : 0);
    if (uebrig > 0) uebrig--;
    return b;
  });
}

export interface AnlageEingabe {
  /** lichte Höhe zwischen den Laufprofilen in Zehntelmillimetern */
  hoehe: number;
  seiten: SeiteEingabe[];
  /** Angaben aus der Ci40-Auftragsmaske ausser Geometrie (Anzahl, Höhen, Dichtungen, Oberflächen …) */
  ausfuehrung: AnlageAusfuehrung;
}

import { seiteDetailsAusJson, seiteDetailsPruefen, zusatzAusJson, zusatzPruefen, type SeiteDetails, type Zusatzbauteil } from "./seite";
import { AUSFUEHRUNG_AUSWAHL, ausfuehrungAusJson, ausfuehrungPruefen, auswahlIds, type AnlageAusfuehrung, type AuswahlKategorie } from "./ausfuehrung";

/**
 * Felder, die je Seite von der Anlage abweichen dürfen (Burak 17.12.2026, wie Ci40). Die Wärmebehandlung gilt immer
 * für alle Paneele der Anlage (Burak 17.12.2026), keine Abweichung je Paneel.
 */
export const SEITE_AUSWAHL = AUSFUEHRUNG_AUSWAHL.filter((d) => d.feld === "anordnungUnten" || d.feld === "entwaesserung") as readonly {
  feld: "anordnungUnten" | "entwaesserung";
  kategorie: AuswahlKategorie;
  titel: string;
}[];

/**
 * Alle gewählten Einträge der Auswahllisten einer Anlage (Ausführung, Seiten, Paneele) mit Kategorie und Titel
 * für Meldungen, zur Prüfung gegen die Datenbank.
 */
export function anlageAuswahlIds(a: AnlageEingabe): { kategorie: AuswahlKategorie; titel: string; id: string }[] {
  const r: { kategorie: AuswahlKategorie; titel: string; id: string }[] = auswahlIds(a.ausfuehrung).map(({ kategorie, titel, id }) => ({ kategorie, titel, id }));
  a.seiten.forEach((s, i) => {
    for (const d of SEITE_AUSWAHL) {
      const v = s[d.feld];
      if (typeof v === "string" && v) r.push({ kategorie: d.kategorie, titel: `Seite ${i + 1}, ${d.titel}`, id: v });
    }
    s.paneele.forEach((p, j) => {
      for (const d of PANEEL_AUSWAHL) {
        const v = p[d.feld];
        if (typeof v === "string" && v) r.push({ kategorie: d.kategorie, titel: `Seite ${i + 1}, Paneel ${j + 1}, ${d.titel}`, id: v });
      }
    });
  });
  return r;
}

const AUSWAHL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const auswahlOk = (v: unknown) => v === undefined || v === null || (typeof v === "string" && AUSWAHL_ID.test(v));

export const ANLAGE_GRENZEN = { seiten: 12, paneeleJeSeite: 30 } as const;

const BEWEGUNGEN: readonly PaneelBewegung[] = ["fest", "links", "rechts"];
const RICHTUNGEN: readonly FluegelRichtung[] = ["innen", "aussen"];

const ganz = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const winkelOk = (v: number) => v > 0 && v < 3600;
/** Knick: echt zwischen −180 und +180 Grad (±180° hiesse, die nächste Seite läuft zurück). */
const knickOk = (v: number) => v > -1800 && v < 1800;

/**
 * Formale Prüfung: vollständig, positiv, Winkel zwischen 0 und 360 Grad. Keine Konstruktionsregeln
 * (Mindest-/Höchstmasse, Paneelbreiten) – die kommen mit C3 aus dem Vorgabestamm.
 * Gibt die Fehler in Klartext zurück (leer = in Ordnung).
 */
export function anlagePruefen(a: AnlageEingabe, regeln: AnlageRegeln): string[] {
  const f: string[] = [];
  if (!ganz(a.hoehe) || a.hoehe <= 0) f.push("Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle).");
  f.push(...ausfuehrungPruefen(a.ausfuehrung));
  if (!Array.isArray(a.seiten) || a.seiten.length === 0) {
    f.push("Mindestens eine Seite erfassen.");
    return f;
  }
  if (a.seiten.length > ANLAGE_GRENZEN.seiten) f.push(`Höchstens ${ANLAGE_GRENZEN.seiten} Seiten.`);
  a.seiten.forEach((s, i) => {
    const n = `Seite ${i + 1}`;
    const letzte = i === a.seiten.length - 1;
    if (!ganz(s.laenge) || s.laenge <= 0) f.push(`${n}: Länge fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle).`);
    if (letzte) {
      if (s.winkelNaechste !== null) f.push(`${n}: die letzte Seite hat keinen Winkel zur nächsten Seite.`);
    } else if (!ganz(s.winkelNaechste) || !knickOk(s.winkelNaechste)) {
      f.push(`${n}: Knickwinkel zur nächsten Seite fehlt oder liegt nicht zwischen −180 und +180 Grad.`);
    }
    if (s.wandLinks !== null && (!ganz(s.wandLinks) || !winkelOk(s.wandLinks))) f.push(`${n}: Wandwinkel links liegt nicht zwischen 0 und 360 Grad.`);
    if (s.wandRechts !== null && (!ganz(s.wandRechts) || !winkelOk(s.wandRechts))) f.push(`${n}: Wandwinkel rechts liegt nicht zwischen 0 und 360 Grad.`);
    if (s.wandLinks !== null && i > 0) f.push(`${n}: Wandanschluss links ist nur bei der ersten Seite möglich.`);
    if (s.wandRechts !== null && !letzte) f.push(`${n}: Wandanschluss rechts ist nur bei der letzten Seite möglich.`);
    if (s.wandabstand !== null) {
      if (!ganz(s.wandabstand) || s.wandabstand < 0) f.push(`${n}: Wandabstand ist ungültig.`);
      else if (s.wandLinks === null && s.wandRechts === null) f.push(`${n}: Wandabstand nur mit Wandanschluss.`);
    }
    for (const d of SEITE_AUSWAHL) if (!auswahlOk(s[d.feld])) f.push(`${n}: ${d.titel}: Auswahl ungültig.`);
    f.push(...seiteDetailsPruefen(s, n));
    const korrekturOk = s.korrekturJeStoss === null || (ganz(s.korrekturJeStoss) && s.korrekturJeStoss >= 0);
    if (!korrekturOk) f.push(`${n}: Korrektur je Stoss ist ungültig (mm, ab 0, höchstens eine Nachkommastelle).`);
    if (!Array.isArray(s.paneele) || s.paneele.length === 0) f.push(`${n}: mindestens ein Paneel.`);
    else if (s.paneele.length > ANLAGE_GRENZEN.paneeleJeSeite) f.push(`${n}: höchstens ${ANLAGE_GRENZEN.paneeleJeSeite} Paneele.`);
    else {
      s.paneele.forEach((p, j) => {
        const pn = `${n}, Paneel ${j + 1}`;
        if (p.fixBreite !== null && (!ganz(p.fixBreite) || p.fixBreite <= 0)) f.push(`${pn}: Fixmass ist ungültig.`);
        if (!BEWEGUNGEN.includes(p.bewegung)) f.push(`${pn}: Bewegung ungültig.`);
        if (p.fluegel && (p.oeffnet === null || !RICHTUNGEN.includes(p.oeffnet))) f.push(`${pn}: Öffnungsrichtung des Flügels fehlt.`);
        if (!p.fluegel && p.oeffnet !== null) f.push(`${pn}: Öffnungsrichtung nur bei einem Öffnungsflügel.`);
        for (const d of PANEEL_AUSWAHL) if (!auswahlOk(p[d.feld])) f.push(`${pn}: ${d.titel}: Auswahl ungültig.`);
        for (const d of PANEEL_MASSE) {
          const v = p[d.feld];
          if (v === undefined || v === null) continue;
          if (!ganz(v) || v < 0) f.push(`${pn}: ${d.titel} ist ungültig (mm, ab 0, höchstens eine Nachkommastelle).`);
          else if (d.nurFluegel && !p.fluegel) f.push(`${pn}: ${d.titel} nur bei einem Öffnungsflügel.`);
        }
        f.push(...zusatzPruefen(p.zusatzbauteile, pn));
      });
      const fixOk = s.paneele.every((p) => p.fixBreite === null || (ganz(p.fixBreite) && p.fixBreite > 0));
      if (fixOk && korrekturOk && ganz(s.laenge) && s.laenge > 0) aufteilungPruefen(a.seiten, i, n, regeln, f);
    }
  });
  return f;
}

function aufteilungPruefen(seiten: SeiteEingabe[], index: number, n: string, regeln: AnlageRegeln, f: string[]) {
  const s = seiten[index]!;
  const fix = s.paneele.filter((p) => p.fixBreite !== null).map((p) => p.fixBreite!);
  if (s.aufteilung !== "automatisch" && s.aufteilung !== "anzahl") {
    f.push(`${n}: Aufteilung ungültig.`);
    return;
  }
  if (s.aufteilung === "automatisch") {
    const soll = paneelAnzahlAutomatisch(s.laenge - seiteAbzugEnden(seiten, index, regeln), fix, regeln.paneelMaxBreite, stossKorrektur(s, regeln), regeln.grpUeberstand);
    if (s.paneele.length !== soll) {
      f.push(`${n}: bei automatischer Aufteilung gehören ${soll} Paneele dazu, erfasst sind ${s.paneele.length}.`);
      return;
    }
  }
  const b = paneelBreiten(seiteGlasLaenge(seiten, index, regeln), s.paneele);
  if (!b) {
    f.push(
      fix.length === s.paneele.length
        ? `${n}: die Fixmasse ergeben zusammen nicht die Seitenlänge.`
        : `${n}: die Fixmasse lassen für die übrigen Paneele keinen Platz.`,
    );
    return;
  }
  const breitestes = Math.max(...b.filter((_, i) => s.paneele[i]!.fixBreite === null), 0);
  if (breitestes > regeln.paneelMaxBreite) {
    f.push(`${n}: Paneele wären ${breitestes / 10} mm breit, höchstens ${regeln.paneelMaxBreite / 10} mm. Mehr Paneele eingeben oder automatisch aufteilen.`);
  }
}

/** Liest eine Anlage aus unbekannten Daten (JSON aus dem Formular oder der Datenbank); null bei falscher Form. */
export function anlageAusJson(roh: unknown): AnlageEingabe | null {
  if (!roh || typeof roh !== "object") return null;
  const o = roh as Record<string, unknown>;
  if (!Array.isArray(o.seiten)) return null;
  const zahlOderNull = (v: unknown) => (v === null || v === undefined ? null : ganz(v) ? v : Number.NaN);
  const textOderNull = (v: unknown) => (v === null || v === undefined || v === "" ? null : typeof v === "string" ? v : "ungültig");
  const seiten: SeiteEingabe[] = [];
  for (const s of o.seiten) {
    if (!s || typeof s !== "object") return null;
    const x = s as Record<string, unknown>;
    if (!Array.isArray(x.paneele)) return null;
    const paneele: PaneelEingabe[] = [];
    for (const p of x.paneele) {
      if (!p || typeof p !== "object") return null;
      const q = p as Record<string, unknown>;
      paneele.push({
        bewegung: q.bewegung as PaneelBewegung,
        fixBreite: zahlOderNull(q.fixBreite),
        fluegel: q.fluegel === true,
        oeffnet: (q.oeffnet ?? null) as FluegelRichtung | null,
        ...Object.fromEntries(PANEEL_AUSWAHL.filter((d) => q[d.feld] !== undefined).map((d) => [d.feld, textOderNull(q[d.feld])])),
        ...Object.fromEntries(PANEEL_MASSE.filter((d) => q[d.feld] !== undefined).map((d) => [d.feld, zahlOderNull(q[d.feld])])),
        ...(q.zusatzbauteile !== undefined ? { zusatzbauteile: zusatzAusJson(q.zusatzbauteile) } : {}),
      });
    }
    seiten.push({
      laenge: ganz(x.laenge) ? x.laenge : Number.NaN,
      winkelNaechste: zahlOderNull(x.winkelNaechste),
      wandLinks: zahlOderNull(x.wandLinks),
      wandRechts: zahlOderNull(x.wandRechts),
      wandabstand: zahlOderNull(x.wandabstand),
      korrekturJeStoss: zahlOderNull(x.korrekturJeStoss),
      // Anlagen aus der ersten Fassung (vor 17.12.2026) hatten nur eine Anzahl
      aufteilung: (x.aufteilung ?? "anzahl") as Aufteilung,
      paneele,
      ...seiteDetailsAusJson(x),
      ...(x.anordnungUnten !== undefined ? { anordnungUnten: textOderNull(x.anordnungUnten) } : {}),
      ...(x.entwaesserung !== undefined ? { entwaesserung: textOderNull(x.entwaesserung) } : {}),
    });
  }
  return { hoehe: ganz(o.hoehe) ? o.hoehe : Number.NaN, seiten, ausfuehrung: ausfuehrungAusJson(o.ausfuehrung) };
}

/** Kurzbeschreibung, z. B. «3 Seiten, 9 Paneele, 2 Öffnungsflügel». */
export function anlageKurztext(a: AnlageEingabe): string {
  const paneele = a.seiten.reduce((n, s) => n + s.paneele.length, 0);
  const fluegel = a.seiten.reduce((n, s) => n + s.paneele.filter((p) => p.fluegel).length, 0);
  const teile = [`${a.seiten.length} ${a.seiten.length === 1 ? "Seite" : "Seiten"}`, `${paneele} ${paneele === 1 ? "Paneel" : "Paneele"}`];
  if (fluegel) teile.push(`${fluegel} ${fluegel === 1 ? "Öffnungsflügel" : "Öffnungsflügel"}`);
  return teile.join(", ");
}

export interface Punkt {
  x: number;
  y: number;
}

export interface SkizzeSeite {
  von: Punkt;
  bis: Punkt;
  /** Teilungspunkte zwischen den Paneelen (nach paneelBreiten, ohne Abzüge) */
  teilungen: Punkt[];
  /** Mitte je Paneel mit Art für die Beschriftung */
  paneele: { mitte: Punkt; bewegung: PaneelBewegung; fluegel: boolean }[];
}

export interface Skizze {
  seiten: SkizzeSeite[];
  /** Wandlinien (kurze Striche am Anfang bzw. Ende) */
  waende: { von: Punkt; bis: Punkt }[];
  min: Punkt;
  max: Punkt;
}

/**
 * Skizze von oben: Seiten aneinandergehängt, Start nach rechts, an jeder Ecke um den Knickwinkel gedreht.
 * Paneele nach paneelBreiten (Fixmasse, Rest gleichmässig), ohne Abzüge. Einheit: Zehntelmillimeter.
 */
export function anlageSkizze(a: AnlageEingabe): Skizze {
  let richtung = 0;
  let p: Punkt = { x: 0, y: 0 };
  const seiten: SkizzeSeite[] = [];
  const alle: Punkt[] = [p];
  for (const s of a.seiten) {
    const dx = Math.cos(richtung);
    const dy = Math.sin(richtung);
    const bis = { x: p.x + dx * s.laenge, y: p.y + dy * s.laenge };
    const auf = (t: number) => ({ x: p.x + dx * t, y: p.y + dy * t });
    const breiten = paneelBreiten(s.laenge, s.paneele) ?? s.paneele.map(() => s.laenge / Math.max(1, s.paneele.length));
    const starts = breiten.map((_, i) => breiten.slice(0, i).reduce((a, b) => a + b, 0));
    seiten.push({
      von: p,
      bis,
      teilungen: starts.slice(1).map((t) => auf(t)),
      paneele: s.paneele.map((q, i) => ({ mitte: auf(starts[i]! + breiten[i]! / 2), bewegung: q.bewegung, fluegel: q.fluegel })),
    });
    alle.push(bis);
    if (s.winkelNaechste !== null) richtung += (s.winkelNaechste / 1800) * Math.PI;
    p = bis;
  }
  const waende: Skizze["waende"] = [];
  const wandlaenge = Math.max(...a.seiten.map((s) => s.laenge)) * 0.15;
  const erste = a.seiten[0];
  const letzte = a.seiten[a.seiten.length - 1];
  if (erste && erste.wandLinks !== null && seiten[0]) {
    const s0 = seiten[0];
    const r = Math.atan2(s0.bis.y - s0.von.y, s0.bis.x - s0.von.x) + Math.PI - (erste.wandLinks / 1800) * Math.PI;
    const w = { x: s0.von.x + Math.cos(r) * wandlaenge, y: s0.von.y + Math.sin(r) * wandlaenge };
    waende.push({ von: s0.von, bis: w });
    alle.push(w);
  }
  const sl = seiten[seiten.length - 1];
  if (letzte && letzte.wandRechts !== null && sl) {
    const r = Math.atan2(sl.bis.y - sl.von.y, sl.bis.x - sl.von.x) + (letzte.wandRechts / 1800) * Math.PI;
    const w = { x: sl.bis.x + Math.cos(r) * wandlaenge, y: sl.bis.y + Math.sin(r) * wandlaenge };
    waende.push({ von: sl.bis, bis: w });
    alle.push(w);
  }
  return {
    seiten,
    waende,
    min: { x: Math.min(...alle.map((q) => q.x)), y: Math.min(...alle.map((q) => q.y)) },
    max: { x: Math.max(...alle.map((q) => q.x)), y: Math.max(...alle.map((q) => q.y)) },
  };
}
export * from "./modell";
export * from "./ausfuehrung";
export * from "./seite";
export * from "./profile";
export * from "./glas";
export * from "./bearbeitungen";
