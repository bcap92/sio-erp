import { describe, expect, it } from "vitest";
import { anlageGlas, anlageHoehen, glasBestellt, type GlasRegeln } from "./glas";
import { leereAusfuehrung } from "./ausfuehrung";
import type { AnlageEingabe, PaneelEingabe } from "./index";

const R: GlasRegeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEcke90: 275, glasRundung: 7, abzugElementHoehe: 80, abzugGlasHoehe: 350 };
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
  it("R2 V1: Glas 707.07 → bestellt 707, GRP 709.07 bei normalen Paneelen, Flügel und Nachbar offen", () => {
    const a: AnlageEingabe = { hoehe: 22380, ausfuehrung: leereAusfuehrung(), seiten: [seite(63870, [fluegel, ...Array(8).fill(fest)], null)] };
    const [s] = anlageGlas(a, R);
    expect(s!.paneele!.map((p) => p.bestellt)).toEqual(Array(9).fill(7070));
    expect(s!.paneele![4]!.grp).toBe(7091); // Glas-XML 709.07
    expect(s!.paneele![0]!.grp).toBeNull();
    expect(s!.paneele![1]!.grp).toBeNull();
    expect(s!.offen).toHaveLength(2);
  });

  it("R2 L1: Ecke 90°, Seitenteil 529.8 → 530, Front 683.96 → 684; Paneele an der Ecke offen", () => {
    const a: AnlageEingabe = {
      hoehe: 22690, ausfuehrung: leereAusfuehrung(),
      seiten: [seite(16250, [fluegel, fest, fest], 900), seite(62050, [...Array(8).fill(fest), fluegel], null)],
    };
    const [st, fr] = anlageGlas(a, R);
    expect(st!.paneele!.map((p) => p.bestellt)).toEqual([5300, 5300, 5300]);
    expect(fr!.paneele!.map((p) => p.bestellt)).toEqual(Array(9).fill(6840));
    expect(st!.paneele![2]!.grp).toBeNull(); // an der Ecke
    expect(fr!.paneele![3]!.grp).toBe(fr!.paneele![3]!.breite + 20); // Glas-XML: 685.96 = 683.96 + 2.0
  });
});
