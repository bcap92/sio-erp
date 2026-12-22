import { mmText, type GlasPosition } from "@sio/cover";
import PDFDocument from "pdfkit";
import { A4, BREITE, briefAdressfeld, briefFuss, briefLogo, MM, RAND, SIO_ROT, SIO_SCHWARZ, type BriefAdresse, type FirmenKontakt } from "../../lib/briefbogen";

/**
 * Glasbestellung als PDF auf dem SIO-Briefbogen: Positionsliste (gleiche Scheiben zusammengefasst) und je Position
 * mit Bohrungen eine Zeichnung mit Aussenmass und Lage der Bohrungen ab linker Kante und Unterkante (Ansicht innen).
 */
export interface GlasbestellDruck {
  nummer: number;
  datum: string;
  liefertermin: string | null;
  bemerkung: string | null;
  entwurf: boolean;
  absender: BriefAdresse | null;
  kontakt: FirmenKontakt | null;
  lieferant: string[];
  positionen: GlasPosition[];
}

const datumCh = (iso: string) => {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
};

const SP = {
  pos: { x: RAND.l, b: 10 * MM },
  menge: { x: RAND.l + 10 * MM, b: 12 * MM },
  mass: { x: RAND.l + 24 * MM, b: 32 * MM },
  glas: { x: RAND.l + 58 * MM, b: 58 * MM },
  scheiben: { x: RAND.l + 118 * MM, b: 51 * MM },
};

function zeichnung(doc: PDFKit.PDFDocument, p: GlasPosition, x0: number, y0: number, b: number, h: number) {
  doc.font("Helvetica-Bold").fontSize(10).fillColor(SIO_SCHWARZ).text(`Position ${p.pos} – ${p.scheiben.length} Stk. – ${mmText(p.breite)} × ${mmText(p.hoehe)} mm`, x0, y0, { width: b });
  doc.font("Helvetica").fontSize(8).text([p.glastyp, p.waermebehandlung].filter(Boolean).join(" · ") + `   Scheiben: ${p.scheiben.map((s) => s.name).join(", ")}`, x0, doc.y + 0.5 * MM, { width: b });
  const oben = doc.y + 6 * MM;
  const verfuegbarB = b - 30 * MM;
  const verfuegbarH = y0 + h - oben - 12 * MM;
  const f = Math.min(verfuegbarB / p.breite, verfuegbarH / p.hoehe);
  const gb = p.breite * f;
  const gh = p.hoehe * f;
  const gx = x0 + 18 * MM;
  const gy = oben;
  doc.rect(gx, gy, gb, gh).lineWidth(1).strokeColor(SIO_SCHWARZ).stroke();
  // Breite unten, Höhe links
  const my = gy + gh + 5 * MM;
  doc.moveTo(gx, my).lineTo(gx + gb, my).lineWidth(0.4).stroke();
  doc.moveTo(gx, my - 1.5 * MM).lineTo(gx, my + 1.5 * MM).moveTo(gx + gb, my - 1.5 * MM).lineTo(gx + gb, my + 1.5 * MM).stroke();
  doc.fontSize(8).text(mmText(p.breite), gx, my + 1 * MM, { width: gb, align: "center" });
  const mx = gx - 5 * MM;
  doc.moveTo(mx, gy).lineTo(mx, gy + gh).moveTo(mx - 1.5 * MM, gy).lineTo(mx + 1.5 * MM, gy).moveTo(mx - 1.5 * MM, gy + gh).lineTo(mx + 1.5 * MM, gy + gh).stroke();
  doc.save().rotate(-90, { origin: [mx - 1.5 * MM, gy + gh / 2] }).text(mmText(p.hoehe), mx - 1.5 * MM - 15 * MM, gy + gh / 2 - 3 * MM, { width: 30 * MM, align: "center" }).restore();
  // Bohrungen: Kreuz mit Kreis, Lage ab der Kante, zu der der Flügel schiebt, und ab unten
  p.bohrungen.forEach((bo, i) => {
    if (bo.x === null || bo.z === null) return;
    const bx = bo.kante === "rechts" ? gx + gb - bo.x * f : gx + bo.x * f;
    const by = gy + gh - bo.z * f;
    doc.circle(bx, by, 1.8 * MM).lineWidth(0.8).strokeColor(SIO_ROT).stroke();
    doc.moveTo(bx - 3 * MM, by).lineTo(bx + 3 * MM, by).moveTo(bx, by - 3 * MM).lineTo(bx, by + 3 * MM).lineWidth(0.3).stroke();
    doc.fillColor(SIO_ROT).fontSize(7).text(String(i + 1), bx + 2.5 * MM, by - 4.5 * MM, { lineBreak: false }).fillColor(SIO_SCHWARZ);
  });
  // Legende rechts unten unter der Zeichnung
  let ly = my + 6 * MM;
  doc.fontSize(8).fillColor(SIO_SCHWARZ);
  p.bohrungen.forEach((bo, i) => {
    doc.text(`${i + 1}  ${bo.name}: ${bo.x === null ? "?" : mmText(bo.x)} mm ab ${bo.kante === "rechts" ? "rechter" : "linker"} Kante, ${bo.z === null ? "?" : mmText(bo.z)} mm ab Unterkante`, x0, ly, { width: b });
    ly = doc.y;
  });
  doc.fontSize(7).fillColor("#666").text("Ansicht von innen. Masse in mm, Glasaussenmass.", x0, ly + 1 * MM, { width: b }).fillColor(SIO_SCHWARZ);
}

export async function glasbestellungPdf(d: GlasbestellDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: `Glasbestellung ${d.nummer}`, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = A4.h - RAND.u;

  briefLogo(doc);
  briefAdressfeld(doc, d.absender, d.lieferant);
  let y = 92 * MM;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(SIO_SCHWARZ).text(`Glasbestellung ${d.nummer}`, RAND.l, y);
  doc.font("Helvetica").fontSize(9);
  const meta = [`Datum ${datumCh(d.datum)}`, d.liefertermin ? `Gewünschter Liefertermin ${datumCh(d.liefertermin)}` : null].filter(Boolean).join("   ·   ");
  doc.text(meta, RAND.l, doc.y + 1 * MM);
  y = doc.y + 4 * MM;
  const mitZeichnung = d.positionen.filter((p) => p.bohrungen.length > 0);
  doc.fontSize(10).text(
    `Wir bestellen folgende Scheiben (Masse in mm, Breite × Höhe).${mitZeichnung.length ? " Bohrungen gemäss beiliegenden Zeichnungen." : ""} Bitte geben Sie bei Lieferung und Rechnung unsere Bestellnummer an und kennzeichnen Sie die Scheiben mit den Scheibennamen.`,
    RAND.l,
    y,
    { width: BREITE },
  );
  y = doc.y + 5 * MM;

  const kopf = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text("Pos.", SP.pos.x, yy, { width: SP.pos.b });
    doc.text("Stk.", SP.menge.x, yy, { width: SP.menge.b, align: "right" });
    doc.text("Mass B × H", SP.mass.x + 2 * MM, yy, { width: SP.mass.b });
    doc.text("Glas", SP.glas.x, yy, { width: SP.glas.b });
    doc.text("Scheiben", SP.scheiben.x, yy, { width: SP.scheiben.b });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
    return linie + 1.5 * MM;
  };
  y = kopf(y);
  let total = 0;
  for (const p of d.positionen) {
    total += p.scheiben.length;
    const glas = [p.glastyp, p.waermebehandlung, p.bohrungen.length ? `Bohrungen: siehe Zeichnung Pos. ${p.pos}` : null].filter(Boolean).join("\n");
    const jeAnlage = new Map<string, string[]>();
    for (const s of p.scheiben) jeAnlage.set(s.anlage, [...(jeAnlage.get(s.anlage) ?? []), s.name]);
    const scheiben = [...jeAnlage].map(([a, n]) => `${a}: ${n.join(", ")}`).join("\n");
    doc.font("Helvetica").fontSize(9);
    const hh = Math.max(doc.heightOfString(glas, { width: SP.glas.b }), doc.fontSize(7).heightOfString(scheiben, { width: SP.scheiben.b })) + 2 * MM;
    if (y + hh > unten) {
      doc.addPage();
      y = kopf(RAND.o);
    }
    doc.font("Helvetica").fontSize(9);
    doc.text(String(p.pos), SP.pos.x, y, { width: SP.pos.b });
    doc.text(String(p.scheiben.length), SP.menge.x, y, { width: SP.menge.b, align: "right" });
    doc.text(`${mmText(p.breite)} × ${mmText(p.hoehe)}`, SP.mass.x + 2 * MM, y, { width: SP.mass.b });
    doc.text(glas, SP.glas.x, y, { width: SP.glas.b });
    doc.fontSize(7).text(scheiben, SP.scheiben.x, y, { width: SP.scheiben.b });
    y += hh;
  }
  if (y + 8 * MM > unten) {
    doc.addPage();
    y = RAND.o;
  }
  doc.moveTo(RAND.l, y).lineTo(A4.b - RAND.r, y).lineWidth(0.5).stroke();
  doc.font("Helvetica-Bold").fontSize(9).text(`Total ${total} Scheiben`, RAND.l, y + 1.5 * MM);
  y = doc.y + 4 * MM;
  if (d.bemerkung) {
    doc.font("Helvetica").fontSize(10);
    if (y + doc.heightOfString(d.bemerkung, { width: BREITE }) > unten) {
      doc.addPage();
      y = RAND.o;
    }
    doc.text(d.bemerkung, RAND.l, y, { width: BREITE });
  }

  // Zeichnungen: zwei je Seite
  const feldH = (unten - RAND.o - 20 * MM) / 2;
  mitZeichnung.forEach((p, i) => {
    if (i % 2 === 0) doc.addPage();
    zeichnung(doc, p, RAND.l, RAND.o + 10 * MM + (i % 2) * (feldH + 8 * MM), BREITE, feldH);
  });

  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    if (d.entwurf) doc.save().fillColor("#c00").font("Helvetica-Bold").fontSize(9).text("ENTWURF – nicht gültig", RAND.l, 8 * MM, { lineBreak: false }).restore();
    briefFuss(doc, d.absender, d.kontakt);
    if (bereich.count > 1) {
      doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`Glasbestellung ${d.nummer} · Seite ${i + 1} von ${bereich.count}`, RAND.l, 8 * MM, { width: BREITE, align: "right", lineBreak: false });
    }
  }
  doc.end();
  return fertig;
}
