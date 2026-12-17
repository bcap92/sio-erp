import { describe, expect, it } from "vitest";
import { zeitPdf } from "./zeit-pdf";

describe("Zeitabrechnung PDF", () => {
  it("erzeugt ein PDF mit Monatstagen und Zusammenfassung", async () => {
    const tage = Array.from({ length: 31 }, (_, i) => {
      const tag = `2026-12-${String(i + 1).padStart(2, "0")}`;
      return { tag, soll: 480, ist: 500, saldo: 20, pauseGestempelt: 30, pauseAbzug: 0, feiertag: i === 24 ? "Weihnachten" : null, absenz: null, gutschrift: 0, korrekturen: [], fehler: [], stempel: [{ id: String(i), zeitpunkt: new Date(`${tag}T07:00:00Z`), art: "kommen" as const, quelle: "browser", grund: null, storniert: false }] };
    });
    const pdf = await zeitPdf({ name: "Muster Max", monatName: "Dezember 2026", pensum: "100 %", status: "offen", tage, saldoKumuliert: 620, auszahlungMinuten: 0, absenzTage: { ferien: 30 }, ferienRest: 220, absender: { name: "Beispiel AG", strasse: "Weg", hausnummer: "1", plz: "8000", ort: "Zürich", land: "CH" }, kontakt: null });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
  });
});
