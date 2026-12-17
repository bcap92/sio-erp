/**
 * Seiten-Reiter wie Ci40 (Tabelle Sides, Partiallengths, RelSidesParts): weitere Angaben je Seite, Teillängen der
 * Laufprofile und Zusatzbauteile. Hier wird nur erfasst und formal geprüft; was die Angaben für Masse, Stückliste
 * und Fertigung bedeuten, kommt mit C3 bis C6 (offene Frage 42). Masse in Zehntelmillimetern.
 */

/** Lage eines Zusatzbauteils an der Seite. */
export type ZusatzLage = "unten" | "oben" | "seite" | "paneel";
export const ZUSATZ_LAGEN: readonly { lage: ZusatzLage; text: string }[] = [
  { lage: "unten", text: "Laufprofil unten" },
  { lage: "oben", text: "Laufprofil oben" },
  { lage: "seite", text: "Seite allgemein" },
  { lage: "paneel", text: "am Paneel" },
];

export interface Zusatzbauteil {
  /** Artikel aus dem Artikelstamm */
  artikelId: string;
  /** Anzahl Stück, ganze Zahl ab 1 */
  menge: number;
  lage: ZusatzLage;
  /** Lage ab Seitenanfang; null = nicht angegeben */
  positionX: number | null;
  /** Länge bei Profilteilen; null = nicht angegeben */
  laenge: number | null;
}

/** Zähler, die Ci40 berechnet und AVOR übersteuern kann (Ci40 Count… mit Set…New); null = automatisch (ab C3). */
export const SEITE_ZAEHLER: readonly { feld: "anzahlWasserschlitze" | "anzahlModuleUnten" | "anzahlModuleOben" | "anzahlMontageloecherUnten" | "anzahlMontageloecherOben"; titel: string; ci40: string }[] = [
  { feld: "anzahlWasserschlitze", titel: "Wasserschlitze", ci40: "CountWaterslots" },
  { feld: "anzahlModuleUnten", titel: "Module unten", ci40: "CountModulesLower" },
  { feld: "anzahlModuleOben", titel: "Module oben", ci40: "CountModulesUpper" },
  { feld: "anzahlMontageloecherUnten", titel: "Montagelöcher unten", ci40: "CountMountingHolesLower" },
  { feld: "anzahlMontageloecherOben", titel: "Montagelöcher oben", ci40: "CountMountingHolesUpper" },
];

/** Masse je Seite (Zehntelmillimeter, ab 0); null = nicht angegeben. */
export const SEITE_MASSE: readonly {
  feld: "ueberstandMaxLinks" | "ueberstandMaxRechts" | "wasserschlitzStart" | "zusLaengeUntenLinks" | "zusLaengeUntenRechts" | "zusLaengeObenLinks" | "zusLaengeObenRechts";
  titel: string;
  ci40: string;
}[] = [
  { feld: "ueberstandMaxLinks", titel: "Überstand max. links", ci40: "OverhangMaxLeft" },
  { feld: "ueberstandMaxRechts", titel: "Überstand max. rechts", ci40: "OverhangMaxRight" },
  { feld: "wasserschlitzStart", titel: "Abstand erster Wasserschlitz", ci40: "WaterslotStartDistance" },
  // Zusatzlänge der Laufprofile an einem Ende, aussen und innen (Referenz R2 V1: oben rechts + 8 mm)
  { feld: "zusLaengeUntenLinks", titel: "Zusatzlänge Laufprofil unten links", ci40: "AdditionalLengthBottomLeft" },
  { feld: "zusLaengeUntenRechts", titel: "Zusatzlänge Laufprofil unten rechts", ci40: "AdditionalLengthBottomRight" },
  { feld: "zusLaengeObenLinks", titel: "Zusatzlänge Laufprofil oben links", ci40: "AdditionalLengthTopleft" },
  { feld: "zusLaengeObenRechts", titel: "Zusatzlänge Laufprofil oben rechts", ci40: "AdditionalLengthTopRight" },
];

export const SEITE_SCHALTER: readonly { feld: "eckmontage" | "entwaesserungNurBeiPaneel"; titel: string; ci40: string }[] = [
  { feld: "eckmontage", titel: "Eckmontage", ci40: "IsCornerMounted" },
  { feld: "entwaesserungNurBeiPaneel", titel: "Entwässerung nur wo Paneel", ci40: "DrainageOnlyWherePanel" },
];

export const SEITE_GRENZEN = { teillaengen: 20, zusatzbauteile: 50, menge: 9999, zaehler: 999 } as const;

/** Felder der Seiten-Reiter, alle optional (Anlagen vor dem 17.12.2026 haben sie nicht). */
export interface SeiteDetails {
  eckmontage?: boolean;
  entwaesserungNurBeiPaneel?: boolean;
  ueberstandMaxLinks?: number | null;
  ueberstandMaxRechts?: number | null;
  wasserschlitzStart?: number | null;
  zusLaengeUntenLinks?: number | null;
  zusLaengeUntenRechts?: number | null;
  zusLaengeObenLinks?: number | null;
  zusLaengeObenRechts?: number | null;
  anzahlWasserschlitze?: number | null;
  anzahlModuleUnten?: number | null;
  anzahlModuleOben?: number | null;
  anzahlMontageloecherUnten?: number | null;
  anzahlMontageloecherOben?: number | null;
  /** Teillängen der Laufprofile von links nach rechts (Ci40 Partiallengths); null/fehlt = automatisch (ab C3) */
  teillaengenUnten?: number[] | null;
  teillaengenOben?: number[] | null;
  zusatzbauteile?: Zusatzbauteil[];
}

const ganz = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LAGEN = ZUSATZ_LAGEN.map((l) => l.lage);

/** Formale Prüfung der Seiten-Reiter; n = «Seite 1». Ob die Artikel existieren, prüft der Server. */
export function seiteDetailsPruefen(s: SeiteDetails, n: string): string[] {
  const f: string[] = [];
  for (const d of SEITE_SCHALTER) if (s[d.feld] !== undefined && typeof s[d.feld] !== "boolean") f.push(`${n}: ${d.titel} ungültig.`);
  for (const d of SEITE_MASSE) {
    const v = s[d.feld];
    if (v !== undefined && v !== null && (!ganz(v) || v < 0)) f.push(`${n}: ${d.titel} ist ungültig (mm, ab 0, höchstens eine Nachkommastelle).`);
  }
  for (const d of SEITE_ZAEHLER) {
    const v = s[d.feld];
    if (v !== undefined && v !== null && (!ganz(v) || v < 0 || v > SEITE_GRENZEN.zaehler)) f.push(`${n}: ${d.titel}: ganze Zahl von 0 bis ${SEITE_GRENZEN.zaehler} oder leer (automatisch).`);
  }
  for (const [feld, titel] of [["teillaengenUnten", "Teillängen unten"], ["teillaengenOben", "Teillängen oben"]] as const) {
    const t = s[feld];
    if (t === undefined || t === null) continue;
    if (!Array.isArray(t) || t.length === 0 || t.length > SEITE_GRENZEN.teillaengen) f.push(`${n}: ${titel}: 1 bis ${SEITE_GRENZEN.teillaengen} Längen oder leer (automatisch).`);
    else if (!t.every((x) => ganz(x) && x > 0)) f.push(`${n}: ${titel}: jede Länge grösser 0 (mm, höchstens eine Nachkommastelle).`);
  }
  f.push(...zusatzPruefen(s.zusatzbauteile, n));
  return f;
}

/** Liest die Seiten-Reiter aus JSON; fehlende Felder bleiben weg, falsche bleiben sichtbar ungültig. */
export function seiteDetailsAusJson(x: Record<string, unknown>): SeiteDetails {
  const d: Record<string, unknown> = {};
  const zahl = (v: unknown) => (v === null ? null : ganz(v) ? v : Number.NaN);
  for (const s of SEITE_SCHALTER) if (x[s.feld] !== undefined) d[s.feld] = x[s.feld];
  for (const s of [...SEITE_MASSE, ...SEITE_ZAEHLER]) if (x[s.feld] !== undefined) d[s.feld] = zahl(x[s.feld]);
  for (const k of ["teillaengenUnten", "teillaengenOben"]) if (x[k] !== undefined) d[k] = x[k] === null ? null : Array.isArray(x[k]) ? (x[k] as unknown[]).map(zahl) : [Number.NaN];
  if (x.zusatzbauteile !== undefined) d.zusatzbauteile = zusatzAusJson(x.zusatzbauteile);
  return d as SeiteDetails;
}

/** Summe der Teillängen (zur Anzeige neben der Seitenlänge; ob sie aufgehen muss, klärt Frage 42). */
export function teillaengenSumme(t: number[] | null | undefined): number | null {
  return t && t.length ? t.reduce((a, b) => a + b, 0) : null;
}

/** Alle Artikel der Zusatzbauteile einer Anlage, an Seiten und Paneelen (zur Prüfung und Anzeige). */
export function zusatzArtikelIds(seiten: (SeiteDetails & { paneele?: { zusatzbauteile?: Zusatzbauteil[] }[] })[]): string[] {
  const ids = (z: unknown) => (Array.isArray(z) ? (z as Zusatzbauteil[]).map((b) => b.artikelId) : []);
  return [...new Set(seiten.flatMap((s) => [...ids(s.zusatzbauteile), ...(s.paneele ?? []).flatMap((p) => ids(p.zusatzbauteile))]))];
}

/** Prüft Zusatzbauteile (an einer Seite oder einem Paneel); n = «Seite 1» oder «Seite 1, Paneel 2». */
export function zusatzPruefen(z: Zusatzbauteil[] | undefined, n: string): string[] {
  const f: string[] = [];
  if (z !== undefined) {
    if (!Array.isArray(z) || z.length > SEITE_GRENZEN.zusatzbauteile) f.push(`${n}: höchstens ${SEITE_GRENZEN.zusatzbauteile} Zusatzbauteile.`);
    else
      z.forEach((b, i) => {
        const bn = `${n}, Zusatzbauteil ${i + 1}`;
        if (!b || typeof b.artikelId !== "string" || !ID.test(b.artikelId)) f.push(`${bn}: Artikel fehlt.`);
        if (!ganz(b?.menge) || b.menge < 1 || b.menge > SEITE_GRENZEN.menge) f.push(`${bn}: Menge ist eine ganze Zahl von 1 bis ${SEITE_GRENZEN.menge}.`);
        if (!LAGEN.includes(b?.lage)) f.push(`${bn}: Lage ungültig.`);
        for (const [k, t] of [["positionX", "Position"], ["laenge", "Länge"]] as const) {
          const v = b?.[k];
          if (v !== null && (!ganz(v) || v < 0)) f.push(`${bn}: ${t} ist ungültig (mm, ab 0).`);
        }
      });
  }
  return f;
}

/** Liest Zusatzbauteile aus JSON; Falsches bleibt sichtbar ungültig. */
export function zusatzAusJson(v: unknown): Zusatzbauteil[] {
  const zahl = (x: unknown) => (x === null ? null : ganz(x) ? x : Number.NaN);
  return (Array.isArray(v)
    ? v.map((b) => {
        const o = (b ?? {}) as Record<string, unknown>;
        return { artikelId: o.artikelId, menge: o.menge, lage: o.lage, positionX: zahl(o.positionX ?? null), laenge: zahl(o.laenge ?? null) };
      })
    : "ungültig") as Zusatzbauteil[];
}
