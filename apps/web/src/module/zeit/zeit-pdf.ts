import PDFDocument from "pdfkit";
import { A4, BREITE, briefFuss, briefLogo, MM, RAND, SIO_SCHWARZ, type BriefAdresse, type FirmenKontakt } from "../../lib/briefbogen";
import { ABSENZ_TEXT, STEMPEL_TEXT, stundenMinuten, tageText, uhrzeit, wochentag, type AbsenzArt } from "./berechnung";
import type { TagZeile } from "./zeit";

/** Monats-Zeitabrechnung einer Person als PDF (Soll-Konzept: Monatsabrechnung als PDF). */
export interface ZeitDruck {
  name: string;
  monatName: string;
  pensum: string | null;
  status: string;
  tage: TagZeile[];
  saldoKumuliert: number;
  auszahlungMinuten: number;
  absenzTage: Record<string, number>;
  ferienRest: number | null;
  absender: BriefAdresse | null;
  kontakt: FirmenKontakt | null;
}

const WT = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const SP = {
  tag: { x: RAND.l, b: 18 * MM },
  stempel: { x: RAND.l + 18 * MM, b: 92 * MM },
  soll: { x: RAND.l + 112 * MM, b: 18 * MM },
  ist: { x: RAND.l + 131 * MM, b: 18 * MM },
  saldo: { x: RAND.l + 151 * MM, b: 18 * MM },
};

export async function zeitPdf(d: ZeitDruck): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: RAND.o, bottom: 0, left: RAND.l, right: RAND.r }, bufferPages: true, info: { Title: `Zeitabrechnung ${d.monatName} ${d.name}`, Author: d.absender?.name ?? "SIO" } });
  const teile: Buffer[] = [];
  doc.on("data", (c: Buffer) => teile.push(c));
  const fertig = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(teile))));
  const unten = A4.h - RAND.u;

  briefLogo(doc);
  let y = 50 * MM;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(SIO_SCHWARZ).text(`Zeitabrechnung ${d.monatName}`, RAND.l, y);
  doc.font("Helvetica").fontSize(10).text([d.name, d.pensum ? `Pensum ${d.pensum}` : null, d.status].filter(Boolean).join("   ·   "), RAND.l, doc.y + 1 * MM);
  y = doc.y + 6 * MM;

  const kopf = (yy: number) => {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(SIO_SCHWARZ);
    doc.text("Tag", SP.tag.x, yy, { width: SP.tag.b });
    doc.text("Stempelungen / Absenzen", SP.stempel.x, yy, { width: SP.stempel.b });
    doc.text("Soll", SP.soll.x, yy, { width: SP.soll.b, align: "right" });
    doc.text("Ist", SP.ist.x, yy, { width: SP.ist.b, align: "right" });
    doc.text("Saldo", SP.saldo.x, yy, { width: SP.saldo.b, align: "right" });
    const linie = yy + 4 * MM;
    doc.moveTo(RAND.l, linie).lineTo(A4.b - RAND.r, linie).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
    return linie + 1.5 * MM;
  };
  y = kopf(y);
  const summe = { soll: 0, ist: 0, saldo: 0 };
  for (const t of d.tage) {
    const teileText = [
      t.feiertag ? `Feiertag: ${t.feiertag}` : null,
      t.absenz && t.absenz.status === "bewilligt" ? `${ABSENZ_TEXT[t.absenz.art]}${t.absenz.halbtag ? " (halber Tag)" : ""}` : null,
      t.stempel.filter((s) => !s.storniert).map((s) => `${uhrzeit(s.zeitpunkt)} ${STEMPEL_TEXT[s.art]}${s.quelle === "nachtrag" ? "*" : ""}`).join(", ") || null,
      t.pauseAbzug ? `Mindestpause ${t.pauseAbzug} Min. abgezogen` : null,
      ...t.korrekturen.filter((k) => k.status === "bewilligt").map((k) => `${k.art === "auszahlung" ? "Auszahlung" : "Korrektur"} ${stundenMinuten(k.minuten)}: ${k.grund}`),
      ...t.fehler.map((f) => `Zu prüfen: ${f}`),
    ].filter(Boolean);
    const text = teileText.join("\n");
    doc.font("Helvetica").fontSize(8);
    const h = Math.max(doc.heightOfString(text || " ", { width: SP.stempel.b }), 3 * MM) + 1.5 * MM;
    if (y + h > unten) {
      doc.addPage();
      y = kopf(RAND.o);
      doc.font("Helvetica").fontSize(8);
    }
    const we = wochentag(t.tag) > 5;
    doc.fillColor(we ? "#8a8a8a" : SIO_SCHWARZ);
    doc.text(`${WT[wochentag(t.tag)]} ${t.tag.slice(8, 10)}.${t.tag.slice(5, 7)}.`, SP.tag.x, y, { width: SP.tag.b });
    doc.text(text, SP.stempel.x, y, { width: SP.stempel.b });
    if (t.soll) doc.text(stundenMinuten(t.soll), SP.soll.x, y, { width: SP.soll.b, align: "right" });
    if (t.ist) doc.text(stundenMinuten(t.ist), SP.ist.x, y, { width: SP.ist.b, align: "right" });
    if (t.soll || t.ist || t.saldo) doc.text(stundenMinuten(t.saldo), SP.saldo.x, y, { width: SP.saldo.b, align: "right" });
    summe.soll += t.soll;
    summe.ist += t.ist;
    summe.saldo += t.saldo;
    y += h;
  }
  doc.fillColor(SIO_SCHWARZ);
  if (y + 45 * MM > unten) {
    doc.addPage();
    y = RAND.o;
  }
  doc.moveTo(RAND.l, y).lineTo(A4.b - RAND.r, y).lineWidth(0.5).strokeColor(SIO_SCHWARZ).stroke();
  y += 2 * MM;
  doc.font("Helvetica-Bold").fontSize(9);
  doc.text("Monat", SP.tag.x, y);
  doc.text(stundenMinuten(summe.soll), SP.soll.x, y, { width: SP.soll.b, align: "right" });
  doc.text(stundenMinuten(summe.ist), SP.ist.x, y, { width: SP.ist.b, align: "right" });
  doc.text(stundenMinuten(summe.saldo), SP.saldo.x, y, { width: SP.saldo.b, align: "right" });
  y += 8 * MM;
  const absenzen = Object.entries(d.absenzTage).map(([a, z]) => `${ABSENZ_TEXT[a as AbsenzArt] ?? a} ${tageText(z)}`).join(", ");
  const zeilen: [string, string][] = [
    ["Gleitzeitsaldo kumuliert (Monatsende)", stundenMinuten(d.saldoKumuliert)],
    ["Ausbezahlte Überstunden im Monat", d.auszahlungMinuten ? stundenMinuten(d.auszahlungMinuten) : "–"],
    ["Absenzen im Monat (Tage)", absenzen || "–"],
    ["Ferien Rest (Jahr)", d.ferienRest === null ? "kein Anspruch erfasst" : `${tageText(d.ferienRest)} Tage`],
  ];
  doc.font("Helvetica").fontSize(9);
  for (const [k, v] of zeilen) {
    doc.text(k, RAND.l, y, { width: 90 * MM });
    doc.text(v, RAND.l + 90 * MM, y, { width: BREITE - 90 * MM });
    y += 5 * MM;
  }
  doc.fontSize(7).fillColor("#6b6b6b").text("* Nachtrag durch die Personalabteilung. Fehlt die gesetzliche Mindestpause (ArG Art. 15), wird der Rest abgezogen.", RAND.l, y + 2 * MM, { width: BREITE });

  const bereich = doc.bufferedPageRange();
  for (let i = 0; i < bereich.count; i++) {
    doc.switchToPage(bereich.start + i);
    if (bereich.count > 1) doc.font("Helvetica").fontSize(8).fillColor(SIO_SCHWARZ).text(`Seite ${i + 1}/${bereich.count}`, A4.b - RAND.r - 30 * MM, 8 * MM, { width: 30 * MM, align: "right", lineBreak: false });
    briefFuss(doc, d.absender, d.kontakt);
  }
  doc.end();
  return fertig;
}
