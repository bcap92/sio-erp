import { describe, expect, it } from "vitest";
import { anlageGlas, anlageHoehen, glasBestellt, grpAussenLaenge, grpEckeEnde, type GlasRegeln } from "./glas";
import { leereAusfuehrung } from "./ausfuehrung";
import type { AnlageEingabe, PaneelEingabe } from "./index";

const R: GlasRegeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12, glasRundung: 7, abzugElementHoehe: 80, abzugGlasHoehe: 350, grpFluegelWinkel: 950, grpFluegelUeberstand: 17, grpFluegelNachbarUeberstand: 3, grpEckeRueckmass: 43, grpSchnittTiefe: 235 };
const fest: PaneelEingabe = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const fluegel: PaneelEingabe = { bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen" };
const seite = (laenge: number, paneele: PaneelEingabe[], winkelNaechste: number | null) => ({
  laenge, winkelNaechste, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele,
});

describe("Glas bestellt", () => {
  it("ab ,7 aufrunden, sonst abrunden (R1, R2)", () => {
    // R1 795.91 → 796, 635.63 → 635; R2 529.8 → 530, 683.4 → 683, 536.47 → 536, 697.84 → 698, 707.07 → 707
    expect([7959, 6356, 5298, 6834, 6365, 6978, 7071].map((b) => glasBestellt(b, 7))).toEqual([7960, 6350, 5300, 6830, 6360, 6980, 7070]);
  });
});

describe("Höhen", () => {
  it("Element = Höhe − 8, Glas = Element − 35 (R1: 2190/2182/2147, R2 V1: 2246/2238/2203)", () => {
    expect(anlageHoehen(21900, R)).toEqual({ element: 21820, glas: 21470 });
    expect(anlageHoehen(22460, R)).toEqual({ element: 22380, glas: 22030 });
  });
});

describe("anlageGlas", () => {
  it("R2 V1: Glas 707.07 → bestellt 707, GRP 709.07; schräge Fuge Flügel 95°/Nachbar 85° (Glas-XML 709.81 / 708.32)", () => {
    const a: AnlageEingabe = { hoehe: 22380, ausfuehrung: leereAusfuehrung(), seiten: [seite(63870, [fluegel, ...Array(8).fill(fest)], null)] };
    const [s] = anlageGlas(a, R);
    expect(s!.paneele!.map((p) => p.bestellt)).toEqual(Array(9).fill(7070));
    expect(s!.paneele![4]!.grp).toBe(7091); // Glas-XML 709.07
    // Flügel links schiebend: Fuge rechts von ihm; Glas 707.1 (gerundet) + 1.0 + 1.7 = 709.8 (XML 709.81)
    expect(s!.paneele![0]).toMatchObject({ grp: 7098, grpLinks: { winkel: 900, ueberstand: 10 }, grpRechts: { winkel: 950, ueberstand: 17 } });
    // Nachbar: 707.1 + 0.3 + 1.0 = 708.4 (XML 708.32, Rundung auf 0.1)
    expect(s!.paneele![1]).toMatchObject({ grp: 7084, grpLinks: { winkel: 850, ueberstand: 3 } });
    expect(s!.offen).toEqual([]);
  });

  it("Flügel rechts schiebend (R2 V2, 1R): Fuge links vom Flügel", () => {
    const rechts: PaneelEingabe = { ...fluegel, bewegung: "rechts" };
    const a: AnlageEingabe = { hoehe: 22380, ausfuehrung: leereAusfuehrung(), seiten: [seite(63040, [...Array(8).fill(fest), rechts], null)] };
    const [s] = anlageGlas(a, R);
    expect(s!.paneele![8]).toMatchObject({ grpLinks: { winkel: 950 }, grpRechts: { winkel: 900 } });
    expect(s!.paneele![7]).toMatchObject({ grpLinks: { winkel: 900 }, grpRechts: { winkel: 850 } });
  });

  it("R2 L1: Ecke 90°, Seitenteil 529.8 → 530, Front 683.96 → 684; Paneele an der Ecke offen", () => {
    const a: AnlageEingabe = {
      hoehe: 22690, ausfuehrung: leereAusfuehrung(),
      seiten: [seite(16250, [fluegel, fest, fest], 900), seite(62050, [...Array(8).fill(fest), fluegel], null)],
    };
    const [st, fr] = anlageGlas(a, R);
    expect(st!.paneele!.map((p) => p.bestellt)).toEqual([5300, 5300, 5300]);
    expect(fr!.paneele!.map((p) => p.bestellt)).toEqual(Array(9).fill(6840));
    // an der Ecke: 45°, innen 1.5 kürzer (Glas-XML 3L: 529.3 = 529.8 − 1.5 + 1.0; 9R: 683.45)
    expect(st!.paneele![2]).toMatchObject({ grp: st!.paneele![2]!.breite - 15 + 10, grpRechts: { winkel: 450, ueberstand: -15 } });
    expect(fr!.paneele![0]).toMatchObject({ grpLinks: { winkel: 450 } });
    expect(anlageGlas({ ...a, seiten: [{ ...a.seiten[0]!, winkelNaechste: 0 }, a.seiten[1]!] }, R)[0]!.paneele![2]!.grp).toBeNull();
    expect(fr!.paneele![3]!.grp).toBe(fr!.paneele![3]!.breite + 20); // Glas-XML: 685.96 = 683.96 + 2.0
    // aussen: gerade Enden gleich wie innen (Ci40 GRP 2: innen = aussen 685.96), Ecke + 23.5
    expect(fr!.paneele![3]!.grpAussen).toBe(fr!.paneele![3]!.grp);
    expect(st!.paneele![2]!.grpAussen).toBe(st!.paneele![2]!.grp! + 235);
  });

  it("GRP aussen: Ecke 45° = innen + 23.5 (Ci40 R2 L1 Paneel 9R), schräge Fuge gleicht sich aus", () => {
    // Glas 683.96 (Glas-XML), innen 683.96 − 1.5 + 1.0 = 683.46 (Ci40 683.45), aussen Ci40 706.95
    expect(grpAussenLaenge(6835, { winkel: 450, ueberstand: -15 }, { winkel: 900, ueberstand: 10 }, 235)).toBe(7070);
    const g = 5000;
    const fl = grpAussenLaenge(g, { winkel: 900, ueberstand: 0 }, { winkel: 950, ueberstand: 0 }, 235);
    const na = grpAussenLaenge(g, { winkel: 850, ueberstand: 0 }, { winkel: 900, ueberstand: 0 }, 235);
    expect(fl).toBe(g - 21); // 23.5 / tan 95° = −2.06
    expect(na).toBe(g + 21);
  });
  it("GRP an der Ecke mit beliebigem Knick (Ci40-Regel): R2 45° und R1 57.5° (Ci40-Eigenschaften GRP 2)", () => {
    expect(grpEckeEnde(900, R)).toEqual({ winkel: 450, ueberstand: -15 });
    expect(grpEckeEnde(650, R)).toEqual({ winkel: 575, ueberstand: -4 }); // 2.0/sin − 4.3/tan = −0.37 (Ci40 −0.39)
    expect(grpEckeEnde(0, R)).toBeNull();
    // Ecke nach aussen: Ci40 H3 (Knick −20°, Gehrung 100°): Glas 623.21 / 648.71, GRP innen 626.98 / 652.48, aussen 622.83 / 648.33
    const aussen = grpEckeEnde(-200, R)!;
    expect(aussen).toEqual({ winkel: 1000, ueberstand: 28 });
    expect(6232 + 10 + aussen.ueberstand).toBe(6270); // Ci40 626.98
    expect(grpAussenLaenge(6270, { winkel: 900, ueberstand: 10 }, aussen, 235)).toBe(6229); // Ci40 622.83
    // R1 Seitenteil 9R: Glas 635.63, Ci40 innen 636.24 / aussen 651.22
    const ecke = grpEckeEnde(650, R)!;
    const innen = 6356 + 10 + ecke.ueberstand;
    expect(innen).toBe(6362);
    expect(grpAussenLaenge(innen, { winkel: 900, ueberstand: 10 }, ecke, 235)).toBe(6512);
    // R1 Vorderfront 8R: Glas 795.91, Ci40 innen 796.53 / aussen 811.5
    expect(grpAussenLaenge(7959 + 10 + ecke.ueberstand, ecke, { winkel: 900, ueberstand: 10 }, 235)).toBe(8115);
  });
});
