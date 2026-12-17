import { SIO_LOGO_PNG, SIO_LOGO_VERHAELTNIS } from "./sio-logo";

/**
 * SIO-Briefbogen für PDF-Ausgaben (pdfkit): Masse aus dem Briefbogen-PDF des CD-Manuals V3 (Burak 17.12.2026).
 * Logo oben links, Absenderzeile über dem Adressfenster rechts (Fenstercouvert C5/C4, SN 010130),
 * Fusszeile mit Adresse und Kontakt, roter Doppelstrich unten rechts. Wird von Belegen und Bestellungen genutzt.
 */

export const MM = 72 / 25.4;
export const A4 = { b: 210 * MM, h: 297 * MM };
/** Ränder: Logo und Text links bei 26 mm; unten Platz für Fusszeile und Designelement. */
export const RAND = { l: 26 * MM, r: 15 * MM, o: 15 * MM, u: 45 * MM };
/** Breite des Textbereichs */
export const BREITE = A4.b - RAND.l - RAND.r;
/** SIO-Farben aus dem CD-Manual */
export const SIO_ROT = "#e73e3b";
export const SIO_SCHWARZ = "#1e120d";
const LOGO_BREITE = 29.6 * MM;

export interface BriefAdresse {
  name: string;
  strasse: string | null;
  hausnummer: string | null;
  plz: string;
  ort: string;
  /** ISO-Ländercode, z. B. CH */
  land: string;
}

/** Telefon, E-Mail, Webseite für die Fusszeile (Verwaltung › Zahlungsempfänger) */
export interface FirmenKontakt {
  telefon: string | null;
  email: string | null;
  webseite: string | null;
}

export function adresseZeilen(a: BriefAdresse): string[] {
  return [a.name, [a.strasse, a.hausnummer].filter(Boolean).join(" "), `${a.land !== "CH" ? `${a.land}-` : ""}${a.plz} ${a.ort}`].filter((z) => z.trim());
}

/** Logo oben links (Breite 29,6 mm, 25 mm vom oberen Rand). */
export function briefLogo(doc: PDFKit.PDFDocument) {
  doc.image(SIO_LOGO_PNG, RAND.l, 25 * MM, { width: LOGO_BREITE, height: LOGO_BREITE / SIO_LOGO_VERHAELTNIS });
}

/** Absenderzeile klein über dem Fenster, Empfänger im rechten Fenster. */
export function briefAdressfeld(doc: PDFKit.PDFDocument, absender: BriefAdresse | null, empfaenger: string[]) {
  if (absender) {
    doc.font("Helvetica").fontSize(7).fillColor(SIO_SCHWARZ).text(adresseZeilen(absender).join(", "), 118 * MM, 45 * MM, { width: 77 * MM });
  }
  doc.font("Helvetica").fontSize(10).fillColor(SIO_SCHWARZ).text(empfaenger.join("\n"), 118 * MM, 50 * MM, { width: 77 * MM, lineGap: 1 });
}

/**
 * Fusszeile und Designelement wie SIO-Briefbogen: Firmenadresse links (Name in SIO-Rot), Kontakt in der zweiten Spalte,
 * unten rechts der diagonale Doppelstrich (2 pt, aufwärts) in SIO-Rot. Masse aus dem Briefbogen-PDF des CD-Manuals.
 */
export function briefFuss(doc: PDFKit.PDFDocument, absender: BriefAdresse | null, kontakt: FirmenKontakt | null) {
  doc.save();
  // Doppelstrich: zwei parallele Linien (Steigung wie Briefbogen), laufen über den rechten und unteren Seitenrand hinaus
  const steigung = 160 / 180;
  const strich = (xRand: number, yRand: number) => {
    const yUnten = A4.h + 5 * MM;
    doc.moveTo(xRand + 5 * MM * steigung, yRand - 5 * MM).lineTo(xRand - (yUnten - yRand) * steigung, yUnten);
  };
  strich(A4.b, 238.2 * MM); // erste Linie trifft den rechten Rand 238,2 mm ab oben
  strich(A4.b, 269.0 * MM);
  doc.lineWidth(2).strokeColor(SIO_ROT).stroke();
  if (absender) {
    const y0 = 268.3 * MM;
    const zeile = 4.9 * MM;
    const x1 = 37.4 * MM;
    const x2 = 70.9 * MM;
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(SIO_ROT).text(absender.name, x1, y0, { lineBreak: false });
    const adresse = adresseZeilen(absender).slice(1);
    doc.font("Helvetica").fillColor(SIO_SCHWARZ);
    adresse.forEach((t, i) => doc.text(t, x1, y0 + (i + 1) * zeile, { lineBreak: false }));
    const k = [kontakt?.telefon, kontakt?.email, kontakt?.webseite].filter((t): t is string => !!t);
    k.forEach((t, i) => doc.text(t, x2, y0 + i * zeile, { lineBreak: false }));
  }
  doc.restore();
}

