import { describe, expect, it } from "vitest";
import referenz from "./ci40-gesamt-referenz.json";
import einzel from "./ci40-referenz.json";
import type { Preisgruppe } from "./beschichtung";
import { glaspreisRoh } from "./glas";
import { positionspreis, seitenpauschalenRoh } from "./position";
import { preisgruppeFuerFarbe, stangenpreise, type Preisgruppen } from "./stangen";

const rp = (chf: number) => Math.round(chf * 100);

type GruppeJson = Preisgruppe & { id: number; farben: string[] };
function gruppen(liste: GruppeJson[]): Preisgruppen {
  const p: Preisgruppen = { gruppen: {}, farbGruppe: {}, standard: "3" };
  for (const g of liste) {
    p.gruppen[String(g.id)] = g;
    for (const f of g.farben) p.farbGruppe[f] = String(g.id);
  }
  return p;
}

describe("Stangenpreise gegen Ci40 (CalculationPre)", () => {
  for (const f of referenz.stangen) {
    it(f.name, () => {
      const e = stangenpreise(f.stangen, gruppen(f.preisgruppen as GruppeJson[]), f.firma, f.blm);
      expect(e.transportProMeter / 100).toBeCloseTo(f.ci40.transportProMeterChf, 9);
      expect(e.stangen.map((s) => [s.artikel, s.farbe, s.laengen.stange, s.laengen.verwendet, s.laengen.nominal])).toEqual(
        f.ci40.stangen.map((s) => [s.artikel, s.farbe, s.stange, s.verwendet, s.nominal]),
      );
      e.stangen.forEach((s, i) => {
        const c = f.ci40.stangen[i]!;
        expect(s.profil).toBe(rp(c.profilChf));
        expect(s.beschichtung).toBe(rp(c.beschichtungChf));
        expect(s.total).toBe(rp(c.totalChf));
        expect(s.proMeter).toBe(rp(c.proMeterChf));
        expect(s.proMeterGenau / 100).toBeCloseTo(c.proMeterChf, 9);
      });
    });
  }

  it("Nicht-RAL-Oberflächen nehmen die Standardgruppe, auch wenn eine Zuordnung existiert", () => {
    const p = gruppen(referenz.stangen[1]!.preisgruppen as GruppeJson[]);
    p.farbGruppe["roh"] = "7";
    expect(preisgruppeFuerFarbe("roh", p)).toBe(p.gruppen["3"]);
    expect(preisgruppeFuerFarbe("RAL 7016", p)).toBe(p.gruppen["7"]);
    expect(preisgruppeFuerFarbe("RAL 1234", p)).toBe(p.gruppen["3"]);
  });
});

describe("Seitenpauschalen gegen Ci40", () => {
  for (const f of referenz.seiten) {
    it(f.name, () => expect(seitenpauschalenRoh(f.laenge, f.firma) / 100).toBeCloseTo(f.ci40.totalChf, 9));
  }
});

describe("Positionspreis (Zusammenzug wie Ci40 priceOrderPos)", () => {
  it("Profile und Glas mal Menge, Teile und Pauschalen einmal", () => {
    const f = referenz.stangen[0]!;
    const stangen = stangenpreise(f.stangen, gruppen(f.preisgruppen as GruppeJson[]), f.firma, f.blm).stangen;
    const glasFall = einzel.glas[0]!;
    const glas = glaspreisRoh(glasFall);
    const seite = referenz.seiten[0]!;
    const e = positionspreis(
      {
        menge: 2,
        seiten: [seite.laenge],
        profile: [
          { artikel: "105003", farbe: "RAL 7016", laenge: 4850 },
          { artikel: "106006", farbe: "RAL 7016", laenge: 2140 },
        ],
        felder: [{ glaspreis: glas.preis, breite: glasFall.breite, hoehe: glasFall.hoehe }],
        teile: [27540, 4463],
      },
      stangen,
      seite.firma,
    );
    // Erwartung aus den Ci40-Referenzwerten zusammengesetzt (in CHF)
    const c = f.ci40.stangen;
    const erwartetChf =
      (4.85 * c[0]!.proMeterChf + 2.14 * c[1]!.proMeterChf) * 2 + glasFall.ci40.preisChf * 2 + 275.4 + 44.63 + seite.ci40.totalChf;
    expect(e.preis).toBe(rp(erwartetChf));
    expect(e.felder).toBe(1);
    expect(e.laufmeter).toBe(4.85);
    expect(e.flaecheM2).toBeCloseTo(1.185 * 2.14, 12);
  });
});
