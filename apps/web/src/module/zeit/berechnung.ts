/**
 * Reine Berechnungen der Zeiterfassung (ohne Datenbank): Tagesauswertung der Stempelungen, Soll je Tag, Mindestpause.
 * Zeiten in ganzen Minuten. Tage gelten in Schweizer Zeit (Europe/Zurich).
 */

export type StempelArt = "kommen" | "gehen" | "pause_beginn" | "pause_ende";
export type Zustand = "aus" | "anwesend" | "pause";

const ZONE = "Europe/Zurich";

/** Kalendertag «JJJJ-MM-TT» eines Zeitpunkts in Schweizer Zeit. */
export function tagVon(z: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE }).format(z);
}

/** Uhrzeit «HH:MM» in Schweizer Zeit. */
export function uhrzeit(z: Date): string {
  return new Intl.DateTimeFormat("de-CH", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" }).format(z);
}

/** Erlaubte Folge: aus -> kommen -> anwesend; anwesend -> pause_beginn -> pause -> pause_ende -> anwesend; anwesend|pause -> gehen -> aus. */
export function naechsterZustand(z: Zustand, art: StempelArt): Zustand | null {
  if (art === "kommen") return z === "aus" ? "anwesend" : null;
  if (art === "pause_beginn") return z === "anwesend" ? "pause" : null;
  if (art === "pause_ende") return z === "pause" ? "anwesend" : null;
  return z === "anwesend" || z === "pause" ? "aus" : null;
}

export const STEMPEL_TEXT: Record<StempelArt, string> = { kommen: "Kommen", gehen: "Gehen", pause_beginn: "Pause", pause_ende: "Pause Ende" };

/**
 * Gesetzliche Mindestpause nach Arbeitsgesetz Art. 15 (Stand 2026): über 5½ h 15 Min., über 7 h 30 Min., über 9 h 60 Min.
 * Massgebend ist die Arbeitszeit ohne Pausen.
 */
export function mindestpause(arbeitMin: number): number {
  if (arbeitMin > 9 * 60) return 60;
  if (arbeitMin > 7 * 60) return 30;
  if (arbeitMin > 5 * 60 + 30) return 15;
  return 0;
}

export interface TagAuswertung {
  /** Kommen bis Gehen, in Minuten */
  praesenz: number;
  /** gestempelte Pausen */
  pauseGestempelt: number;
  /** zusätzlich abgezogen, weil die gesetzliche Mindestpause fehlte */
  pauseAbzug: number;
  /** Ist-Arbeitszeit */
  ist: number;
  zustand: Zustand;
  /** Fehlende oder unpassende Stempelungen */
  fehler: string[];
}

const minuten = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));

/**
 * Wertet die Stempelungen eines Tages aus (sortiert nach Zeit). Ist der Tag noch offen (anwesend/Pause),
 * zählt die Zeit bis «bis» (z. B. jetzt); sonst wird ein offener Tag als Fehler markiert.
 */
export function tagAuswerten(stempel: { zeitpunkt: Date; art: StempelArt }[], bis: Date | null, mitMindestpause = true): TagAuswertung {
  let z: Zustand = "aus";
  let seit: Date | null = null;
  let arbeit = 0;
  let pause = 0;
  const fehler: string[] = [];
  for (const s of stempel) {
    const neu = naechsterZustand(z, s.art);
    if (neu === null) {
      fehler.push(`${STEMPEL_TEXT[s.art]} um ${uhrzeit(s.zeitpunkt)} passt nicht (${z === "aus" ? "nicht angemeldet" : z === "pause" ? "in Pause" : "schon anwesend"})`);
      continue;
    }
    if (seit && z === "anwesend") arbeit += minuten(seit, s.zeitpunkt);
    if (seit && z === "pause") pause += minuten(seit, s.zeitpunkt);
    z = neu;
    seit = neu === "aus" ? null : s.zeitpunkt;
  }
  if (z !== "aus" && seit) {
    if (bis) {
      if (z === "anwesend") arbeit += minuten(seit, bis);
      else pause += minuten(seit, bis);
    } else fehler.push("Gehen fehlt");
  }
  const abzug = mitMindestpause && z === "aus" ? Math.max(0, mindestpause(arbeit) - pause) : 0;
  return { praesenz: arbeit + pause, pauseGestempelt: pause, pauseAbzug: Math.min(abzug, arbeit), ist: Math.max(0, arbeit - abzug), zustand: z, fehler };
}

/** Wochentag 1 = Montag … 7 = Sonntag eines Datums «JJJJ-MM-TT». */
export function wochentag(tag: string): number {
  const d = new Date(`${tag}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Soll-Minuten eines Tages: Montag bis Freitag Wochen-Soll × Pensum / 5 (Annahme, offene Frage 30), Feiertage
 * mindern das Soll um ihren Anteil. Ohne Modell kein Soll.
 */
export function sollMinuten(tag: string, modell: { wochenMinuten100: number; pensumBp: number } | null, feiertagProzent = 0): number {
  if (!modell || wochentag(tag) > 5) return 0;
  const tagesSoll = (modell.wochenMinuten100 * modell.pensumBp) / 10000 / 5;
  return Math.round((tagesSoll * (100 - feiertagProzent)) / 100);
}

/** «7:45» bzw. «-1:30» aus Minuten. */
export function stundenMinuten(min: number): string {
  const v = Math.abs(min);
  return `${min < 0 ? "-" : ""}${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

/** Alle Tage von «von» bis «bis» (inklusive). */
export function tageZwischen(von: string, bis: string): string[] {
  const r: string[] = [];
  for (let d = new Date(`${von}T12:00:00Z`); tagVonUtc(d) <= bis; d = new Date(d.getTime() + 86400000)) r.push(tagVonUtc(d));
  return r;
}

function tagVonUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Beginn eines Schweizer Kalendertags als Zeitpunkt (00:00 Europe/Zurich). */
export function tagesbeginn(tag: string): Date {
  // Versatz der Zone um 12 Uhr UTC des Tages bestimmen (Sommer-/Winterzeit), dann 00:00 lokal zurückrechnen
  const mittag = new Date(`${tag}T12:00:00Z`);
  const lokal = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", hour: "2-digit", hourCycle: "h23" }).format(mittag);
  const versatzStunden = Number(lokal) - 12;
  return new Date(Date.UTC(Number(tag.slice(0, 4)), Number(tag.slice(5, 7)) - 1, Number(tag.slice(8, 10)), -versatzStunden));
}


/** Zeitpunkt aus Datum und Uhrzeit «HH:MM» in Schweizer Zeit; null bei ungültiger Eingabe. */
export function zeitpunktLokal(tag: string, hhmm: string): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || !m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return new Date(tagesbeginn(tag).getTime() + (Number(m[1]) * 60 + Number(m[2])) * 60000);
}

export type AbsenzArt = "ferien" | "krankheit" | "unfall" | "militaer" | "weiterbildung" | "kompensation";
export const ABSENZ_TEXT: Record<AbsenzArt, string> = {
  ferien: "Ferien",
  krankheit: "Krankheit",
  unfall: "Unfall",
  militaer: "Militär/Zivildienst",
  weiterbildung: "Weiterbildung",
  kompensation: "Kompensation",
};
export const ABSENZ_ARTEN = Object.keys(ABSENZ_TEXT) as AbsenzArt[];

/**
 * Zeitgutschrift einer bewilligten Absenz an einem Tag: das Tagessoll (bei halbem Tag die Hälfte).
 * Kompensation schreibt nichts gut: der freie Tag geht zulasten des Gleitzeitsaldos.
 */
export function absenzGutschrift(soll: number, art: AbsenzArt, halbtag: boolean): number {
  if (art === "kompensation") return 0;
  return halbtag ? Math.round(soll / 2) : soll;
}

/**
 * Bezogene Ferientage in Zehnteltagen von «von» bis «bis»: Montag bis Freitag, Feiertage zählen nicht
 * (halber Feiertag = halber Ferientag), halber Ferientag = 5 Zehntel. Annahme offene Frage 30: Arbeitstage Mo–Fr.
 */
export function ferientageZehntel(von: string, bis: string, halbtag: boolean, feiertagProzent: (tag: string) => number): number {
  let summe = 0;
  for (const tag of tageZwischen(von, bis)) {
    if (wochentag(tag) > 5) continue;
    const rest = 100 - feiertagProzent(tag);
    summe += (rest * (halbtag ? 5 : 10)) / 100;
  }
  return Math.round(summe);
}

/** Zehnteltage als Text: 250 -> «25», 225 -> «22,5». */
export function tageText(zehntel: number): string {
  const v = zehntel / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ",");
}
