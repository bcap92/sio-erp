import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { positionText, verschlussbestellungPdf } from "./verschlussbestellung-pdf";

describe("PDF Seil und Drehgriff", () => {
  const teil = (n: number) => ({ anlage: "2026-0001-00 Anlage 1", name: `S1-P${n}` });
  const seil = { pos: 1, gruppe: "seil" as const, verschluss: "Typ c Seil", laenge: 11115, stueck: "oben" as const, bewegung: "links", menge: 2, teile: [teil(1), teil(5)] };
  it("Positionen und Text", async () => {
    expect(positionText(seil as never)).toBe("Seil oben, Länge 1111.5 mm");
    expect(positionText({ ...seil, gruppe: "drehgriff", laenge: null, stueck: null } as never)).toBe("links schiebend");
    const pdf = await verschlussbestellungPdf({
      nummer: 200400, titel: "Bestellung Seil", datum: "2026-12-22", liefertermin: null, bemerkung: "Bitte avisieren.", entwurf: true,
      absender: { name: "Beispiel AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", land: "CH" },
      kontakt: null, lieferant: ["Beschlag Muster AG", "4600 Olten"], positionen: [seil as never],
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    if (process.env.SEIL_PDF) writeFileSync(process.env.SEIL_PDF, pdf);
  });
});
