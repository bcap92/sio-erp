/**
 * C3 Massberechnung, Teil 1: Zuschnitt der Laufprofile je Seite aus den Regeln, die Referenzanlage R1 belegt
 * (docs/cover/referenzanlagen.md, Burak 17.12.2026):
 * - Seitenlänge = Aussenlänge der Laufprofile (fertige Aussenkante).
 * - Gehrung an einer Ecke = halber Winkel zwischen den Seiten = (180° − Knick) / 2 (R1: Knick 65° → 57.5°).
 * - Gerader Anschluss (Knick 0°), Wand mit 90° und freies Ende: Schnitt 90°.
 * - Innenlänge = Aussenlänge − Profilbreite / tan(Schnittwinkel) je Gehrungsende.
 * - Zweites Profil oben (AMP2 neben ALP2): an jedem Gehrungsende Versatz / tan(Gehrung) länger (R1, R2; Frage 44a),
 *   innen wie oben mit seiner eigenen Breite.
 * Nicht belegt und deshalb nicht gerechnet (offene Fragen 39, 43): Wandanschluss mit anderem Winkel als 90°.
 * Masse in Zehntelmillimetern, Winkel in Zehntelgrad (wie die Eingabe).
 */
import type { AnlageEingabe } from "./index";

export interface ProfilEnde {
  /** Schnittwinkel zur Profilachse in Zehntelgrad (900 = rechtwinklig) */
  winkel: number;
  art: "ecke" | "gerade" | "wand" | "frei" | "stoss";
}

export interface ProfilZuschnitt {
  /** Aussenlänge = Seitenlänge */
  aussen: number;
  /** Innenlänge (Kante zur Anlage hin); null, wenn ein Ende keine belegte Regel hat */
  innen: number | null;
  links: ProfilEnde | null;
  rechts: ProfilEnde | null;
}

export interface SeiteZuschnitt {
  unten: ProfilZuschnitt | null;
  oben: ProfilZuschnitt | null;
  /** zweites Profil oben; null = System ohne zweites Profil oder Breite fehlt */
  oben2?: ProfilZuschnitt | null;
  /** Hinweise, warum etwas nicht gerechnet ist */
  offen: string[];
}

/** Profilbreiten (Zehntelmillimeter) der Laufprofile aus dem COVER-System. */
export interface ProfilBreiten {
  unten: number | null;
  oben: number | null;
  /** zweites Profil oben: Breite und Versatz aussen (Zehntelmillimeter); fehlt/null = keins */
  /** zweites Profil oben: Breite, Versatz aussen (Vorgabe cover.oben2_versatz), Eckwinkel ab Profilende an der Ecke (Vorgabe cover.oben2_eckwinkel_abstand) */
  oben2?: { breite: number | null; versatz: number | null; eckwinkel?: number | null } | null;
}

/** Schnittwinkel an einer Ecke aus dem Knick (Zehntelgrad): (1800 − |Knick|) / 2. */
export function gehrungAusKnick(knick: number): number {
  return Math.round((1800 - Math.abs(knick)) / 2);
}

/**
 * Ende einer Seite: Ecke zur Nachbarseite (Knick), Wand oder frei. null = keine belegte Regel (Wand ≠ 90°).
 * innenKuerzer: true, wenn die Innenkante an diesem Ende kürzer ist als die Aussenkante (Knick nach innen).
 */
function ende(knick: number | null, wand: number | null): { ende: ProfilEnde | null; innenKuerzer: boolean } {
  if (knick !== null) {
    if (knick === 0) return { ende: { winkel: 900, art: "gerade" }, innenKuerzer: true };
    return { ende: { winkel: gehrungAusKnick(knick), art: "ecke" }, innenKuerzer: knick > 0 };
  }
  if (wand === null) return { ende: { winkel: 900, art: "frei" }, innenKuerzer: true };
  if (wand === 900) return { ende: { winkel: 900, art: "wand" }, innenKuerzer: true };
  return { ende: null, innenKuerzer: true };
}

/** Abzug (oder Zuschlag) an einem Gehrungsende: Breite / tan(Winkel), auf Zehntelmillimeter gerundet. */
export function gehrungsAbzug(breite: number, winkel: number): number {
  return winkel === 900 ? 0 : Math.round(breite / Math.tan((winkel / 10) * (Math.PI / 180)));
}

export function profilZuschnitt(aussen: number, breite: number, links: ReturnType<typeof ende>, rechts: ReturnType<typeof ende>, zusatz = 0): ProfilZuschnitt {
  aussen += zusatz;
  const innen =
    links.ende && rechts.ende
      ? aussen - (links.innenKuerzer ? 1 : -1) * gehrungsAbzug(breite, links.ende.winkel) - (rechts.innenKuerzer ? 1 : -1) * gehrungsAbzug(breite, rechts.ende.winkel)
      : null;
  return { aussen, innen, links: links.ende, rechts: rechts.ende };
}

/**
 * Enden der Seite i (wie im Zuschnitt): Schnitt und ob die Innenkante dort kürzer ist. Für das Aufteilen in
 * Teillängen, bei denen nur das erste und das letzte Stück die Enden der Seite tragen.
 */
export function seiteEnden(a: AnlageEingabe, i: number) {
  const s = a.seiten[i]!;
  const vorher = i > 0 ? a.seiten[i - 1]! : null;
  return {
    links: ende(vorher ? vorher.winkelNaechste : null, i === 0 ? s.wandLinks : null),
    rechts: ende(i < a.seiten.length - 1 ? s.winkelNaechste : null, i === a.seiten.length - 1 ? s.wandRechts : null),
  };
}

/** Zuschnitt der Laufprofile unten und oben für jede Seite der Anlage. */
export function anlageZuschnitt(a: AnlageEingabe, breiten: ProfilBreiten): SeiteZuschnitt[] {
  return a.seiten.map((s, i) => {
    const vorher = i > 0 ? a.seiten[i - 1]! : null;
    const links = ende(vorher ? vorher.winkelNaechste : null, i === 0 ? s.wandLinks : null);
    const rechts = ende(i < a.seiten.length - 1 ? s.winkelNaechste : null, i === a.seiten.length - 1 ? s.wandRechts : null);
    const offen: string[] = [];
    if (!links.ende) offen.push("Wand links nicht rechtwinklig: Schnitt noch ohne Regel (offene Frage 43).");
    if (!rechts.ende) offen.push("Wand rechts nicht rechtwinklig: Schnitt noch ohne Regel (offene Frage 43).");
    if (breiten.unten === null) offen.push("Breite Laufprofil unten fehlt im COVER-System.");
    if (breiten.oben === null) offen.push("Breite Laufprofil oben fehlt im COVER-System.");
    const o2 = breiten.oben2;
    if (o2 && o2.breite === null) offen.push("Breite zweites Profil oben fehlt im COVER-System.");
    if (o2 && o2.versatz === null) offen.push("Vorgabewert «Zweites Profil oben: Versatz aussen» fehlt.");
    const zusOben = (s.zusLaengeObenLinks ?? 0) + (s.zusLaengeObenRechts ?? 0);
    const mehr = (e: ReturnType<typeof ende>) => (e.ende?.art === "ecke" && o2?.versatz != null ? (e.innenKuerzer ? 1 : -1) * gehrungsAbzug(o2.versatz, e.ende.winkel) : 0);
    return {
      unten: breiten.unten === null ? null : profilZuschnitt(s.laenge, breiten.unten, links, rechts, (s.zusLaengeUntenLinks ?? 0) + (s.zusLaengeUntenRechts ?? 0)),
      oben: breiten.oben === null ? null : profilZuschnitt(s.laenge, breiten.oben, links, rechts, zusOben),
      ...(o2 ? { oben2: o2.breite === null || o2.versatz === null ? null : profilZuschnitt(s.laenge, o2.breite, links, rechts, zusOben + mehr(links) + mehr(rechts)) } : {}),
      offen,
    };
  });
}
