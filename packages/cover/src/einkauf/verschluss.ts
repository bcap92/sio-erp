/**
 * Einkauf Seil und Drehgriff (Ci40 «Einkauf → Seil / Drehgriff», CBLProduction.Locks4Purchase): je Öffnungsflügel
 * mit Verschluss ein Bestellteil. Einkaufsgruppe wie Ci40 LockSfs.PurchaseGroup: 2 = Seil (Länge je Stück),
 * 3 = Drehgriff (Drückerpaar, nach Schieberichtung), 0 = nichts zu bestellen.
 * Seillänge wie Ci40 CBLItem.CableLengths (Burak 18.12.2026: Ci40-Code und SQL-Daten gelten):
 *  - einteiliges Seil: Glashöhe − Korrektur
 *  - zweiteilig (Drehknopf): oben = Glashöhe − Griffhöhe − Korrektur Knopf − Korrektur oben + Versatz unten + Balustrade,
 *    unten = Griffhöhe − Korrektur Knopf − Korrektur unten − Versatz unten − Balustrade.
 * Versatz unten = Höhenversatz der Teillänge unten (Ci40 DistanceZ); im neuen System noch nicht erfasst, also 0.
 * Alle Masse in Zehntelmillimetern.
 */
import type { AnlageEingabe } from "../anlage/index";
import liste from "./ci40-verschluss-einkauf.json";

export type EinkaufGruppe = "keine" | "seil" | "drehgriff";

export interface VerschlussEinkauf {
  gruppe: EinkaufGruppe;
  /** 0 = kein Seil, 1 = einteilig, 2 = zweiteilig (oben und unten) */
  seil: 0 | 1 | 2;
  korrektur: number;
  korrekturOben: number;
  korrekturUnten: number;
  korrekturKnopf: number;
}

export interface Ci40VerschlussEinkauf {
  ci40Id: number;
  name: string;
  kurz: string;
  aktiv: boolean;
  einkauf: VerschlussEinkauf;
}

/** Ci40-Werte (LockSfs.PurchaseGroup + LockSfProperties cable*, Export 18.12.2026) */
export const CI40_VERSCHLUSS_EINKAUF = liste as Ci40VerschlussEinkauf[];

export const EINKAUF_GRUPPE_TEXT: Record<EinkaufGruppe, string> = { keine: "nichts zu bestellen", seil: "Seil (Länge je Stück)", drehgriff: "Drehgriff (Drückerpaar)" };

export const KEIN_EINKAUF: VerschlussEinkauf = { gruppe: "keine", seil: 0, korrektur: 0, korrekturOben: 0, korrekturUnten: 0, korrekturKnopf: 0 };

/** Prüft Werte aus dem Formular; Korrekturen 0 bis 500 mm. */
export function verschlussEinkaufPruefen(roh: unknown): { ok: true; wert: VerschlussEinkauf } | { ok: false; fehler: string[] } {
  const r = (roh ?? {}) as Record<string, unknown>;
  const f: string[] = [];
  const gruppe = r.gruppe as EinkaufGruppe;
  if (!(gruppe in EINKAUF_GRUPPE_TEXT)) f.push("Einkaufsgruppe ungültig.");
  const seil = Number(r.seil);
  if (![0, 1, 2].includes(seil)) f.push("Seil: 0, 1 oder 2.");
  if (gruppe === "seil" && seil === 0) f.push("Einkaufsgruppe Seil braucht ein- oder zweiteiliges Seil.");
  const mass = (k: string, t: string) => {
    const v = Number(r[k]);
    if (!Number.isSafeInteger(v) || v < 0 || v > 5000) {
      f.push(`${t}: 0 bis 500 mm.`);
      return 0;
    }
    return v;
  };
  const wert: VerschlussEinkauf = {
    gruppe,
    seil: seil as 0 | 1 | 2,
    korrektur: mass("korrektur", "Seil-Korrekturwert"),
    korrekturOben: mass("korrekturOben", "Korrektur oben"),
    korrekturUnten: mass("korrekturUnten", "Korrektur unten"),
    korrekturKnopf: mass("korrekturKnopf", "Korrektur Drehknopf"),
  };
  return f.length ? { ok: false, fehler: f } : { ok: true, wert };
}

export interface SeilMasse {
  glasHoehe: number;
  /** Griffhöhe (Paneel Griff Z) */
  griffZ: number | null;
  /** Höhe Balustrade, null = keine */
  balustrade: number | null;
  /** Höhenversatz der Teillänge unten (Ci40 DistanceZ), heute 0 */
  versatzUnten: number;
}

/** Seillängen (oben/einteilig, unten) wie Ci40 CableLengths; null = Griffhöhe fehlt bei zweiteiligem Seil. */
export function seilLaengen(e: VerschlussEinkauf, m: SeilMasse): { laenge: number; laenge2: number | null } | null {
  if (e.seil === 1) return { laenge: m.glasHoehe - e.korrektur, laenge2: null };
  if (e.seil === 2) {
    if (m.griffZ === null) return null;
    const b = m.balustrade ?? 0;
    return {
      laenge: m.glasHoehe - m.griffZ - e.korrekturKnopf - e.korrekturOben + m.versatzUnten + b,
      laenge2: m.griffZ - e.korrekturKnopf - e.korrekturUnten - m.versatzUnten - b,
    };
  }
  return { laenge: 0, laenge2: null };
}

export interface VerschlussTeil {
  seite: number;
  paneel: number;
  /** «S1-P1» */
  name: string;
  verschluss: string;
  gruppe: Exclude<EinkaufGruppe, "keine">;
  /** Schieberichtung des Flügels (Ci40 unterscheidet Drehgriffe danach) */
  bewegung: string;
  /** Seil: Länge je Stück (oben bzw. einteilig), Zehntelmillimeter; Drehgriff: null */
  laenge: number | null;
  /** zweiteiliges Seil: Länge unten */
  laenge2: number | null;
}

export interface VerschlussQuelle {
  eingabe: AnlageEingabe;
  glasHoehe: number;
  verschluss: (id: string) => { name: string; einkauf: VerschlussEinkauf | null } | null;
}

/** Bestellteile einer Anlage: je Öffnungsflügel mit Verschluss der Gruppe Seil oder Drehgriff. */
export function anlageVerschlussTeile(q: VerschlussQuelle): { teile: VerschlussTeil[]; offen: string[] } {
  const teile: VerschlussTeil[] = [];
  const offen: string[] = [];
  q.eingabe.seiten.forEach((s, i) =>
    s.paneele.forEach((p, k) => {
      if (!p.fluegel || !p.verschluss) return;
      const name = `S${i + 1}-P${k + 1}`;
      const v = q.verschluss(p.verschluss);
      if (!v) return void offen.push(`${name}: Verschluss nicht gefunden.`);
      if (!v.einkauf) return void offen.push(`${name}: Verschluss «${v.name}» ohne Einkaufsangaben.`);
      if (v.einkauf.gruppe === "keine") return;
      let laenge: number | null = null;
      let laenge2: number | null = null;
      if (v.einkauf.gruppe === "seil") {
        const l = seilLaengen(v.einkauf, { glasHoehe: q.glasHoehe, griffZ: p.griffZ ?? null, balustrade: q.eingabe.ausfuehrung.hoeheBalustrade, versatzUnten: 0 });
        if (!l) return void offen.push(`${name}: Griffhöhe fehlt für die Seillänge.`);
        if (l.laenge <= 0 || (l.laenge2 !== null && l.laenge2 <= 0)) return void offen.push(`${name}: Seillänge nicht positiv, Griffhöhe prüfen.`);
        laenge = l.laenge;
        laenge2 = l.laenge2;
      }
      teile.push({ seite: i + 1, paneel: k + 1, name, verschluss: v.name, gruppe: v.einkauf.gruppe, bewegung: p.bewegung, laenge, laenge2 });
    }),
  );
  return { teile, offen };
}

export interface VerschlussEintrag {
  anlage: string;
  teil: VerschlussTeil;
}

export interface VerschlussPosition {
  pos: number;
  gruppe: Exclude<EinkaufGruppe, "keine">;
  verschluss: string;
  /** Seil: Stücklänge; zweiteilig ergibt zwei Positionen (oben, unten) wie Ci40 */
  laenge: number | null;
  stueck: "einteilig" | "oben" | "unten" | null;
  bewegung: string | null;
  menge: number;
  teile: { anlage: string; name: string }[];
}

/**
 * Positionen wie Ci40 (Schlüssel Verschluss + Länge bei Seil, Verschluss + Schieberichtung bei Drehgriff).
 * Zweiteilige Seile ergeben je ein Stück oben und unten.
 */
export function verschlussPositionen(eintraege: VerschlussEintrag[]): VerschlussPosition[] {
  const m = new Map<string, VerschlussPosition>();
  const dazu = (e: VerschlussEintrag, laenge: number | null, stueck: VerschlussPosition["stueck"], bewegung: string | null) => {
    const key = [e.teil.gruppe, e.teil.verschluss, laenge ?? "", stueck ?? "", bewegung ?? ""].join("|");
    const p = m.get(key) ?? { pos: 0, gruppe: e.teil.gruppe, verschluss: e.teil.verschluss, laenge, stueck, bewegung, menge: 0, teile: [] };
    p.menge += 1;
    p.teile.push({ anlage: e.anlage, name: e.teil.name });
    m.set(key, p);
  };
  for (const e of eintraege) {
    if (e.teil.gruppe === "drehgriff") dazu(e, null, null, e.teil.bewegung);
    else if (e.teil.laenge2 === null) dazu(e, e.teil.laenge, "einteilig", null);
    else {
      dazu(e, e.teil.laenge, "oben", null);
      dazu(e, e.teil.laenge2, "unten", null);
    }
  }
  const liste = [...m.values()].sort(
    (a, b) => a.gruppe.localeCompare(b.gruppe) || a.verschluss.localeCompare(b.verschluss) || (b.laenge ?? 0) - (a.laenge ?? 0) || (a.bewegung ?? "").localeCompare(b.bewegung ?? ""),
  );
  liste.forEach((p, i) => (p.pos = i + 1));
  return liste;
}
