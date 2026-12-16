import { describe, expect, it } from "vitest";
import referenz from "./ci40-gesamt-referenz.json";
import einzel from "./ci40-referenz.json";
import { beschichtungRoh, type Preisgruppe } from "./beschichtung";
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

/**
 * Erwartete Werte von Hand nachgerechnet (Rechenweg im PR), nach Entscheid Burak 16.12.2026:
 * Profil und Beschichtung auf die von der Preisgruppe verrechnete Länge, Transport ganz verteilt.
 * Ci40 rechnet hier anders (Nominallänge, Transport unvollständig) und dient nur noch als Ideenquelle (ADR 0007).
 */
const ERWARTET: Record<string, { profil: number; beschichtung: number; total: number; proMeter: number }[]> = {
  "zwei RAL-Farben, gleiche Stange doppelt, transportrelevant": [
    { profil: 41405, beschichtung: 28289, total: 69694, proMeter: 6489 },
    { profil: 10764, beschichtung: 9833, total: 20597, proMeter: 3886 },
    { profil: 20703, beschichtung: 27686, total: 48388, proMeter: 8272 },
  ],
  "Restlaenge ueber Grenze, roh nicht transportrelevant": [
    { profil: 44725, beschichtung: 40476, total: 85201, proMeter: 7251 },
    { profil: 6515, beschichtung: 0, total: 6515, proMeter: 1189 },
  ],
};

describe("Stangenpreise", () => {
  for (const f of referenz.stangen) {
    it(f.name, () => {
      const p = gruppen(f.preisgruppen as GruppeJson[]);
      const e = stangenpreise(f.stangen, p, f.firma, f.blm);
      // Zusammenfassen und Transportumlage wie Ci40
      expect(e.transportProMeter / 100).toBeCloseTo(f.ci40.transportProMeterChf, 9);
      expect(e.stangen.map((s) => [s.artikel, s.farbe, s.laengen.stange, s.laengen.verwendet, s.laengen.nominal])).toEqual(
        f.ci40.stangen.map((s) => [s.artikel, s.farbe, s.stange, s.verwendet, s.nominal]),
      );
      expect(e.stangen.map((s) => ({ profil: s.profil, beschichtung: s.beschichtung, total: s.total, proMeter: s.proMeter }))).toEqual(ERWARTET[f.name]);
    });

    it(`${f.name}: Beschichtung und Transport sind genau einmal verteilt`, () => {
      const p = gruppen(f.preisgruppen as GruppeJson[]);
      const e = stangenpreise(f.stangen, p, f.firma, f.blm);
      let soll = 0;
      let transportrelevant = false;
      for (const farbe of new Set(e.stangen.map((s) => s.farbe))) {
        const b = beschichtungRoh(preisgruppeFuerFarbe(farbe, p), f.stangen.filter((s) => s.farbe === farbe), f.blm);
        soll += b.total * f.firma.erfolgsfaktorOberflaeche;
        transportrelevant ||= b.transportrelevant;
      }
      if (transportrelevant) soll += f.firma.transportkostenBeschichtung;
      const ist = e.stangen.reduce((s, x) => s + x.beschichtung, 0);
      expect(Math.abs(ist - soll)).toBeLessThanOrEqual(e.stangen.length); // höchstens 1 Rappen Rundung je Stange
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

describe("Positionspreis", () => {
  it("alle Anteile mal Positionsmenge", () => {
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
    // Erwartung: Stangenpreise pro Meter, Glas- und Pauschalenwerte aus den Referenzen, alles mal 2
    const erwartet = (4.85 * stangen[0]!.proMeterGenau + 2.14 * stangen[1]!.proMeterGenau + glasFall.ci40.preisChf * 100 + 27540 + 4463 + seite.ci40.totalChf * 100) * 2;
    expect(e.preis).toBe(Math.round(erwartet));
    expect(e.anteile.teile).toBe((27540 + 4463) * 2);
    expect(e.anteile.pauschalen).toBe(rp(seite.ci40.totalChf * 2));
    expect(e.felder).toBe(1);
    expect(e.laufmeter).toBe(4.85);
    expect(e.flaecheM2).toBeCloseTo(1.185 * 2.14, 12);
  });
});
