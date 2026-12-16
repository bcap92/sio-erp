import { describe, expect, it } from "vitest";
import referenz from "./ci40-referenz.json";
import { aufRappen } from "./grundlagen";
import { profilpreis } from "./profil";
import { beschichtungspreis, type Preisgruppe } from "./beschichtung";
import { glaspreis } from "./glas";
import { schlosspreis, teilpreis } from "./teile";

/** Ci40 rechnet in CHF ohne Rundung: Referenz = kaufmännisch auf Rappen gerundet. */
const rp = (chf: number) => Math.round(chf * 100);

describe("Profilpreis gegen Ci40 (Price4Profile)", () => {
  for (const f of referenz.profil) {
    it(f.name, () => expect(profilpreis(f)).toBe(rp(f.ci40.preisChf)));
  }
});

describe("Beschichtungspreis gegen Ci40 (Price4Color)", () => {
  for (const f of referenz.beschichtung) {
    it(f.name, () => {
      const e = beschichtungspreis(f.gruppe as Preisgruppe, f.stangen, f.blm);
      expect(e.total).toBe(rp(f.ci40.totalChf));
      expect(e.proMeter).toBe(rp(f.ci40.proMeterChf));
      expect(e.proM2).toBe(rp(f.ci40.proM2Chf));
      expect(e.unbenutzteLaengeEinschliessen).toBe(f.ci40.unbenutzteLaengeEinschliessen);
      expect(e.verschnittEinschliessen).toBe(f.ci40.verschnittEinschliessen);
      expect(e.transportrelevant).toBe(f.ci40.transportrelevant);
      expect(e.flaechenbezug).toBe(f.ci40.flaechenbezug === "2" ? "eloxiert" : "gesamt");
    });
  }

  it("ohne passende Staffel gibt es einen Fehler statt eines falschen Preises", () => {
    const f = referenz.beschichtung[0]!;
    const gruppe = { ...(f.gruppe as Preisgruppe), staffel: [{ von: 0, bis: 1, preis: 100 }] };
    expect(() => beschichtungspreis(gruppe, f.stangen, f.blm)).toThrow(RangeError);
  });
});

describe("Glaspreis gegen Ci40 (Price4Glass)", () => {
  for (const f of referenz.glas) {
    it(f.name, () => {
      const e = glaspreis(f);
      expect(e.gewichtKg).toBeCloseTo(f.ci40.gewichtKg, 9);
      expect(e.preis).toBe(rp(f.ci40.preisChf));
      expect(e.preisStandard).toBe(rp(f.ci40.preisStandardChf));
      expect(e.teile).toEqual({
        glas: rp(f.ci40.glasChf),
        pruefung: rp(f.ci40.pruefungChf),
        kanten: rp(f.ci40.kantenChf),
        energie: rp(f.ci40.energieChf),
        schwerverkehr: rp(f.ci40.schwerverkehrChf),
        glasart: rp(f.ci40.glasartChf),
      });
    });
  }
});

describe("Schloss- und Teilpreis gegen Ci40 (Price4Lock, Price4Part)", () => {
  for (const f of referenz.teile) {
    it(f.name, () => {
      const e = f.art === "schloss" ? schlosspreis(f) : teilpreis(f);
      expect(e.mengeTotal).toBe(f.ci40.mengeTotal);
      expect(e.total).toBe(rp(f.ci40.totalChf));
    });
  }
});

describe("Grundregeln", () => {
  it("rundet kaufmännisch, auch negativ", () => {
    expect(aufRappen(4462.5)).toBe(4463);
    expect(aufRappen(-4462.5)).toBe(-4463);
    expect(aufRappen(4462.49)).toBe(4462);
  });

  it("verlangt ganze Rappen und Millimeter", () => {
    const basis = { preisProMeter: 1850, laengen: { stange: 6000, verwendet: 5000, nominal: 4900 }, unbenutzteLaengeEinschliessen: true, verschnittEinschliessen: true, erfolgsfaktor: 1 };
    expect(() => profilpreis({ ...basis, preisProMeter: 18.5 })).toThrow(RangeError);
    expect(() => profilpreis({ ...basis, laengen: { ...basis.laengen, stange: 6000.5 } })).toThrow(RangeError);
  });
});
