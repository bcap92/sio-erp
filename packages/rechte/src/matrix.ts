/**
 * Rollen und Rechte gemäss Soll-Konzept (Tabelle «Rollen und Rechte»), bestätigt von Burak am 16.12.2026.
 * L = lesen, B = bearbeiten, F = freigeben, – = kein Zugriff.
 * Einschränkungen (z. B. «eigene Aufträge») werden in den Modulen durchgesetzt; hier sind sie dokumentiert.
 */

export const ROLLEN = [
  "geschaeftsleitung",
  "auftragsabwicklung",
  "werkstatt",
  "montage",
  "buchhaltung_personal",
  "administrator",
] as const;
export type Rolle = (typeof ROLLEN)[number];

export const ROLLEN_NAMEN: Record<Rolle, string> = {
  geschaeftsleitung: "Geschäftsleitung",
  auftragsabwicklung: "Auftragsabwicklung",
  werkstatt: "Werkstatt",
  montage: "Montage",
  buchhaltung_personal: "Buchhaltung/Personal",
  administrator: "Administrator",
};

export const BEREICHE = [
  "kontakte_projekte",
  "belege",
  "werkauftrag_planung",
  "material",
  "produktion",
  "zeit_eigene",
  "zeit_andere",
  "finanzen",
  "einstellungen",
] as const;
export type Bereich = (typeof BEREICHE)[number];

export const BEREICH_NAMEN: Record<Bereich, string> = {
  kontakte_projekte: "Kontakte/Projekte",
  belege: "Belege",
  werkauftrag_planung: "Werkauftrag/Planung",
  material: "Material",
  produktion: "Produktion",
  zeit_eigene: "Zeit eigene",
  zeit_andere: "Zeit andere",
  finanzen: "Finanzen",
  einstellungen: "Einstellungen",
};

export type Stufe = "-" | "L" | "B" | "F";
export type Aktion = "lesen" | "bearbeiten" | "freigeben";

export interface Recht {
  stufe: Stufe;
  /** Fachliche Einschränkung aus dem Soll-Konzept, im jeweiligen Modul durchzusetzen. */
  einschraenkung?: string;
}

const r = (stufe: Stufe, einschraenkung?: string): Recht =>
  einschraenkung === undefined ? { stufe } : { stufe, einschraenkung };

export const RECHTE_MATRIX: Record<Rolle, Record<Bereich, Recht>> = {
  geschaeftsleitung: {
    kontakte_projekte: r("L"),
    belege: r("F"),
    werkauftrag_planung: r("L"),
    material: r("L"),
    produktion: r("L"),
    zeit_eigene: r("B"),
    zeit_andere: r("F"),
    finanzen: r("F"),
    einstellungen: r("L"),
  },
  auftragsabwicklung: {
    kontakte_projekte: r("B"),
    belege: r("B"),
    werkauftrag_planung: r("B"),
    material: r("B"),
    produktion: r("B"),
    zeit_eigene: r("B"),
    zeit_andere: r("F", "Team"),
    finanzen: r("L"),
    einstellungen: r("-"),
  },
  werkstatt: {
    kontakte_projekte: r("-"),
    belege: r("-"),
    werkauftrag_planung: r("L", "eigene Aufträge"),
    material: r("L", "Entnahme buchen"),
    produktion: r("B"),
    zeit_eigene: r("B"),
    zeit_andere: r("-"),
    finanzen: r("-"),
    einstellungen: r("-"),
  },
  montage: {
    kontakte_projekte: r("L"),
    belege: r("L"),
    werkauftrag_planung: r("L"),
    material: r("L", "Entnahme buchen"),
    produktion: r("B"),
    zeit_eigene: r("B"),
    zeit_andere: r("F", "Team, Leitung"),
    finanzen: r("-"),
    einstellungen: r("-"),
  },
  buchhaltung_personal: {
    kontakte_projekte: r("L"),
    belege: r("B"),
    werkauftrag_planung: r("L"),
    material: r("L", "Lagerwert"),
    produktion: r("-"),
    zeit_eigene: r("B"),
    zeit_andere: r("B"),
    finanzen: r("B"),
    einstellungen: r("-"),
  },
  administrator: {
    kontakte_projekte: r("B"),
    belege: r("B"),
    werkauftrag_planung: r("B"),
    material: r("B"),
    produktion: r("B"),
    zeit_eigene: r("B"),
    zeit_andere: r("L"),
    finanzen: r("L"),
    einstellungen: r("B"),
  },
};

const ERLAUBT: Record<Stufe, readonly Aktion[]> = {
  "-": [],
  L: ["lesen"],
  B: ["lesen", "bearbeiten"],
  F: ["lesen", "freigeben"],
};

/** Darf eine Person mit diesen Rollen die Aktion im Bereich ausführen? Mehrere Rollen addieren sich. */
export function darf(rollen: readonly Rolle[], bereich: Bereich, aktion: Aktion): boolean {
  return rollen.some((rolle) => ERLAUBT[RECHTE_MATRIX[rolle][bereich].stufe].includes(aktion));
}

/** Bereiche, die eine Person mindestens lesen darf (für die Navigation). */
export function sichtbareBereiche(rollen: readonly Rolle[]): Bereich[] {
  return BEREICHE.filter((b) => darf(rollen, b, "lesen"));
}

export function istRolle(wert: string): wert is Rolle {
  return (ROLLEN as readonly string[]).includes(wert);
}

/**
 * Preise (Einstand, Kalkulation) sieht nur, wer Finanzen mindestens lesen darf:
 * Geschäftsleitung, Auftragsabwicklung, Buchhaltung/Personal, Administrator.
 * Werkstatt und Montage sehen Artikel ohne Preise (Entscheid Burak 16.12.2026, offene Frage 15).
 */
export function darfPreiseSehen(rollen: readonly Rolle[]): boolean {
  return darf(rollen, "finanzen", "lesen");
}

/**
 * Entnahme buchen: wer Material bearbeitet, und Rollen mit der Einschränkung «Entnahme buchen»
 * (Werkstatt, Montage; Soll-Konzept). Zugang und Korrektur bleiben beim Bearbeiten-Recht.
 */
export function darfEntnahmeBuchen(rollen: readonly Rolle[]): boolean {
  return darf(rollen, "material", "bearbeiten") || rollen.some((rolle) => RECHTE_MATRIX[rolle].material.einschraenkung === "Entnahme buchen");
}
