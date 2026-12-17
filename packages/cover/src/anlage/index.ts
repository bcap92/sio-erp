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

export interface PaneelEingabe {
  bewegung: PaneelBewegung;
  /** Öffnungsflügel (Ci40 «IsOpenPanel»): Paneel lässt sich drehen */
  fluegel: boolean;
  /** nur bei Öffnungsflügel */
  oeffnet: FluegelRichtung | null;
}

export interface SeiteEingabe {
  /** Seitenlänge in Zehntelmillimetern: Aussenmass der Anlage, fertige Aussenkante der Laufprofile (Burak 17.12.2026) */
  laenge: number;
  /**
   * Knickwinkel zur nächsten Seite in Zehntelgrad (Burak 17.12.2026): 0 = gerade weiter, 900 = rechtwinklige Ecke.
   * Positiv = Knick zur Raumseite (innen), negativ = nach aussen (Vorzeichen zu bestätigen). Bei der letzten Seite null.
   */
  winkelNaechste: number | null;
  /** Wandanschluss links/rechts: Winkel zur Wand in Zehntelgrad, null = kein Wandanschluss */
  wandLinks: number | null;
  wandRechts: number | null;
  /** zusätzlicher Abstand zur Wand in Zehntelmillimetern (nur mit Wandanschluss) */
  wandabstand: number | null;
  paneele: PaneelEingabe[];
}

export interface AnlageEingabe {
  /** lichte Höhe zwischen den Laufprofilen in Zehntelmillimetern */
  hoehe: number;
  seiten: SeiteEingabe[];
}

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
export function anlagePruefen(a: AnlageEingabe): string[] {
  const f: string[] = [];
  if (!ganz(a.hoehe) || a.hoehe <= 0) f.push("Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle).");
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
    if (!Array.isArray(s.paneele) || s.paneele.length === 0) f.push(`${n}: mindestens ein Paneel.`);
    else if (s.paneele.length > ANLAGE_GRENZEN.paneeleJeSeite) f.push(`${n}: höchstens ${ANLAGE_GRENZEN.paneeleJeSeite} Paneele.`);
    else
      s.paneele.forEach((p, j) => {
        const pn = `${n}, Paneel ${j + 1}`;
        if (!BEWEGUNGEN.includes(p.bewegung)) f.push(`${pn}: Bewegung ungültig.`);
        if (p.fluegel && (p.oeffnet === null || !RICHTUNGEN.includes(p.oeffnet))) f.push(`${pn}: Öffnungsrichtung des Flügels fehlt.`);
        if (!p.fluegel && p.oeffnet !== null) f.push(`${pn}: Öffnungsrichtung nur bei einem Öffnungsflügel.`);
      });
  });
  return f;
}

/** Liest eine Anlage aus unbekannten Daten (JSON aus dem Formular oder der Datenbank); null bei falscher Form. */
export function anlageAusJson(roh: unknown): AnlageEingabe | null {
  if (!roh || typeof roh !== "object") return null;
  const o = roh as Record<string, unknown>;
  if (!Array.isArray(o.seiten)) return null;
  const zahlOderNull = (v: unknown) => (v === null || v === undefined ? null : ganz(v) ? v : Number.NaN);
  const seiten: SeiteEingabe[] = [];
  for (const s of o.seiten) {
    if (!s || typeof s !== "object") return null;
    const x = s as Record<string, unknown>;
    if (!Array.isArray(x.paneele)) return null;
    const paneele: PaneelEingabe[] = [];
    for (const p of x.paneele) {
      if (!p || typeof p !== "object") return null;
      const q = p as Record<string, unknown>;
      paneele.push({ bewegung: q.bewegung as PaneelBewegung, fluegel: q.fluegel === true, oeffnet: (q.oeffnet ?? null) as FluegelRichtung | null });
    }
    seiten.push({
      laenge: ganz(x.laenge) ? x.laenge : Number.NaN,
      winkelNaechste: zahlOderNull(x.winkelNaechste),
      wandLinks: zahlOderNull(x.wandLinks),
      wandRechts: zahlOderNull(x.wandRechts),
      wandabstand: zahlOderNull(x.wandabstand),
      paneele,
    });
  }
  return { hoehe: ganz(o.hoehe) ? o.hoehe : Number.NaN, seiten };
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
  /** Teilungspunkte zwischen den Paneelen (gleichmässig, nur zur Darstellung) */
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
 * Paneele werden gleichmässig geteilt – nur Darstellung, keine Berechnung. Einheit: Zehntelmillimeter.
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
    const n = Math.max(1, s.paneele.length);
    const auf = (t: number) => ({ x: p.x + dx * s.laenge * t, y: p.y + dy * s.laenge * t });
    seiten.push({
      von: p,
      bis,
      teilungen: Array.from({ length: n - 1 }, (_, i) => auf((i + 1) / n)),
      paneele: s.paneele.map((q, i) => ({ mitte: auf((i + 0.5) / n), bewegung: q.bewegung, fluegel: q.fluegel })),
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
