import { describe, expect, it } from "vitest";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import { anlageZuschnitt } from "../anlage/profile";
import { anlageProfilliste, saegeLaengeMm, saegelisten } from "./profilliste";

const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const seite = (laenge: number, extra: object = {}) => ({ laenge, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [fest], ...extra });

describe("Profilliste und Sägeliste", () => {
  // Seite 1: 6387 mm, Teillängen unten 3000 + 3387, rechts 90°-Ecke nach innen; Seite 2: 2000 mm. Profilbreite 50 mm.
  const a = {
    hoehe: 22000,
    ausfuehrung: { ...leereAusfuehrung(), anzahl: 2 },
    seiten: [seite(63870, { winkelNaechste: 900, teillaengenUnten: [30000, 33870] }), seite(20000)],
  } as never;
  const breiten = { unten: 500, oben: 500 };
  const z = anlageZuschnitt(a, breiten);
  const bearb = [
    { unten: [{ art: "wasserschlitz" as const, x: 1400 }, { art: "wasserschlitz" as const, x: 30000 }, { art: "wasserschlitz" as const, x: 62470 }], oben: [], fluegel: [], offen: [] },
    { unten: [], oben: [], fluegel: [], offen: [] },
  ];

  it("teilt Laufprofile in Teillängen, Gehrung nur an den Enden der Seite, Bearbeitungen je Stück", () => {
    const { stuecke, offen } = anlageProfilliste(a, z, breiten, bearb, null);
    const lu = stuecke.filter((s) => s.art === "unten" && s.seite === 0);
    expect(lu.map((s) => [s.name, s.aussen, s.innen, s.links?.art, s.rechts?.art, s.rechts?.winkel])).toEqual([
      ["S1 LU 1/2", 30000, 30000, "frei", "stoss", 900],
      ["S1 LU 2/2", 33870, 33370, "stoss", "ecke", 450], // 45°-Gehrung: 50 mm / tan 45° = 50 mm kürzer innen
    ]);
    expect(lu.map((s) => s.bearbeitungen.map((b) => b.x))).toEqual([[1400], [0, 32470]]);
    expect(stuecke.find((s) => s.name === "S1 LO")).toMatchObject({ aussen: 63870, innen: 63370, menge: 2 });
    expect(offen).toEqual(["Seite 1: GRP ohne Glasmasse.", "Seite 2: GRP ohne Glasmasse."]);
  });

  it("Sägeliste je Profil mit Stangenlänge, zu lange Stücke gemeldet", () => {
    const { stuecke } = anlageProfilliste(a, z, breiten, bearb, null);
    expect(saegeLaengeMm(stuecke.find((s) => s.name === "S1 LU 2/2")!)).toBe(3387);
    const { listen, offen } = saegelisten(stuecke, { unten: 6000, oben: 6000, grp: null }, 200);
    const unten = listen.find((l) => l.art === "unten")!;
    // unten: 2 × (3000 + 3387 + 2000) = 16774 mm → 3 Stangen
    expect(unten.stangen!.reduce((s, x) => s + x.belegt, 0)).toBe(16774);
    expect(unten.stangen).toHaveLength(3);
    expect(listen.find((l) => l.art === "oben")!.zuLang).toEqual(["S1 LO"]);
    expect(offen).toEqual(["Laufprofil oben: S1 LO länger als die Stange 6000 mm – Teillängen erfassen."]);
  });

  it("Zweites Profil oben (R1 Front: ALP2 6405, AMP2 6407.17; MoLo 800.26 → 802.43), nur MoLo/Alu-Modul/Eckwinkel", () => {
    // R1: Seitenteil 1293, Knick 65° (Gehrung 57.5°), Front 6405; ALP2 41 mm, AMP2 48 mm, Versatz 3.4
    const r1 = { hoehe: 21900, ausfuehrung: leereAusfuehrung(), seiten: [seite(12930, { winkelNaechste: 650 }), seite(64050)] } as never;
    const br = { unten: 410, oben: 410, oben2: { breite: 480, versatz: 34 } };
    const b = [
      { unten: [], oben: [], fluegel: [], offen: [] },
      { unten: [], oben: [{ art: "montageloch" as const, x: 8003 }, { art: "modul" as const, x: 8403 }], fluegel: [], offen: [] },
    ];
    const { stuecke } = anlageProfilliste(r1, anlageZuschnitt(r1, br), br, b, null);
    const lo2 = stuecke.filter((x) => x.art === "oben2");
    expect(lo2.map((x) => [x.name, x.aussen])).toEqual([["S1 LO2", 12952], ["S2 LO2", 64072]]);
    expect(lo2[1]!.bearbeitungen).toEqual([{ art: "montageloch", x: 8025 }]);
    expect(saegelisten(stuecke, { oben2: 6600 }).listen.map((l) => l.art)).toEqual(["oben2"]);
  });
});
