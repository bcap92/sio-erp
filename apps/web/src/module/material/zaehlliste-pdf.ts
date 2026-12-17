import PDFDocument from "pdfkit";
import { A4, BREITE, briefFuss, briefLogo, MM, RAND, SIO_SCHWARZ, type BriefAdresse, type FirmenKontakt } from "../../lib/briefbogen";
import { mengeText } from "../belege/berechnung";
import type { ZaehlZeile } from "./inventur";

/** Inventur-Zählliste als PDF zum Zählen auf Papier (Spalte «Gezählt» leer). Buchbestand nur auf Wunsch. */
export interface ZaehlDruck {
  titel: string;
  datum: string;
  mitBestand: boolean;
  absender: BriefAdresse | null;
  kontakt: FirmenKontakt | null;
  zeilen: ZaehlZeile[];
}

const datumCh = (iso: string) => {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
};

const SP = {
  platz: { x: RAND.l, b: 20 * MM },
  artikel: { x: RAND.l + 21 * MM, b: 28 * MM },
  bez: { x: RAND.l + 50 * MM, b: 62 * MM },
  einheit: { x: RAND.l + 113 * MM, b: 12 * MM },
  buch: { x: RAND.l + 125 * MM, b: 18 * MM },
  gezaehlt: { x: RAND.l + 146 * MM, b: 23 * MM },
};

export async function zaehllistePdf(d: ZaehlDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: d.titel, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = A4.h - RAND.u;

  briefLogo(doc);
  let y = 50 * MM;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(SIO_SCHWARZ).text(d.titel, RAND.l, y);
  doc.font("Helvetica").fontSize(9).text(`Erstellt ${datumCh(d.datum)}   ·   ${d.zeilen.length} Zeilen   ·   Profile in ganzen Stangen zählen`, RAND.l, doc.y + 1 * MM);
  y = doc.y + 3 * MM;
  doc.fontSize(9).text("Gezählt von: ______________________________     Datum: ______________     Visum: __________", RAND.l, y, { width: BREITE });
  y = doc.y + 5 * MM;

  const kopf = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(SIO_SCHWARZ);
    doc.text("Platz", SP.platz.x, yy, { width: SP.platz.b });
    doc.text("Artikel", SP.artikel.x, yy, { width: SP.artikel.b });
    doc.text("Bezeichnung", SP.bez.x, yy, { width: SP.bez.b });
    doc.text("Einheit", SP.einheit.x, yy, { width: SP.einheit.b });
    if (d.mitBestand) doc.text("Buchbestand", SP.buch.x, yy, { width: SP.buch.b, align: "right" });
    doc.text("Gezählt", SP.gezaehlt.x, yy, { width: SP.gezaehlt.b, align: "right" });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
    return linie + 1.5 * MM;
  };
  y = kopf(y);
  let letzterPlatz = "";
  for (const z of d.zeilen) {
    doc.font("Helvetica").fontSize(9);
    const h = Math.max(doc.heightOfString(z.bezeichnung, { width: SP.bez.b }), doc.heightOfString(z.nummer, { width: SP.artikel.b })) + 3.5 * MM;
    if (y + h > unten) {
      doc.addPage();
      y = kopf(RAND.o);
      letzterPlatz = "";
      doc.font("Helvetica").fontSize(9);
    }
    if (z.platz !== letzterPlatz && letzterPlatz) doc.moveTo(RAND.l, y - 1 * MM).lineTo(A4.b - RAND.r, y - 1 * MM).lineWidth(0.3).strokeColor("#999").stroke();
    doc.fillColor(SIO_SCHWARZ);
    doc.font(z.platz !== letzterPlatz ? "Helvetica-Bold" : "Helvetica").text(z.platz !== letzterPlatz ? z.platz : "", SP.platz.x, y, { width: SP.platz.b });
    doc.font("Helvetica");
    doc.text(z.nummer, SP.artikel.x, y, { width: SP.artikel.b });
    doc.text(z.bezeichnung, SP.bez.x, y, { width: SP.bez.b });
    doc.text(z.einheit.text, SP.einheit.x, y, { width: SP.einheit.b });
    if (d.mitBestand) doc.text(mengeText(z.buchTausendstel), SP.buch.x, y, { width: SP.buch.b, align: "right" });
    const linie = y + h - 2.5 * MM;
    doc.moveTo(SP.gezaehlt.x + 3 * MM, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.4).strokeColor(SIO_SCHWARZ).stroke();
    letzterPlatz = z.platz;
    y += h;
  }
  if (d.zeilen.length === 0) doc.font("Helvetica").fontSize(10).text("Keine Artikel an diesem Lagerplatz.", RAND.l, y);

  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    briefFuss(doc, d.absender, d.kontakt);
    doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`${d.titel} · Seite ${i + 1} von ${bereich.count}`, RAND.l, 8 * MM, { width: BREITE, align: "right", lineBreak: false });
  }
  doc.end();
  return fertig;
}
