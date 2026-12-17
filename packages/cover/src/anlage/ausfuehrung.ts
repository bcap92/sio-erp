/**
 * Ausführung einer COVER-Anlage: Angaben aus der Ci40-Auftragsmaske (Tabelle «Glazings» und Auftragsposition), die
 * nicht Geometrie sind: Anzahl, Lieferdatum, Höhen, Anordnung, Entwässerung, Wärmebehandlung, Montagelöcher,
 * Dichtungen, Oberflächen und zwei Schalter.
 *
 * Dichtungen sind Artikel (Burak 17.12.2026), Oberflächen und die übrigen Listen nur Angaben.
 * Die Auswahlwerte (z. B. welche Anordnungen es gibt) stehen nicht im Code: Ci40 holt sie aus einer Werteliste, die
 * nicht vorliegt. Im neuen System pflegt sie SIO selbst als Auswahllisten (Seite COVER, Auswahllisten). Was die
 * Angaben für Masse, Stückliste und Fertigung bedeuten, kommt mit C3 bis C6 (offene Frage 40).
 *
 * Masse in Zehntelmillimetern, alles Ganzzahlen.
 */

/** Kategorien der Auswahllisten, mit dem Ci40-Namen zur Nachverfolgung. */
export type AuswahlKategorie =
  | "anordnung"
  | "entwaesserung"
  | "waermebehandlung"
  | "dichtung_lp"
  | "rundschnur_grp"
  | "buerste_grp"
  | "oberflaeche"
  | "verschluss"
  | "arretierung"
  | "einlaufwinkel";

export interface AuswahlKategorieDefinition {
  kategorie: AuswahlKategorie;
  name: string;
  beschreibung: string;
  ci40: string;
  /** Eintrag ist ein Artikel (Stückliste, Preis, Bestellung); Entscheid Burak 17.12.2026: Dichtungen ja, Oberflächen nein */
  artikel: boolean;
}

export const AUSWAHL_KATEGORIEN: readonly AuswahlKategorieDefinition[] = [
  { kategorie: "anordnung", name: "Anordnung Laufprofil unten", beschreibung: "z. B. aufgesetzt oder im Boden versenkt", ci40: "PlacingLowerProfile", artikel: false },
  { kategorie: "entwaesserung", name: "Entwässerung", beschreibung: "Art der Entwässerung im Laufprofil unten", ci40: "Drainage", artikel: false },
  { kategorie: "waermebehandlung", name: "Wärmebehandlung Glas", beschreibung: "gilt für alle Paneele der Anlage, z. B. Heat-Soak-Test", ci40: "HeatTreatment", artikel: false },
  { kategorie: "dichtung_lp", name: "Dichtung Laufprofil", beschreibung: "Dichtung im Laufprofil unten oder oben", ci40: "SealingBasic", artikel: true },
  { kategorie: "rundschnur_grp", name: "Rundschnur Glasrahmenprofil", beschreibung: "Rundschnur im Glasrahmenprofil (GRP)", ci40: "SealingRoundcordGrp", artikel: true },
  { kategorie: "buerste_grp", name: "Bürstendichtung Glasrahmenprofil", beschreibung: "Bürste am GRP unten oder oben", ci40: "SealingBrush", artikel: true },
  { kategorie: "oberflaeche", name: "Oberfläche", beschreibung: "Farbe oder Beschichtung der Profile, z. B. RAL 7016 matt", ci40: "Colors", artikel: false },
  { kategorie: "verschluss", name: "Verschluss", beschreibung: "Verschlusstyp je Paneel, z. B. Typ b mit INOX-Seil", ci40: "LockSfs", artikel: false },
  { kategorie: "arretierung", name: "Arretierung", beschreibung: "Arretierung oben oder unten am Paneel", ci40: "ArrestTop/ArrestBottom", artikel: true },
  { kategorie: "einlaufwinkel", name: "Einlaufwinkel", beschreibung: "Einlaufwinkel am Paneel", ci40: "EntryBracket", artikel: true },
];

export function auswahlKategorie(k: string): AuswahlKategorieDefinition | undefined {
  return AUSWAHL_KATEGORIEN.find((d) => d.kategorie === k);
}

export interface AnlageAusfuehrung {
  /** Anzahl gleicher Anlagen (Ci40 Auftragsposition «Quantity») */
  anzahl: number;
  /** gewünschtes Lieferdatum JJJJ-MM-TT; null = offen */
  lieferdatum: string | null;
  /** Höhe Laufprofil oben aussen (Ci40 «HeightLpOutside»); null = nicht angegeben */
  hoeheLpoAussen: number | null;
  /** Höhe Balustrade (Ci40 «HeightBalustrade»); null = keine */
  hoeheBalustrade: number | null;
  /** Auswahlen: Id eines Eintrags der Auswahlliste; null = nicht gewählt */
  anordnungUnten: string | null;
  entwaesserung: string | null;
  waermebehandlung: string | null;
  dichtungLpUnten: string | null;
  dichtungLpOben: string | null;
  rundschnurGrp: string | null;
  buersteGrpUnten: string | null;
  buersteGrpOben: string | null;
  oberflaecheLpUnten: string | null;
  oberflaecheLpOben: string | null;
  oberflaecheGrpUnten: string | null;
  oberflaecheGrpOben: string | null;
  /** Montagelöcher im Laufprofil unten / oben (Ci40 «MountingHolesLower/Upper») */
  montageloecherUnten: boolean;
  montageloecherOben: boolean;
  /** reduzierten Glasabstand zum Rand verwenden (Ci40 «UseGlassGapEdgeReduced») */
  glasabstandReduziert: boolean;
  /** Schnittwinkel des Glasrahmenprofils verwenden (Ci40 «UseCuttingAngleGlazingProfile») */
  schnittwinkelGrp: boolean;
}

export type AusfuehrungAuswahlFeld =
  | "anordnungUnten"
  | "entwaesserung"
  | "waermebehandlung"
  | "dichtungLpUnten"
  | "dichtungLpOben"
  | "rundschnurGrp"
  | "buersteGrpUnten"
  | "buersteGrpOben"
  | "oberflaecheLpUnten"
  | "oberflaecheLpOben"
  | "oberflaecheGrpUnten"
  | "oberflaecheGrpOben";

/** Welche Auswahlliste zu welchem Feld gehört, mit Titel für Formular und Anzeige; in Anzeigereihenfolge. */
export const AUSFUEHRUNG_AUSWAHL: readonly { feld: AusfuehrungAuswahlFeld; kategorie: AuswahlKategorie; titel: string }[] = [
  { feld: "anordnungUnten", kategorie: "anordnung", titel: "Anordnung LP unten" },
  { feld: "entwaesserung", kategorie: "entwaesserung", titel: "Entwässerung" },
  { feld: "waermebehandlung", kategorie: "waermebehandlung", titel: "Wärmebehandlung Glas" },
  { feld: "dichtungLpUnten", kategorie: "dichtung_lp", titel: "Dichtung LP unten" },
  { feld: "dichtungLpOben", kategorie: "dichtung_lp", titel: "Dichtung LP oben" },
  { feld: "rundschnurGrp", kategorie: "rundschnur_grp", titel: "Rundschnur GRP" },
  { feld: "buersteGrpUnten", kategorie: "buerste_grp", titel: "Bürstendichtung GRP unten" },
  { feld: "buersteGrpOben", kategorie: "buerste_grp", titel: "Bürstendichtung GRP oben" },
  { feld: "oberflaecheLpUnten", kategorie: "oberflaeche", titel: "Oberfläche LP unten" },
  { feld: "oberflaecheLpOben", kategorie: "oberflaeche", titel: "Oberfläche LP oben" },
  { feld: "oberflaecheGrpUnten", kategorie: "oberflaeche", titel: "Oberfläche GRP unten" },
  { feld: "oberflaecheGrpOben", kategorie: "oberflaeche", titel: "Oberfläche GRP oben" },
];

export type AusfuehrungSchalter = "montageloecherUnten" | "montageloecherOben" | "glasabstandReduziert" | "schnittwinkelGrp";

export const AUSFUEHRUNG_SCHALTER: readonly { feld: AusfuehrungSchalter; titel: string }[] = [
  { feld: "montageloecherUnten", titel: "Montagelöcher LP unten" },
  { feld: "montageloecherOben", titel: "Montagelöcher LP oben" },
  { feld: "glasabstandReduziert", titel: "Glasabstand zum Rand reduziert" },
  { feld: "schnittwinkelGrp", titel: "Schnittwinkel GRP verwenden" },
];

export const ANZAHL_HOECHSTENS = 999;

/** Ausführung ohne Angaben: eine Anlage, nichts gewählt, alle Schalter aus. */
export function leereAusfuehrung(): AnlageAusfuehrung {
  return {
    anzahl: 1,
    lieferdatum: null,
    hoeheLpoAussen: null,
    hoeheBalustrade: null,
    anordnungUnten: null,
    entwaesserung: null,
    waermebehandlung: null,
    dichtungLpUnten: null,
    dichtungLpOben: null,
    rundschnurGrp: null,
    buersteGrpUnten: null,
    buersteGrpOben: null,
    oberflaecheLpUnten: null,
    oberflaecheLpOben: null,
    oberflaecheGrpUnten: null,
    oberflaecheGrpOben: null,
    montageloecherUnten: false,
    montageloecherOben: false,
    glasabstandReduziert: false,
    schnittwinkelGrp: false,
  };
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATUM = /^(\d{4})-(\d{2})-(\d{2})$/;

function datumOk(t: string): boolean {
  const m = DATUM.exec(t);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

const ganz = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

/**
 * Formale Prüfung der Ausführung. Ob eine gewählte Id wirklich in der passenden Auswahlliste steht, prüft der
 * Server gegen die Datenbank (auswahlIds liefert die zu prüfenden Ids).
 */
export function ausfuehrungPruefen(a: AnlageAusfuehrung): string[] {
  const f: string[] = [];
  if (!ganz(a.anzahl) || a.anzahl < 1 || a.anzahl > ANZAHL_HOECHSTENS) f.push(`Anzahl muss eine ganze Zahl von 1 bis ${ANZAHL_HOECHSTENS} sein.`);
  if (a.lieferdatum !== null && (typeof a.lieferdatum !== "string" || !datumOk(a.lieferdatum))) f.push("Lieferdatum ist ungültig.");
  if (a.hoeheLpoAussen !== null && (!ganz(a.hoeheLpoAussen) || a.hoeheLpoAussen <= 0)) f.push("Höhe LP oben aussen ist ungültig (mm, höchstens eine Nachkommastelle).");
  if (a.hoeheBalustrade !== null && (!ganz(a.hoeheBalustrade) || a.hoeheBalustrade <= 0)) f.push("Höhe Balustrade ist ungültig (mm, höchstens eine Nachkommastelle).");
  for (const { feld, titel } of AUSFUEHRUNG_AUSWAHL) {
    const v = a[feld];
    if (v !== null && (typeof v !== "string" || !ID.test(v))) f.push(`${titel}: Auswahl ungültig.`);
  }
  for (const { feld, titel } of AUSFUEHRUNG_SCHALTER) if (typeof a[feld] !== "boolean") f.push(`${titel}: ungültig.`);
  return f;
}

/** Gewählte Auswahl-Ids mit ihrer Kategorie, zur Prüfung gegen die Auswahllisten. */
export function auswahlIds(a: AnlageAusfuehrung): { feld: AusfuehrungAuswahlFeld; kategorie: AuswahlKategorie; titel: string; id: string }[] {
  return AUSFUEHRUNG_AUSWAHL.flatMap((d) => (a[d.feld] ? [{ ...d, id: a[d.feld]! }] : []));
}

/** Liest die Ausführung aus JSON; fehlt sie (Anlagen vor dem 17.12.2026), gilt die leere Ausführung. */
export function ausfuehrungAusJson(roh: unknown): AnlageAusfuehrung {
  const leer = leereAusfuehrung();
  if (roh === undefined || roh === null) return leer;
  if (typeof roh !== "object") return { ...leer, anzahl: Number.NaN };
  const o = roh as Record<string, unknown>;
  const zahl = (v: unknown) => (v === null || v === undefined ? null : ganz(v) ? v : Number.NaN);
  const text = (v: unknown) => (v === null || v === undefined || v === "" ? null : typeof v === "string" ? v : "ungültig");
  const r: AnlageAusfuehrung = {
    ...leer,
    anzahl: o.anzahl === undefined ? 1 : ganz(o.anzahl) ? o.anzahl : Number.NaN,
    lieferdatum: text(o.lieferdatum),
    hoeheLpoAussen: zahl(o.hoeheLpoAussen),
    hoeheBalustrade: zahl(o.hoeheBalustrade),
  };
  for (const { feld } of AUSFUEHRUNG_AUSWAHL) r[feld] = text(o[feld]);
  // Schalter: fehlt = aus; alles andere als true/false bleibt sichtbar ungültig
  for (const { feld } of AUSFUEHRUNG_SCHALTER) (r as unknown as Record<string, unknown>)[feld] = o[feld] === undefined ? false : o[feld];
  return r;
}
