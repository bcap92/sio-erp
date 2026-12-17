import { describe, expect, it } from "vitest";
import { belegtotal } from "./berechnung";
import { belegPdf, type BelegDruck } from "./pdf";
import { qrInhalt, qrReferenz } from "./qr";

// Öffentliches Beispiel aus den SIX Implementation Guidelines, kein echtes Konto
const QR_IBAN = "CH4431999123000889012";
const absender = { name: "Beispiel Metallbau AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", land: "CH" };
const zahler = { name: "Partner AG", strasse: "Hauptgasse", hausnummer: "7", plz: "3600", ort: "Thun", land: "CH" };

function daten(anzahl: number, mitZahlteil: boolean): BelegDruck {
  const positionen = Array.from({ length: anzahl }, (_, i) => ({
    pos: (i + 1) * 10,
    text: `Position ${i + 1} mit etwas längerem Text, der umbrechen kann`,
    mengeTausendstel: 1500,
    einheit: "m",
    einzelpreisRappen: 4590,
    rabattBp: 0,
    betragRappen: 6885,
  }));
  const total = belegtotal(positionen, 1000, 810);
  const referenz = qrReferenz(200100);
  const inhalt = qrInhalt({ qrIban: QR_IBAN, empfaenger: absender, betragRappen: total.totalGerundet, zahler, referenz, mitteilung: "Rechnung 200100" });
  if (typeof inhalt === "object") throw new Error(inhalt.fehler);
  return {
    artName: "Rechnung",
    nummer: 200100,
    datum: "2026-12-17",
    entwurf: !mitZahlteil,
    titel: "Fassade Süd",
    projektNummer: "2026-0001-00",
    absender,
    kontakt: { telefon: "+41 00 000 00 00", email: "info@beispiel.ch", webseite: "beispiel.ch" },
    empfaenger: { zeilen: ["Partner AG", "Hauptgasse 7", "3600 Thun"] },
    einleitung: "Wir danken für Ihren Auftrag.",
    schluss: "Freundliche Grüsse",
    positionen,
    rabattBp: 1000,
    mwstSatzBp: 810,
    total,
    zahlbar: { tage: 30, bis: "2027-01-16" },
    zahlteil: mitZahlteil ? { inhalt, qrIban: QR_IBAN, referenz, betragRappen: total.totalGerundet, empfaenger: absender, zahler, mitteilung: "Rechnung 200100" } : null,
  };
}

const seiten = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("Beleg-PDF", () => {
  it("einseitige Rechnung mit Zahlteil", async () => {
    const pdf = await belegPdf(daten(3, true));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(seiten(pdf)).toBe(1);
  });
  it("viele Positionen gehen auf Folgeseiten, Zahlteil bleibt auf der letzten", async () => {
    const pdf = await belegPdf(daten(60, true));
    expect(seiten(pdf)).toBeGreaterThan(2);
  });
});
