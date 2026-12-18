import { describe, expect, it } from "vitest";
import { REFERENZ_WASSERSCHLITZE } from "../referenz/wasserschlitze";
import { anlageBearbeitungen, anlageModule, paneelGlasKanten, wasserschlitzLagen, wasserschlitzLagenTeile } from "./bearbeitungen";
import { leereAusfuehrung, type AnlageEingabe } from "./index";

const R = { start: 1400, abstandMax: 8000, abstandStoss: 1400 };

describe("Wasserschlitze seitlich", () => {
  it("trifft alle Laufprofile unten aus R1 und R2 (auf 0.1 mm)", () => {
    expect(REFERENZ_WASSERSCHLITZE.length).toBe(12);
    for (const p of REFERENZ_WASSERSCHLITZE) {
      const lagen = wasserschlitzLagen(Math.round(p.laenge * 10), R);
      expect(lagen.length, `${p.anlage} ${p.laenge}`).toBe(p.lagen.length);
      lagen.forEach((x, i) => expect(Math.abs(x - p.lagen[i]! * 10), `${p.anlage} ${p.laenge} #${i}`).toBeLessThanOrEqual(1));
    }
  });

  it("jeder grösste Abstand von 765.7 bis 839.9 mm trifft die Referenz", () => {
    for (const max of [7657, 8399])
      for (const p of REFERENZ_WASSERSCHLITZE) expect(wasserschlitzLagen(p.laenge * 10, { start: 1400, abstandMax: max }).length).toBe(p.lagen.length);
  });

  it("kurzes Profil: ein Schlitz in der Mitte", () => {
    expect(wasserschlitzLagen(7000, R)).toEqual([3500]);
  });

  it("Teillängen: jedes Stück für sich, am Stoss Abstand Stoss", () => {
    // 6000 + 4000: Stück 1 von 140 bis 5860 (8 Abstände à 715), Stück 2 von 6140 bis 9860 (5 Abstände à 744)
    const l = wasserschlitzLagenTeile([60000, 40000], { ...R, abstandStoss: 1400 });
    expect(l.slice(0, 2)).toEqual([1400, 8550]);
    expect(l.filter((x) => x < 60000).at(-1)).toBe(58600);
    expect(l.filter((x) => x > 60000)).toEqual([61400, 68840, 76280, 83720, 91160, 98600]);
  });

  it("Anzahl von Hand: gleichmässig zwischen erstem und letztem", () => {
    expect(wasserschlitzLagen(30000, R, 3)).toEqual([1400, 15000, 28600]);
    expect(wasserschlitzLagen(30000, R, 1)).toEqual([15000]);
    expect(wasserschlitzLagen(30000, R, 0)).toEqual([]);
  });
});

describe("anlageBearbeitungen", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const seite = (laenge: number) => ({ laenge, winkelNaechste: null, wandLinks: 900, wandRechts: 900, wandabstand: null, korrekturJeStoss: null, aufteilung: "automatisch" as const, paneele: [] });
  const anlage = (entw: string | null, s = seite(64050)): AnlageEingabe => ({ hoehe: 22000, seiten: [s], ausfuehrung: { ...leereAusfuehrung(), entwaesserung: entw } });
  const breiten = { unten: 410, oben: 410 };

  it("nur mit markierter Entwässerung", () => {
    expect(anlageBearbeitungen(anlage(ID), breiten, R, (id) => id === ID)[0]!.unten).toHaveLength(9);
    expect(anlageBearbeitungen(anlage(ID), breiten, R, () => false)[0]!.unten).toHaveLength(0);
    expect(anlageBearbeitungen(anlage(null), breiten, R, () => true)[0]!.unten).toHaveLength(0);
  });

  it("Seite übersteuert Entwässerung, Start und Anzahl", () => {
    const s = { ...seite(64050), entwaesserung: ID, wasserschlitzStart: 1000, anzahlWasserschlitze: 2 };
    expect(anlageBearbeitungen(anlage(null, s), breiten, R, (id) => id === ID)[0]!.unten.map((b) => b.x)).toEqual([1000, 63050]);
  });

  it("fehlende Vorgaben werden gemeldet", () => {
    const b = anlageBearbeitungen(anlage(ID), breiten, null, () => true)[0]!;
    expect(b.unten).toEqual([]);
    expect(b.offen[0]).toMatch(/Vorgaben/);
  });
});

describe("Module bei Schiebepaneelen (Burak 18.12.2026, R1)", () => {
  const regeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
  const M = { abstandKante: 260, abstandEnde: 2000, versatzMontageloch: 400 };
  const p = (bewegung: "links" | "rechts" | "fest", fluegel = false) => ({ bewegung, fixBreite: null, fluegel, oeffnet: fluegel ? ("innen" as const) : null });
  const r1: AnlageEingabe = {
    hoehe: 21900,
    seiten: [
      { laenge: 12930, winkelNaechste: 650, wandLinks: 900, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [p("links"), p("links")] },
      { laenge: 64050, winkelNaechste: null, wandLinks: null, wandRechts: 900, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [...Array.from({ length: 7 }, () => p("rechts")), p("rechts", true)] },
    ],
    ausfuehrung: { ...leereAusfuehrung(), montageloecherOben: true, montageloecherUnten: true },
  };

  it("R1-Front: 7 Module der Schiebepaneele auf 1 mm (Eckabzug 17.4 statt Ci40 17.35, Teilung 798.2), Montagelöcher 40 mm daneben", () => {
    const m = anlageModule(r1, regeln, M)[1]!;
    const ref = [200, 840.26, 1638.44, 2436.62, 3234.79, 4032.97, 4831.15];
    expect(m.module).toHaveLength(7);
    m.module.forEach((x, i) => expect(Math.abs(x - ref[i]! * 10), `Modul ${i + 1}: ${x}`).toBeLessThanOrEqual(10));
    // R1 ALP2 Montagelöcher 240, 800.26, 1598.44 …
    expect(m.montagelochOben[0]).toBe(2400);
    expect(Math.abs(m.montagelochOben[1]! - 8002.6)).toBeLessThanOrEqual(5);
    expect(m.montagelochUnten).toEqual(m.module);
    expect(m.offen.join()).toMatch(/Öffnungsflügel/);
  });

  it("links schiebend: Modul vor der linken Kante, Ende rechts", () => {
    const a: AnlageEingabe = { ...r1, seiten: [{ ...r1.seiten[1]!, paneele: [p("links"), p("links")] }] };
    const m = anlageModule(a, regeln, M)[0]!;
    const k = paneelGlasKanten(a, 0, regeln)!;
    expect(m.module).toEqual([k[0]![0] - 260, k[1]![0] - 260, 64050 - 2000]);
    expect(m.montagelochOben).toEqual([k[0]![0] + 140, k[1]![0] + 140, 64050 - 2400]);
  });
});
