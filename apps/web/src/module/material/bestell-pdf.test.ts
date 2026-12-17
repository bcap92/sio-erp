import { describe, expect, it } from "vitest";
import { bestellPdf } from "./bestell-pdf";

const seiten = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("Bestell-PDF", () => {
  const basis = {
    nummer: 200123,
    datum: "2026-12-17",
    liefertermin: "2027-01-15",
    bemerkung: "Bitte avisieren.",
    entwurf: false,
    absender: { name: "Beispiel Metallbau AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", land: "CH" },
    kontakt: { telefon: "+41 00 000 00 00", email: "info@beispiel.ch", webseite: "beispiel.ch" },
    lieferant: ["Profil Muster AG", "Industriestrasse 5", "4600 Olten"],
  };
  const pos = (i: number) => ({ pos: i * 10, artikelnummer: `PR-${i}`, bezeichnung: "Profil Test", bestellnummer: "P-1", mengeTausendstel: 18000, einheit: "Stg", stangeMm: 6000, preisRappen: 7500 });
  it("eine Seite, Preise teils unbekannt", async () => {
    const pdf = await bestellPdf({ ...basis, positionen: [pos(1), { ...pos(2), preisRappen: null }] });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(seiten(pdf)).toBe(1);
  });
  it("viele Positionen auf Folgeseiten", async () => {
    const pdf = await bestellPdf({ ...basis, positionen: Array.from({ length: 40 }, (_, i) => pos(i + 1)) });
    expect(seiten(pdf)).toBeGreaterThan(1);
  });
});
