import { describe, expect, it } from "vitest";
import { belegtotal, mengeLesen, mengeText, positionsbetrag, teileGerundet } from "./berechnung";

describe("Belegberechnung", () => {
  it("rundet kaufmännisch, auch negativ", () => {
    expect(teileGerundet(25, 10)).toBe(3);
    expect(teileGerundet(24, 10)).toBe(2);
    expect(teileGerundet(-25, 10)).toBe(-3);
    expect(teileGerundet(7, 5)).toBe(1);
  });

  it("Positionsbetrag: Menge in Tausendsteln, Rabatt in Hundertstelprozent", () => {
    // 2.5 m × CHF 18.50 = 46.25; 10 % Rabatt = 4.625 -> 4.63; Betrag 41.62
    expect(positionsbetrag({ mengeTausendstel: 2500, einzelpreisRappen: 1850, rabattBp: 1000 })).toBe(4162);
    expect(positionsbetrag({ mengeTausendstel: 1000, einzelpreisRappen: 99999, rabattBp: 0 })).toBe(99999);
  });

  it("Total mit Fachpartner-Rabatt, MWST 8.1 % und 5-Rappen-Rundung", () => {
    // Zwischensumme 1000.00 + 41.62 = 1041.62; Rabatt 12.5 % = 130.2025 -> 130.20; Netto 911.42
    // MWST 8.1 % = 73.825 -> 73.83; Total 985.25 -> auf 5 Rp 985.25, Rundung 0
    const t = belegtotal(
      [
        { mengeTausendstel: 1000, einzelpreisRappen: 100000, rabattBp: 0 },
        { mengeTausendstel: 2500, einzelpreisRappen: 1850, rabattBp: 1000 },
      ],
      1250,
      810,
    );
    expect(t).toEqual({ zwischensumme: 104162, rabatt: 13020, anzahlungen: 0, netto: 91142, mwst: 7383, total: 98525, rundung: 0, totalGerundet: 98525 });
  });

  it("Rundungsdifferenz wird ausgewiesen", () => {
    // Netto 10.01, MWST 8.1 % = 0.81081 -> 0.81, Total 10.82 -> 10.80, Rundung -0.02
    const t = belegtotal([{ mengeTausendstel: 1000, einzelpreisRappen: 1001, rabattBp: 0 }], 0, 810);
    expect([t.total, t.totalGerundet, t.rundung]).toEqual([1082, 1080, -2]);
    // 10.83 -> 10.85 (+0.03)
    const u = belegtotal([{ mengeTausendstel: 1000, einzelpreisRappen: 1083, rabattBp: 0 }], 0, 0);
    expect([u.totalGerundet, u.rundung]).toEqual([1085, 2]);
  });

  it("Mengen lesen und anzeigen", () => {
    expect(mengeLesen("2,5")).toBe(2500);
    expect(mengeLesen("1'200")).toBe(1200000);
    expect(mengeLesen("0.125")).toBe(125);
    expect(mengeLesen("1.2345")).toBeNull();
    expect(mengeText(2500)).toBe("2.5");
    expect(mengeText(3000)).toBe("3");
  });
});

describe("Anzahlungsabzug", () => {
  it("Abzug zählt nicht zur Rabattbasis, MWST auf dem Rest", () => {
    const t = belegtotal(
      [
        { mengeTausendstel: 1000, einzelpreisRappen: 100000, rabattBp: 0 },
        { mengeTausendstel: 1000, einzelpreisRappen: -27000, rabattBp: 0, anzahlungBelegId: "a" },
      ],
      1000,
      810,
    );
    // 1000.00 − 10 % = 900.00; − Anzahlung 270.00 = 630.00; MWST 51.03; Total 681.03 → 681.05
    expect(t).toEqual({ zwischensumme: 100000, rabatt: 10000, anzahlungen: -27000, netto: 63000, mwst: 5103, total: 68103, rundung: 2, totalGerundet: 68105 });
  });
});
