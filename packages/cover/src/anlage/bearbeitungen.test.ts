import { describe, expect, it } from "vitest";
import { REFERENZ_WASSERSCHLITZE } from "../referenz/wasserschlitze";
import { anlageBearbeitungen, anlageModule, eckBearbeitungen, fluegelBeschlaege, paneelGlasKanten, wasserschlitzLagen, wasserschlitzLagenTeile } from "./bearbeitungen";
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

describe("Module bei Schiebepaneelen und am Öffnungsflügel (Burak 18.12.2026, R1 und R2)", () => {
  const regeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
  const F = { drehpunktAbstandEnde: 1300, modul2AbstandDrehpunkt: 1490, modul2AbPaneele: 4, ausschnittAbstandGlaskante: 240, modul3AbstandAusschnitt: 647 };
  const M = { abstandKante: 260, abstandEnde: 2000, abstandWandende: 1300, versatzMontageloch: 400, fluegel: F };
  const p = (bewegung: "links" | "rechts" | "fest", fluegel = false, drehpunktX: number | null = null) => ({ bewegung, fixBreite: null, fluegel, oeffnet: fluegel ? ("innen" as const) : null, drehpunktX });
  const seite = (laenge: number, paneele: ReturnType<typeof p>[], winkelNaechste: number | null = null) => ({
    laenge, winkelNaechste, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele,
  });
  const af = { ...leereAusfuehrung(), montageloecherOben: true, montageloecherUnten: true };
  const rechts = (n: number) => Array.from({ length: n }, () => p("rechts"));
  const links = (n: number) => Array.from({ length: n }, () => p("links"));
  /**
   * Lagen auf 1.2 mm: die Schiebepaneel-Module hängen an den Glaskanten der neuen Aufteilung; Ci40 hatte eine um
   * 0.1–0.15 mm je Paneel andere Teilung (Korrektur/Luft, siehe Glasbreite), was über 9 Paneele bis 1.1 mm ausmacht.
   * Flügel-Module (Drehpunkt, Modul 2, Ausschnitt) treffen auf 0.1 mm.
   */
  const gleich = (ist: number[], soll: number[], text: string) => {
    expect(ist, text).toHaveLength(soll.length);
    ist.forEach((x, i) => expect(Math.abs(x - Math.round(soll[i]! * 10)), `${text} ${i + 1}: ${x / 10} statt ${soll[i]}`).toBeLessThanOrEqual(12));
  };

  it("R2 V1 (Flügel links, 9 Paneele): Drehpunkt 130, Modul 2 279, Alu-Modul am Ausschnitt 620.83, Wandende 130", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(63870, [p("links", true), ...links(8)])], ausfuehrung: af };
    const m = anlageModule(a, regeln, M)[0]!;
    gleich(m.module, [130, 279, 620.83, 1396.17, 2105.5, 2814.83, 3524.17, 4233.5, 4942.83, 5652.17, 6257], "V1 Modul");
    gleich(m.montagelochOben, [90, 319, 580.83, 1436.17, 2145.5, 2854.83, 3564.17, 4273.5, 4982.83, 5692.17, 6217], "V1 Montageloch");
    expect(m.aluModule).toEqual([1300, m.module[2]]);
    expect(m.fluegel[0]!.drehpunkt).toBe(1300);
    expect(Math.abs(m.fluegel[0]!.ausschnitt - 6855.7)).toBeLessThanOrEqual(10); // Leitteil 685.57
    expect(m.offen).toEqual([]);
  });

  it("R2 V2 (Flügel rechts): gespiegelt, Ausschnitt 5627.66", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(63040, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const m = anlageModule(a, regeln, M)[0]!;
    gleich(m.module, [130, 725.61, 1425.72, 2125.83, 2825.94, 3526.06, 4226.17, 4926.28, 5692.39, 6025, 6174], "V2 Modul");
    gleich(m.montagelochOben, [170, 685.61, 1385.72, 2085.83, 2785.94, 3486.06, 4186.17, 4886.28, 5732.39, 5985, 6214], "V2 Montageloch");
    expect(Math.abs(m.fluegel[0]!.ausschnitt - 56276.6)).toBeLessThanOrEqual(10);
  });

  it("R2 L1 (90°-Ecke): Seitenteil 3 Paneele ohne Modul 2, Ecke 200; Front Einheit 9 Paneele", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(16250, [p("links", true), ...links(2)], 900), seite(62050, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const [s, f] = anlageModule(a, regeln, M);
    gleich(s!.module, [130, 443.5, 1041.5, 1425], "L1 Seitenteil");
    gleich(s!.montagelochOben, [90, 403.5, 1081.5, 1385], "L1 Seitenteil Montageloch");
    expect(s!.fluegel[0]!.paneeleEinheit).toBe(3);
    gleich(f!.module, [200, 737.72, 1423.94, 2110.17, 2796.39, 3482.61, 4168.83, 4855.06, 5607.28, 5926, 6075], "L1 Front");
    gleich(f!.montagelochOben, [240, 697.72, 1383.94, 2070.17, 2756.39, 3442.61, 4128.83, 4815.06, 5647.28, 5886, 6115], "L1 Front Montageloch");
    expect(f!.montagelochUnten).toEqual(f!.module);
  });

  it("R1 (Ecke 65°, Flügel rechts, Einheit über die Ecke 10 Paneele): Drehpunkt in Ci40 von Hand verschoben (Burak 18.12.), hier ebenso von Hand 111.0 ab Glaskante = 6291.5", () => {
    const a: AnlageEingabe = {
      hoehe: 21900,
      seiten: [seite(12930, rechts(2), 650), seite(64050, [...rechts(7), p("rechts", true, 1110)])],
      ausfuehrung: af,
    };
    const [s, f] = anlageModule(a, regeln, M);
    // Seitenteil: erstes Modul in Ci40 von Hand auf 210 verschoben (Burak 18.12.), Regel 130
    gleich(s!.module.slice(1), [663.21, 1093], "R1 Seitenteil");
    gleich(f!.module, [200, 840.26, 1638.44, 2436.62, 3234.79, 4032.97, 4831.15, 5695.32, 6142.5, 6291.5], "R1 Front");
    gleich(f!.montagelochOben, [240, 800.26, 1598.44, 2396.62, 3194.79, 3992.97, 4791.15, 5735.32, 6102.5, 6331.5], "R1 Front Montageloch");
    expect(f!.fluegel[0]!.paneeleEinheit).toBe(10);
  });

  it("ohne Drehpunkt von Hand: Vorgabe ab Seitenende; Flügel nicht am Wandende und feste Paneele bleiben offen", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(30000, [p("rechts"), p("rechts", true), p("fest")])], ausfuehrung: af };
    const m = anlageModule(a, regeln, M)[0]!;
    expect(m.offen.join()).toMatch(/nicht am Wandende/);
    expect(m.offen.join()).toMatch(/festen Paneelen/);
  });

  it("Vorgaben Flügel fehlen: Schiebepaneele trotzdem, Flügel als offen gemeldet", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(63040, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const m = anlageModule(a, regeln, { ...M, fluegel: null })[0]!;
    expect(m.module).toHaveLength(8);
    expect(m.offen.join()).toMatch(/Vorgaben für Module am Öffnungsflügel fehlen/);
  });

  it("links schiebend ohne Flügel: Modul vor der linken Kante, erstes Paneel am Wandende 130, Ende rechts 130", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(64050, links(3))], ausfuehrung: af };
    const m = anlageModule(a, regeln, M)[0]!;
    const k = paneelGlasKanten(a, 0, regeln)!;
    expect(m.module).toEqual([1300, k[1]![0] - 260, k[2]![0] - 260, 64050 - 1300]);
    expect(m.montagelochOben).toEqual([1700, k[1]![0] + 140, k[2]![0] + 140, 64050 - 1700]);
  });

  it("Bearbeitungsliste: Alu-Module als eigene Art", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(63040, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const b = anlageBearbeitungen(a, { unten: 410, oben: 410 }, null, () => false, { regeln, modul: M })[0]!;
    expect(b.oben.filter((x) => x.art === "alu_modul")).toHaveLength(2);
    expect(b.oben.filter((x) => x.art === "modul")).toHaveLength(9);
  });

  const S = { bohrungAbstand: 1800, paneeleJeBohrung: 6, anschlagAbstand: 900 };
  const art = (l: { art: string; x: number }[], a: string) => l.filter((b) => b.art === a).map((b) => b.x);

  it("Scharnierverschluss R2 L1: Seitenteil (3 Paneele) Bohrung 130, Anschlag 40, Ausschnitt 508.3; Front (9) 5895/6075, Anschlag 6165", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(16250, [p("links", true), ...links(2)], 900), seite(62050, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const [s, f] = anlageBearbeitungen(a, { unten: 410, oben: 410 }, null, () => false, { regeln, modul: M, scharnier: S });
    expect(art(s!.oben, "scharnierbohrung")).toEqual([1300]);
    expect(art(s!.oben, "oeffnung_anschlag")).toEqual([400]);
    expect(Math.abs(art(s!.oben, "ausschnitt")[0]! - 5083)).toBeLessThanOrEqual(1);
    expect(art(f!.oben, "scharnierbohrung")).toEqual([58950, 60750]);
    expect(art(f!.oben, "oeffnung_anschlag")).toEqual([61650]);
    expect(Math.abs(art(f!.oben, "ausschnitt")[0]! - 55425.4)).toBeLessThanOrEqual(1);
    expect(art(f!.unten, "scharnierbohrung")).toEqual([58950, 60750]);
  });

  it("Scharnierverschluss R2 V1 (links): Bohrungen 130/310, Anschlag 40", () => {
    const fl = { paneel: 0, drehpunkt: 1300, ausschnitt: 6856, paneeleEinheit: 9, innen: 1 as const };
    const b = fluegelBeschlaege(fl, S);
    expect(art(b, "scharnierbohrung")).toEqual([1300, 3100]);
    expect(art(b, "oeffnung_anschlag")).toEqual([400]);
    expect(art(fluegelBeschlaege({ ...fl, paneeleEinheit: 13 }, S), "scharnierbohrung")).toHaveLength(3);
  });

  it("ohne Vorgaben Scharnier: als offen gemeldet", () => {
    const a: AnlageEingabe = { hoehe: 20000, seiten: [seite(63040, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const b = anlageBearbeitungen(a, { unten: 410, oben: 410 }, null, () => false, { regeln, modul: M })[0]!;
    expect(b.offen.join()).toMatch(/Scharnierverschluss und Anschlag fehlen/);
  });

  it("Eckwinkel und Niete nur an 90°-Ecken (R2 L1: 53.1 / 13.0 ab Ecke, oben und unten; R1 65° ohne)", () => {
    const E = { eckwinkelAbstand: 531, ecknieteAbstand: 130 };
    const l1: AnlageEingabe = { hoehe: 20000, seiten: [seite(16250, [p("links", true), ...links(2)], 900), seite(62050, [...rechts(8), p("rechts", true)])], ausfuehrung: af };
    const [s, f] = anlageBearbeitungen(l1, { unten: 410, oben: 410 }, null, () => false, null, E);
    expect(art(s!.oben, "eckwinkel")).toEqual([15719]);
    expect(art(s!.unten, "eckniete")).toEqual([16120]);
    expect(art(f!.oben, "eckwinkel")).toEqual([531]);
    expect(art(f!.unten, "eckniete")).toEqual([130]);
    const r1: AnlageEingabe = { ...l1, seiten: [{ ...l1.seiten[0]!, winkelNaechste: 650 }, l1.seiten[1]!] };
    expect(eckBearbeitungen(r1, 0, E)).toEqual([]);
    expect(eckBearbeitungen(r1, 1, E)).toEqual([]);
  });
});
