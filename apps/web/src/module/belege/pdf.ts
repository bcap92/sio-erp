import { formatChf, rappen } from "@sio/cover";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { basispunkteAnzeigen } from "../kontakte/kontakte";
import type { Belegtotal } from "./berechnung";
import { mengeText } from "./berechnung";
import { betragText, ibanAnzeigen, qrReferenzAnzeigen, type QrAdresse } from "./qr";
import type { Zahlteil } from "./zahlteil";
import { SIO_LOGO_PNG, SIO_LOGO_VERHAELTNIS } from "./logo";

/**
 * Druckausgabe eines Belegs als PDF (A4, Helvetica), ohne Browser auf dem Server (ADR 0008).
 * Adressfeld rechts für Schweizer Fenstercouverts C5/C4 (SN 010130). Rechnungen mit QR-Zahlteil
 * unten auf der letzten Seite nach SIX-Style-Guide (105 mm hoch, Empfangsschein 62 mm, Zahlteil 148 mm).
 */

const MM = 72 / 25.4;
const A4 = { b: 210 * MM, h: 297 * MM };
/** Ränder nach SIO-Briefbogen (CD-Manual V3): Logo und Text links bei 26 mm; unten Platz für Fusszeile und Designelement. */
const RAND = { l: 26 * MM, r: 15 * MM, o: 15 * MM, u: 45 * MM };
/** Breite des Textbereichs */
const BREITE = A4.b - RAND.l - RAND.r;
/** SIO-Farben aus dem CD-Manual */
const SIO_ROT = "#e73e3b";
const SIO_SCHWARZ = "#1e120d";
const ZAHLTEIL_H = 105 * MM;

export interface FirmenKontakt {
  telefon: string | null;
  email: string | null;
  webseite: string | null;
}

export interface DruckAdresse {
  zeilen: string[];
}

export interface BelegDruck {
  artName: string;
  nummer: number;
  datum: string;
  entwurf: boolean;
  titel: string;
  projektNummer: string | null;
  absender: QrAdresse | null;
  /** Telefon, E-Mail, Webseite für die Fusszeile (Verwaltung › Firmendaten) */
  kontakt: FirmenKontakt | null;
  empfaenger: DruckAdresse;
  einleitung: string | null;
  schluss: string | null;
  positionen: { pos: number; text: string; mengeTausendstel: number; einheit: string; einzelpreisRappen: number; rabattBp: number; betragRappen: number }[];
  rabattBp: number;
  mwstSatzBp: number;
  total: Belegtotal;
  zahlbar: { tage: number; bis: string } | null;
  zahlteil: Zahlteil | null;
}

const chf = (r: number) => formatChf(rappen(r));
const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

function adresseZeilen(a: QrAdresse): string[] {
  return [a.name, [a.strasse, a.hausnummer].filter(Boolean).join(" "), `${a.land !== "CH" ? `${a.land}-` : ""}${a.plz} ${a.ort}`].filter((z) => z.trim());
}

/** QR-Code als Quadrate zeichnen (46 × 46 mm) mit Schweizerkreuz 7 × 7 mm. */
function qrZeichnen(doc: PDFKit.PDFDocument, inhalt: string, x: number, y: number) {
  const qr = QRCode.create(inhalt, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const groesse = 46 * MM;
  const m = groesse / n;
  doc.save().fillColor("black");
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) doc.rect(x + c * m, y + r * m, m + 0.01, m + 0.01);
  doc.fill();
  const k = 7 * MM;
  const kx = x + (groesse - k) / 2;
  const ky = y + (groesse - k) / 2;
  const s = k / 19.8;
  doc.rect(kx, ky, k, k).fill("white");
  doc.rect(kx + 1.4 * s, ky + 1.4 * s, 17 * s, 17 * s).fill("black");
  doc.rect(kx + 8.3 * s, ky + 4 * s, 3.3 * s, 11 * s).fill("white");
  doc.rect(kx + 4.4 * s, ky + 7.9 * s, 11 * s, 3.3 * s).fill("white");
  doc.restore();
}

function zahlteilZeichnen(doc: PDFKit.PDFDocument, z: Zahlteil) {
  const y0 = A4.h - ZAHLTEIL_H;
  doc.save().lineWidth(0.5).dash(2, { space: 2 }).strokeColor("#000");
  doc.moveTo(0, y0).lineTo(A4.b, y0).stroke();
  doc.moveTo(62 * MM, y0).lineTo(62 * MM, A4.h).stroke();
  doc.undash().restore();
  const konto = ibanAnzeigen(z.qrIban);
  const ref = qrReferenzAnzeigen(z.referenz);
  const betrag = betragText(z.betragRappen).replace(/\B(?=(\d{3})+(?!\d)\.)/g, " ");

  // Empfangsschein
  let x = 5 * MM;
  let y = y0 + 5 * MM;
  const w = 52 * MM;
  doc.font("Helvetica-Bold").fontSize(11).text("Empfangsschein", x, y, { width: w });
  y += 7 * MM;
  const blockE = (titel: string, zeilen: string[]) => {
    doc.font("Helvetica-Bold").fontSize(6).text(titel, x, y, { width: w });
    doc.font("Helvetica").fontSize(8).text(zeilen.join("\n"), x, doc.y, { width: w, lineGap: 0.5 });
    y = doc.y + 2.5 * MM;
  };
  blockE("Konto / Zahlbar an", [konto, ...adresseZeilen(z.empfaenger)]);
  blockE("Referenz", [ref]);
  blockE("Zahlbar durch", adresseZeilen(z.zahler));
  y = y0 + 68 * MM;
  doc.font("Helvetica-Bold").fontSize(6).text("Währung", x, y).text("Betrag", x + 12 * MM, y);
  doc.font("Helvetica").fontSize(8).text("CHF", x, y + 3 * MM).text(betrag, x + 12 * MM, y + 3 * MM);
  doc.font("Helvetica-Bold").fontSize(6).text("Annahmestelle", x, y0 + 82 * MM, { width: w, align: "right" });

  // Zahlteil
  x = 67 * MM;
  y = y0 + 5 * MM;
  doc.font("Helvetica-Bold").fontSize(11).text("Zahlteil", x, y);
  qrZeichnen(doc, z.inhalt, x, y0 + 17 * MM);
  y = y0 + 68 * MM;
  doc.font("Helvetica-Bold").fontSize(8).text("Währung", x, y).text("Betrag", x + 14 * MM, y);
  doc.font("Helvetica").fontSize(10).text("CHF", x, y + 3.5 * MM).text(betrag, x + 14 * MM, y + 3.5 * MM);
  x = 118 * MM;
  y = y0 + 5 * MM;
  const w2 = 87 * MM;
  const blockZ = (titel: string, zeilen: string[]) => {
    doc.font("Helvetica-Bold").fontSize(8).text(titel, x, y, { width: w2 });
    doc.font("Helvetica").fontSize(10).text(zeilen.join("\n"), x, doc.y, { width: w2, lineGap: 0.5 });
    y = doc.y + 3 * MM;
  };
  blockZ("Konto / Zahlbar an", [konto, ...adresseZeilen(z.empfaenger)]);
  blockZ("Referenz", [ref]);
  if (z.mitteilung) blockZ("Zusätzliche Informationen", [z.mitteilung]);
  blockZ("Zahlbar durch", adresseZeilen(z.zahler));
}

/** Spalten der Positionstabelle (x-Position und Breite in pt). */
const SP = {
  pos: { x: RAND.l, b: 12 * MM },
  text: { x: RAND.l + 12 * MM, b: 64 * MM },
  menge: { x: RAND.l + 76 * MM, b: 18 * MM },
  einheit: { x: RAND.l + 96 * MM, b: 16 * MM },
  preis: { x: RAND.l + 112 * MM, b: 22 * MM },
  rabatt: { x: RAND.l + 134 * MM, b: 12 * MM },
  betrag: { x: RAND.l + 146 * MM, b: 23 * MM },
};

const LOGO_BREITE = 29.6 * MM;

/**
 * Fusszeile und Designelement wie SIO-Briefbogen: Firmenadresse links (Name in SIO-Rot), Kontakt in der zweiten Spalte,
 * unten rechts der diagonale Doppelstrich (2 pt, aufwärts) in SIO-Rot. Masse aus dem Briefbogen-PDF des CD-Manuals.
 */
function briefFuss(doc: PDFKit.PDFDocument, absender: QrAdresse | null, kontakt: FirmenKontakt | null) {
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

export async function belegPdf(d: BelegDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: `${d.artName} ${d.nummer}`, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = () => A4.h - RAND.u;

  // Briefkopf wie SIO-Briefbogen: Logo oben links (Breite 29,6 mm, oberer Rand 25 mm), Absenderzeile über dem Adressfenster
  doc.image(SIO_LOGO_PNG, RAND.l, 25 * MM, { width: LOGO_BREITE, height: LOGO_BREITE / SIO_LOGO_VERHAELTNIS });
  if (d.absender) {
    doc.font("Helvetica").fontSize(7).fillColor(SIO_SCHWARZ).text(adresseZeilen(d.absender).join(", "), 118 * MM, 45 * MM, { width: 77 * MM });
  }
  doc.font("Helvetica").fontSize(10).text(d.empfaenger.zeilen.join("\n"), 118 * MM, 50 * MM, { width: 77 * MM, lineGap: 1 });

  let y = 92 * MM;
  doc.font("Helvetica-Bold").fontSize(14).text(`${d.artName} ${d.nummer}`, RAND.l, y);
  y = doc.y + 1 * MM;
  doc.font("Helvetica").fontSize(9);
  const meta = [`Datum ${datumCh(d.datum)}`, d.projektNummer ? `Projekt ${d.projektNummer}` : null].filter(Boolean).join("   ·   ");
  doc.text(meta, RAND.l, y);
  doc.font("Helvetica-Bold").fontSize(10).text(d.titel, RAND.l, doc.y + 1.5 * MM);
  y = doc.y + 4 * MM;
  if (d.einleitung) {
    doc.font("Helvetica").fontSize(10).text(d.einleitung, RAND.l, y, { width: BREITE });
    y = doc.y + 4 * MM;
  }

  const kopfzeile = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text("Pos.", SP.pos.x, yy, { width: SP.pos.b });
    doc.text("Text", SP.text.x, yy, { width: SP.text.b });
    doc.text("Menge", SP.menge.x, yy, { width: SP.menge.b, align: "right" });
    doc.text("Einheit", SP.einheit.x + 2 * MM, yy, { width: SP.einheit.b });
    doc.text("Preis", SP.preis.x, yy, { width: SP.preis.b, align: "right" });
    doc.text("Rabatt", SP.rabatt.x, yy, { width: SP.rabatt.b, align: "right" });
    doc.text("Betrag CHF", SP.betrag.x, yy, { width: SP.betrag.b, align: "right" });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).stroke();
    return linie + 1.5 * MM;
  };
  const neueSeite = () => {
    doc.addPage();
    return kopfzeile(RAND.o);
  };
  y = kopfzeile(y);
  for (const p of d.positionen) {
    doc.font("Helvetica").fontSize(9);
    const h = Math.max(doc.heightOfString(p.text, { width: SP.text.b }), 10);
    if (y + h > unten()) {
      y = neueSeite();
      doc.font("Helvetica").fontSize(9);
    }
    doc.text(String(p.pos), SP.pos.x, y, { width: SP.pos.b });
    doc.text(p.text, SP.text.x, y, { width: SP.text.b });
    doc.text(mengeText(p.mengeTausendstel), SP.menge.x, y, { width: SP.menge.b, align: "right" });
    doc.text(p.einheit, SP.einheit.x + 2 * MM, y, { width: SP.einheit.b });
    doc.text(chf(p.einzelpreisRappen), SP.preis.x, y, { width: SP.preis.b, align: "right" });
    doc.text(p.rabattBp ? basispunkteAnzeigen(p.rabattBp) : "", SP.rabatt.x, y, { width: SP.rabatt.b, align: "right" });
    doc.text(chf(p.betragRappen), SP.betrag.x, y, { width: SP.betrag.b, align: "right" });
    y += h + 1.5 * MM;
  }

  // Totale
  const t = d.total;
  const zeilen: [string, string, boolean][] = [["Zwischensumme", chf(t.zwischensumme), false]];
  if (t.rabatt !== 0) zeilen.push([`Rabatt ${basispunkteAnzeigen(d.rabattBp)}`, `-${chf(t.rabatt)}`, false]);
  if (t.anzahlungen !== 0) zeilen.push(["abzüglich Anzahlungen", chf(t.anzahlungen), false]);
  zeilen.push(["Netto", chf(t.netto), false], [`MWST ${basispunkteAnzeigen(d.mwstSatzBp)}`, chf(t.mwst), false]);
  if (t.rundung !== 0) zeilen.push(["Rundung", chf(t.rundung), false]);
  zeilen.push(["Total CHF", chf(t.totalGerundet), true]);
  const totalHoehe = zeilen.length * 4.5 * MM + 4 * MM;
  if (y + totalHoehe > unten()) y = neueSeite();
  doc.moveTo(SP.preis.x, y).lineTo(A4.b - RAND.r, y).lineWidth(0.5).stroke();
  y += 1.5 * MM;
  for (const [text, betrag, fett] of zeilen) {
    doc.font(fett ? "Helvetica-Bold" : "Helvetica").fontSize(fett ? 10 : 9);
    doc.text(text, SP.preis.x - 25 * MM, y, { width: 50 * MM });
    doc.text(betrag, SP.betrag.x, y, { width: SP.betrag.b, align: "right" });
    y += 4.5 * MM;
  }
  y += 2 * MM;
  const abschluss = [d.zahlbar ? `Zahlbar innert ${d.zahlbar.tage} Tagen, bis ${datumCh(d.zahlbar.bis)}.` : null, d.schluss].filter(Boolean).join("\n");
  if (abschluss) {
    doc.font("Helvetica").fontSize(10);
    if (y + doc.heightOfString(abschluss, { width: BREITE }) > unten()) {
      doc.addPage();
      y = RAND.o;
    }
    doc.text(abschluss, RAND.l, y, { width: BREITE });
    y = doc.y;
  }

  // QR-Zahlteil unten auf der letzten Seite, sonst auf einer eigenen Seite
  if (d.zahlteil) {
    if (y > A4.h - ZAHLTEIL_H - 5 * MM) doc.addPage();
    zahlteilZeichnen(doc, d.zahlteil);
  }

  // Seitenzahlen und Entwurfsvermerk
  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    if (d.entwurf) {
      doc.save().fillColor("#c00").font("Helvetica-Bold").fontSize(9).text("ENTWURF – nicht gültig", RAND.l, 8 * MM, { lineBreak: false }).restore();
    }
    const mitZahlteil = !!d.zahlteil && i === bereich.count - 1;
    if (!mitZahlteil) briefFuss(doc, d.absender, d.kontakt);
    if (bereich.count > 1) {
      doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`${d.artName} ${d.nummer} · Seite ${i + 1} von ${bereich.count}`, RAND.l, 8 * MM, { width: BREITE, align: "right", lineBreak: false });
    }
  }
  doc.end();
  return fertig;
}
