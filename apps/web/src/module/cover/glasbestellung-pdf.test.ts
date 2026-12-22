import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mmText } from "@sio/cover";
import { glasbestellungPdf } from "./glasbestellung-pdf";

const seiten = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("Glasbestellung-PDF", () => {
  const scheibe = (n: number) => ({ anlage: "2026-0001-00 Anlage 1", name: `S1-P${n}`, fluegel: n === 1, verschluss: n === 1 ? "ARCOS" : null });
  const basis = {
    nummer: 200321,
    datum: "2026-12-18",
    liefertermin: "2027-01-15",
    bemerkung: "Bitte avisieren.",
    entwurf: true,
    absender: { name: "Beispiel Metallbau AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", land: "CH" },
    kontakt: { telefon: "+41 00 000 00 00", email: "info@beispiel.ch", webseite: "beispiel.ch" },
    lieferant: ["Glas Muster AG", "Industriestrasse 5", "4600 Olten"],
    positionen: [
      { pos: 1, breite: 7070, hoehe: 22030, glastyp: "GL-10 ESG 10 mm", glasstaerke: 100, waermebehandlung: "Heat Soak", bohrungen: [], scheiben: [2, 3, 4, 5, 6, 7, 8, 9].map(scheibe) },
      { pos: 2, breite: 7070, hoehe: 22030, glastyp: "GL-10 ESG 10 mm", glasstaerke: 100, waermebehandlung: "Heat Soak", bohrungen: [{ nummer: "129", name: "Bohrbild ARCOS", x: 600, z: 10000, kante: "links" as const }], scheiben: [scheibe(1)] },
    ],
  };

  it("Liste und Zeichnung je Position mit Bohrungen", async () => {
    const pdf = await glasbestellungPdf(basis);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(seiten(pdf)).toBe(2);
    if (process.env.GLAS_PDF) writeFileSync(process.env.GLAS_PDF, pdf);
  });

  it("ohne Bohrungen keine Zeichnungsseite", async () => {
    expect(seiten(await glasbestellungPdf({ ...basis, positionen: [basis.positionen[0]!] }))).toBe(1);
  });

  it("mm-Text", () => {
    expect([mmText(7070), mmText(6355)]).toEqual(["707", "635.5"]);
  });
});
