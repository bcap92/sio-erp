import { formatChf, rappen } from "@sio/cover";
import PDFDocument from "pdfkit";
import { A4, BREITE, briefAdressfeld, briefFuss, briefLogo, MM, RAND, SIO_SCHWARZ, type BriefAdresse, type FirmenKontakt } from "../../lib/briefbogen";
import { mengeText } from "../belege/berechnung";

/** Bestellung an einen Lieferanten als PDF auf dem SIO-Briefbogen. Beträge in CHF ohne MWST (Einkaufspreise). */
export interface BestellDruck {
  nummer: number;
  datum: string;
  liefertermin: string | null;
  bemerkung: string | null;
  entwurf: boolean;
  absender: BriefAdresse | null;
  kontakt: FirmenKontakt | null;
  lieferant: string[];
  positionen: { pos: number; artikelnummer: string; bezeichnung: string; bestellnummer: string | null; mengeTausendstel: number; einheit: string; stangeMm: number | null; preisRappen: number | null }[];
}

const datumCh = (iso: string) => {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
};

const SP = {
  pos: { x: RAND.l, b: 10 * MM },
  artikel: { x: RAND.l + 10 * MM, b: 76 * MM },
  menge: { x: RAND.l + 88 * MM, b: 18 * MM },
  einheit: { x: RAND.l + 108 * MM, b: 14 * MM },
  preis: { x: RAND.l + 122 * MM, b: 22 * MM },
  betrag: { x: RAND.l + 146 * MM, b: 23 * MM },
};

export async function bestellPdf(d: BestellDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: `Bestellung ${d.nummer}`, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = A4.h - RAND.u;

  briefLogo(doc);
  briefAdressfeld(doc, d.absender, d.lieferant);
  let y = 92 * MM;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(SIO_SCHWARZ).text(`Bestellung ${d.nummer}`, RAND.l, y);
  doc.font("Helvetica").fontSize(9);
  const meta = [`Datum ${datumCh(d.datum)}`, d.liefertermin ? `Gewünschter Liefertermin ${datumCh(d.liefertermin)}` : null].filter(Boolean).join("   ·   ");
  doc.text(meta, RAND.l, doc.y + 1 * MM);
  y = doc.y + 4 * MM;
  doc.fontSize(10).text("Wir bestellen gemäss folgender Aufstellung. Bitte geben Sie bei Lieferung und Rechnung unsere Bestellnummer an.", RAND.l, y, { width: BREITE });
  y = doc.y + 5 * MM;

  const kopf = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text("Pos.", SP.pos.x, yy, { width: SP.pos.b });
    doc.text("Artikel", SP.artikel.x, yy, { width: SP.artikel.b });
    doc.text("Menge", SP.menge.x, yy, { width: SP.menge.b, align: "right" });
    doc.text("Einheit", SP.einheit.x + 2 * MM, yy, { width: SP.einheit.b });
    doc.text("Preis", SP.preis.x, yy, { width: SP.preis.b, align: "right" });
    doc.text("Betrag CHF", SP.betrag.x, yy, { width: SP.betrag.b, align: "right" });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
    return linie + 1.5 * MM;
  };
  y = kopf(y);
  let summe = 0;
  let summeVollstaendig = true;
  for (const p of d.positionen) {
    const text = [
      p.bestellnummer ? `Ihre Nr. ${p.bestellnummer}` : null,
      `${p.bezeichnung} (unsere Nr. ${p.artikelnummer})`,
      p.stangeMm ? `Stangenlänge ${p.stangeMm} mm` : null,
    ].filter(Boolean).join("\n");
    doc.font("Helvetica").fontSize(9);
    const h = doc.heightOfString(text, { width: SP.artikel.b }) + 2 * MM;
    if (y + h > unten) {
      doc.addPage();
      y = kopf(RAND.o);
      doc.font("Helvetica").fontSize(9);
    }
    const betrag = p.preisRappen === null ? null : Math.round((p.preisRappen * p.mengeTausendstel) / 1000);
    if (betrag === null) summeVollstaendig = false;
    else summe += betrag;
    doc.text(String(p.pos), SP.pos.x, y, { width: SP.pos.b });
    doc.text(text, SP.artikel.x, y, { width: SP.artikel.b });
    doc.text(mengeText(p.mengeTausendstel), SP.menge.x, y, { width: SP.menge.b, align: "right" });
    doc.text(p.einheit, SP.einheit.x + 2 * MM, y, { width: SP.einheit.b });
    doc.text(p.preisRappen === null ? "" : formatChf(rappen(p.preisRappen)), SP.preis.x, y, { width: SP.preis.b, align: "right" });
    doc.text(betrag === null ? "" : formatChf(rappen(betrag)), SP.betrag.x, y, { width: SP.betrag.b, align: "right" });
    y += h;
  }
  if (summeVollstaendig && d.positionen.length > 0) {
    if (y + 10 * MM > unten) {
      doc.addPage();
      y = RAND.o;
    }
    doc.moveTo(SP.preis.x, y).lineTo(A4.b - RAND.r, y).lineWidth(0.5).stroke();
    y += 1.5 * MM;
    doc.font("Helvetica-Bold").fontSize(10).text("Total exkl. MWST", SP.preis.x - 25 * MM, y, { width: 50 * MM });
    doc.text(formatChf(rappen(summe)), SP.betrag.x, y, { width: SP.betrag.b, align: "right" });
    y += 7 * MM;
  }
  if (d.bemerkung) {
    doc.font("Helvetica").fontSize(10);
    if (y + doc.heightOfString(d.bemerkung, { width: BREITE }) > unten) {
      doc.addPage();
      y = RAND.o;
    }
    doc.text(d.bemerkung, RAND.l, y + 2 * MM, { width: BREITE });
  }

  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    if (d.entwurf) doc.save().fillColor("#c00").font("Helvetica-Bold").fontSize(9).text("ENTWURF – nicht gültig", RAND.l, 8 * MM, { lineBreak: false }).restore();
    briefFuss(doc, d.absender, d.kontakt);
    if (bereich.count > 1) {
      doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`Bestellung ${d.nummer} · Seite ${i + 1} von ${bereich.count}`, RAND.l, 8 * MM, { width: BREITE, align: "right", lineBreak: false });
    }
  }
  doc.end();
  return fertig;
}
