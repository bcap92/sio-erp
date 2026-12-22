import { PROFIL_ART_TEXT } from "@sio/cover";
import PDFDocument from "pdfkit";
import { MM } from "../../lib/briefbogen";
import type { AnlageFertigung } from "./fertigung";
import { bearbeitungenText, endeText, mmText } from "./fertigung-text";

/** Profilliste und Sägeliste als PDF für die Werkstatt (A4 quer, ohne Briefkopf). */
export async function fertigungPdf(f: AnlageFertigung, gedruckt: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 12 * MM, bottom: 12 * MM, left: 12 * MM, right: 12 * MM }, bufferPages: true, info: { Title: `Profilliste ${f.anlage}` } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const breite = doc.page.width - 24 * MM;
  const unten = doc.page.height - 14 * MM;
  const x0 = 12 * MM;

  const tabelle = (titel: string, spalten: { t: string; b: number; r?: boolean }[], zeilen: string[][]) => {
    const kopf = () => {
      doc.font("Helvetica-Bold").fontSize(8);
      let x = x0;
      const y = doc.y;
      for (const s of spalten) {
        doc.text(s.t, x, y, { width: s.b * MM - 6, align: s.r ? "right" : "left", lineBreak: false });
        x += s.b * MM;
      }
      doc.y = y + 10;
      doc.moveDown(0.3);
      doc.moveTo(x0, doc.y).lineTo(x0 + breite, doc.y).lineWidth(0.5).stroke();
      doc.moveDown(0.3);
    };
    if (doc.y + 30 > unten) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(11).text(titel, x0, doc.y + 4);
    doc.moveDown(0.3);
    kopf();
    doc.font("Helvetica").fontSize(8);
    for (const z of zeilen) {
      const h = Math.max(...z.map((t, i) => doc.heightOfString(t, { width: spalten[i]!.b * MM - 6 }))) + 2;
      if (doc.y + h > unten) {
        doc.addPage();
        kopf();
        doc.font("Helvetica").fontSize(8);
      }
      const y = doc.y;
      let x = x0;
      z.forEach((t, i) => {
        doc.text(t, x, y, { width: spalten[i]!.b * MM - 6, align: spalten[i]!.r ? "right" : "left" });
        x += spalten[i]!.b * MM;
      });
      doc.y = y + h;
    }
  };

  doc.font("Helvetica-Bold").fontSize(14).text(`Profilliste und Sägeliste · ${f.anlage}`, x0, 12 * MM);
  doc.font("Helvetica").fontSize(9).text(`${f.projekt} · Anzahl ${f.anzahl} · gedruckt ${gedruckt}`);
  if (f.offen.length) doc.moveDown(0.3).fillColor("#a15c00").fontSize(8).text(`Offen: ${f.offen.join(" ")}`, { width: breite }).fillColor("black");
  doc.moveDown(0.5);
  tabelle(
    "Profilliste",
    [{ t: "Stück", b: 24 }, { t: "Profil", b: 28 }, { t: "Menge", b: 12, r: true }, { t: "Aussen mm", b: 20, r: true }, { t: "Innen mm", b: 20, r: true }, { t: "Schnitt links", b: 28 }, { t: "Schnitt rechts", b: 28 }, { t: "Bearbeitungen ab links (mm)", b: 113 }],
    f.stuecke.map((s) => [s.name, PROFIL_ART_TEXT[s.art], String(s.menge), mmText(s.aussen), mmText(s.innen), endeText(s.links), endeText(s.rechts), bearbeitungenText(s)]),
  );
  for (const l of f.listen) {
    const a = f.profile[l.art];
    tabelle(
      `Sägeliste ${PROFIL_ART_TEXT[l.art]}${a ? ` · ${a.nummer} ${a.bezeichnung}` : ""} · Stange ${l.stange} mm`,
      [{ t: "Stange", b: 14 }, { t: "Stücke (mm)", b: 211, r: false }, { t: "belegt", b: 24, r: true }, { t: "Rest", b: 24, r: true }],
      (l.stangen ?? []).map((s, i) => [String(i + 1), s.teile.map((t) => `${t.id} ${t.laenge}`).join(" · "), String(s.belegt), String(s.rest)]),
    );
  }
  const r = doc.bufferedPageRange();
  for (let i = 0; i < r.count; i++) {
    doc.switchToPage(r.start + i);
    doc.font("Helvetica").fontSize(7).text(`Seite ${i + 1} von ${r.count}`, x0, doc.page.height - 10 * MM, { width: breite, align: "right", lineBreak: false });
  }
  doc.end();
  return fertig;
}
