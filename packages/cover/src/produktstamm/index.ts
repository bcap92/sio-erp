/**
 * COVER-Produktstamm (Etappe C1): technische Eigenschaften der Halbfabrikate, die die Massberechnung braucht.
 * Die Liste der Eigenschaften stammt aus dem Ci40-Code (nur Ideenquelle, Entscheid Burak 16.12.2026): Namen und
 * Bedeutung sind von SIO zu bestätigen. Werte erfasst SIO je Artikel; es gibt keine Standardwerte.
 *
 * Masse in Zehntelmillimetern (CLAUDE.md Regel 5), Winkel in Zehntelgrad, Gewicht in Gramm pro Meter.
 */

export type CoverTeilArt = "glastyp" | "glasleiste" | "laufprofil";

export type EigenschaftEinheit = "mm" | "grad" | "g_m" | "zahl";

export interface EigenschaftDefinition {
  schluessel: string;
  bezeichnung: string;
  einheit: EigenschaftEinheit;
  /** Name des Felds in Ci40 (zur Nachverfolgung, nicht verbindlich) */
  ci40: string;
}

export interface TeilArtDefinition {
  art: CoverTeilArt;
  name: string;
  beschreibung: string;
  eigenschaften: EigenschaftDefinition[];
}

export const COVER_TEILARTEN: readonly TeilArtDefinition[] = [
  {
    art: "glastyp",
    name: "Glastyp",
    beschreibung: "Glas für die Paneele (z. B. ESG 8 mm)",
    eigenschaften: [
      { schluessel: "glasstaerke", bezeichnung: "Glasstärke", einheit: "mm", ci40: "GlassThick" },
      { schluessel: "randabstand", bezeichnung: "Glasabstand zum Rand", einheit: "mm", ci40: "GlassDistanceEdge" },
      { schluessel: "randabstand_reduziert", bezeichnung: "Glasabstand zum Rand, reduziert", einheit: "mm", ci40: "GlassDistanceEdgeReduced" },
      { schluessel: "spalt_oeffnungsfluegel", bezeichnung: "Spalt beim Öffnungsflügel", einheit: "mm", ci40: "Gap4Oe" },
      { schluessel: "ueberstand_glasleiste", bezeichnung: "Überstand Glasleistenprofil", einheit: "mm", ci40: "OverhangGlazingProfile" },
    ],
  },
  {
    art: "glasleiste",
    name: "Glasleistenprofil",
    beschreibung: "Profil, das das Glas oben und unten fasst",
    eigenschaften: [
      { schluessel: "breite", bezeichnung: "Breite", einheit: "mm", ci40: "Width" },
      { schluessel: "hoehe", bezeichnung: "Höhe", einheit: "mm", ci40: "Height" },
      { schluessel: "glastiefe", bezeichnung: "Glastiefe (Glaseinstand)", einheit: "mm", ci40: "GlassDepth" },
      { schluessel: "abstand_hinten", bezeichnung: "Abstand hinten", einheit: "mm", ci40: "DistanceBack" },
      { schluessel: "abstand_mitte_glas_innen", bezeichnung: "Abstand Mittellinie bis Glas innen", einheit: "mm", ci40: "DistanceCl2InsideGlass" },
      { schluessel: "abstand_referenzlinie", bezeichnung: "Abstand zur Referenzlinie", einheit: "mm", ci40: "DistanceReferenceLine" },
      { schluessel: "schnittwinkel", bezeichnung: "Schnittwinkel", einheit: "grad", ci40: "AngleCutting" },
      { schluessel: "gewicht", bezeichnung: "Gewicht pro Meter", einheit: "g_m", ci40: "WeightPerMeter" },
    ],
  },
  {
    art: "laufprofil",
    name: "Laufprofil",
    beschreibung: "Unteres oder oberes Profil, in dem die Paneele laufen",
    eigenschaften: [
      { schluessel: "breite", bezeichnung: "Breite", einheit: "mm", ci40: "Width" },
      { schluessel: "breite2", bezeichnung: "Breite 2", einheit: "mm", ci40: "Width2" },
      { schluessel: "hoehe", bezeichnung: "Höhe", einheit: "mm", ci40: "Height" },
      { schluessel: "hoehe2", bezeichnung: "Höhe 2", einheit: "mm", ci40: "Height2" },
      { schluessel: "versatz_x", bezeichnung: "Versatz X", einheit: "mm", ci40: "OffsetX" },
      { schluessel: "versatz_y", bezeichnung: "Versatz Y", einheit: "mm", ci40: "OffsetY" },
      { schluessel: "versatz_z", bezeichnung: "Versatz Z", einheit: "mm", ci40: "OffsetZ" },
      { schluessel: "anschlag_gruppe", bezeichnung: "Gruppe mechanischer Anschlag", einheit: "zahl", ci40: "GroupMechanicalStop" },
      { schluessel: "gewicht", bezeichnung: "Gewicht pro Meter", einheit: "g_m", ci40: "WeightPerMeter" },
      { schluessel: "emmegi_profil", bezeichnung: "Emmegi-Profilnummer (ohne A/C)", einheit: "zahl", ci40: "EMMEGI_3 / EMMEGI_1" },
    ],
  },
];

export const EINHEIT_TEXT: Record<EigenschaftEinheit, string> = { mm: "mm", grad: "°", g_m: "g/m", zahl: "" };

export function teilArt(art: string): TeilArtDefinition | undefined {
  return COVER_TEILARTEN.find((t) => t.art === art);
}

/** Wert als gespeicherte Ganzzahl: mm und Grad in Zehnteln, g/m und Zahl ganz. */
export function eigenschaftLesen(einheit: EigenschaftEinheit, eingabe: string): number | null {
  const t = eingabe.trim().replace(/'/g, "").replace(",", ".");
  if (einheit === "mm" || einheit === "grad") {
    const m = /^(-?)(\d{1,6})(?:\.(\d))?$/.exec(t);
    if (!m) return null;
    const v = Number(m[2]) * 10 + Number(m[3] ?? "0");
    return m[1] ? -v : v;
  }
  return /^-?\d{1,9}$/.test(t) ? Number(t) : null;
}

export function eigenschaftText(einheit: EigenschaftEinheit, wert: number): string {
  if (einheit === "mm" || einheit === "grad") {
    const v = Math.abs(wert);
    return `${wert < 0 ? "-" : ""}${Math.floor(v / 10)}${v % 10 ? `.${v % 10}` : ""}`;
  }
  return String(wert);
}
export * from "./ci40-teile";
