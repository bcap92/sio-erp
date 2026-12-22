import { mmText, type VerschlussPosition } from "@sio/cover";
import PDFDocument from "pdfkit";
import { A4, BREITE, briefAdressfeld, briefFuss, briefLogo, MM, RAND, SIO_SCHWARZ, type BriefAdresse, type FirmenKontakt } from "../../lib/briefbogen";

/** Bestellung Seil oder Drehgriff als PDF auf dem SIO-Briefbogen (Positionen wie Ci40: Seil je Länge, Drehgriff je Schieberichtung). */
export interface VerschlussDruck {
  nummer: number;
  titel: string;
  datum: string;
  liefertermin: string | null;
  bemerkung: string | null;
  entwurf: boolean;
  absender: BriefAdresse | null;
  kontakt: FirmenKontakt | null;
  lieferant: string[];
  positionen: VerschlussPosition[];
}

const datumCh = (iso: string) => {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
};
const STUECK: Record<string, string> = { einteilig: "einteilig", oben: "oben", unten: "unten" };
const RICHTUNG: Record<string, string> = { links: "links schiebend", rechts: "rechts schiebend", fest: "fest" };

/** Text der Ausführung einer Position (Länge bzw. Schieberichtung) */
export function positionText(p: VerschlussPosition): string {
  if (p.gruppe === "seil") return `Seil ${p.stueck ? STUECK[p.stueck] : ""}, Länge ${p.laenge === null ? "?" : mmText(p.laenge)} mm`;
  return p.bewegung ? (RICHTUNG[p.bewegung] ?? p.bewegung) : "";
}

const SP = {
  pos: { x: RAND.l, b: 10 * MM },
  menge: { x: RAND.l + 10 * MM, b: 12 * MM },
  art: { x: RAND.l + 26 * MM, b: 80 * MM },
  teile: { x: RAND.l + 110 * MM, b: 59 * MM },
};

export async function verschlussbestellungPdf(d: VerschlussDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: `${d.titel} ${d.nummer}`, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = A4.h - RAND.u;

  briefLogo(doc);
  briefAdressfeld(doc, d.absender, d.lieferant);
  let y = 92 * MM;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(SIO_SCHWARZ).text(`${d.titel} ${d.nummer}`, RAND.l, y);
  doc.font("Helvetica").fontSize(9);
  doc.text([`Datum ${datumCh(d.datum)}`, d.liefertermin ? `Gewünschter Liefertermin ${datumCh(d.liefertermin)}` : null].filter(Boolean).join("   ·   "), RAND.l, doc.y + 1 * MM);
  y = doc.y + 4 * MM;
  doc.fontSize(10).text("Wir bestellen gemäss folgender Aufstellung. Bitte geben Sie bei Lieferung und Rechnung unsere Bestellnummer an und kennzeichnen Sie die Teile mit den Flügelnamen.", RAND.l, y, { width: BREITE });
  y = doc.y + 5 * MM;
  const kopf = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text("Pos.", SP.pos.x, yy, { width: SP.pos.b });
    doc.text("Stk.", SP.menge.x, yy, { width: SP.menge.b, align: "right" });
    doc.text("Verschluss / Ausführung", SP.art.x, yy, { width: SP.art.b });
    doc.text("Flügel", SP.teile.x, yy, { width: SP.teile.b });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
    return linie + 1.5 * MM;
  };
  y = kopf(y);
  let total = 0;
  for (const p of d.positionen) {
    total += p.menge;
    const art = `${p.verschluss}\n${positionText(p)}`;
    const jeAnlage = new Map<string, string[]>();
    for (const t of p.teile) jeAnlage.set(t.anlage, [...(jeAnlage.get(t.anlage) ?? []), t.name]);
    const fl = [...jeAnlage].map(([a, n]) => `${a}: ${n.join(", ")}`).join("\n");
    doc.font("Helvetica").fontSize(9);
    const h = Math.max(doc.heightOfString(art, { width: SP.art.b }), doc.fontSize(7).heightOfString(fl, { width: SP.teile.b })) + 2 * MM;
    if (y + h > unten) {
      doc.addPage();
      y = kopf(RAND.o);
    }
    doc.font("Helvetica").fontSize(9);
    doc.text(String(p.pos), SP.pos.x, y, { width: SP.pos.b });
    doc.text(String(p.menge), SP.menge.x, y, { width: SP.menge.b, align: "right" });
    doc.text(art, SP.art.x, y, { width: SP.art.b });
    doc.fontSize(7).text(fl, SP.teile.x, y, { width: SP.teile.b });
    y += h;
  }
  if (y + 8 * MM > unten) {
    doc.addPage();
    y = RAND.o;
  }
  doc.moveTo(RAND.l, y).lineTo(A4.b - RAND.r, y).lineWidth(0.5).stroke();
  doc.font("Helvetica-Bold").fontSize(9).text(`Total ${total} Stück`, RAND.l, y + 1.5 * MM);
  if (d.bemerkung) doc.font("Helvetica").fontSize(10).text(d.bemerkung, RAND.l, doc.y + 4 * MM, { width: BREITE });

  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    if (d.entwurf) doc.save().fillColor("#c00").font("Helvetica-Bold").fontSize(9).text("ENTWURF – nicht gültig", RAND.l, 8 * MM, { lineBreak: false }).restore();
    briefFuss(doc, d.absender, d.kontakt);
    if (bereich.count > 1) doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`${d.titel} ${d.nummer} · Seite ${i + 1} von ${bereich.count}`, RAND.l, 8 * MM, { width: BREITE, align: "right", lineBreak: false });
  }
  doc.end();
  return fertig;
}
