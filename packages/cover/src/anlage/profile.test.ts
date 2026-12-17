import { describe, expect, it } from "vitest";
import { REFERENZ_R1 } from "../referenz/r1";
import { leereAusfuehrung } from "./ausfuehrung";
import { anlageZuschnitt, gehrungAusKnick, type AnlageEingabe } from "./index";

const zehntel = (mm: number) => Math.round(mm * 10);
const seite = (laenge: number, winkelNaechste: number | null, wandLinks: number | null, wandRechts: number | null) => ({
  laenge,
  winkelNaechste,
  wandLinks,
  wandRechts,
  wandabstand: null,
  korrekturJeStoss: null,
  aufteilung: "anzahl" as const,
  paneele: [{ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null }],
});

/** R1: Seitenteil an der Wand, Knick 65° (Ci40 115° zwischen den Seiten), Front bis zur Wand. */
const r1: AnlageEingabe = {
  hoehe: 21820,
  ausfuehrung: leereAusfuehrung(),
  seiten: [seite(zehntel(REFERENZ_R1.seiten[0].laenge), 650, 900, null), seite(zehntel(REFERENZ_R1.seiten[1].laenge), null, null, 900)],
};

describe("Zuschnitt Laufprofile (C3, Regeln aus R1)", () => {
  it("Gehrung = (180° − Knick) / 2", () => {
    expect(gehrungAusKnick(650)).toBe(575);
    expect(gehrungAusKnick(900)).toBe(450);
    expect(gehrungAusKnick(-900)).toBe(450);
  });

  it("trifft R1: LPB2 und ALP2 (41 mm) aussen = Seitenlänge, innen auf 0.1 mm", () => {
    const z = anlageZuschnitt(r1, { unten: 410, oben: 410 });
    REFERENZ_R1.seiten.forEach((s, i) => {
      const lp = s.profile.find((p) => p.profil === "LPB2")!;
      for (const p of [z[i]!.unten!, z[i]!.oben!]) {
        expect(p.aussen).toBe(zehntel(lp.aussen));
        expect(Math.abs(p.innen! - zehntel(lp.innen))).toBeLessThanOrEqual(1);
        expect([p.links!.winkel, p.rechts!.winkel]).toEqual([zehntel(lp.winkelLinks), zehntel(lp.winkelRechts)]);
      }
      expect(z[i]!.offen).toEqual([]);
    });
    expect(z[0]!.unten!.links!.art).toBe("wand");
    expect(z[0]!.unten!.rechts!.art).toBe("ecke");
  });

  it("Knick nach aussen: Innenkante länger; gerade weiter: 90°", () => {
    const a: AnlageEingabe = { ...r1, seiten: [seite(20000, -900, null, null), seite(10000, 0, null, null), seite(10000, null, null, null)] };
    const z = anlageZuschnitt(a, { unten: 410, oben: null });
    expect(z[0]!.unten).toMatchObject({ aussen: 20000, innen: 20410, rechts: { winkel: 450, art: "ecke" }, links: { winkel: 900, art: "frei" } });
    expect(z[1]!.unten).toMatchObject({ innen: 10410 - 0, rechts: { winkel: 900, art: "gerade" } });
    expect(z[0]!.oben).toBeNull();
    expect(z[0]!.offen).toEqual(["Breite Laufprofil oben fehlt im COVER-System."]);
  });

  it("schräge Wand: nicht gerechnet, als offen gemeldet", () => {
    const a: AnlageEingabe = { ...r1, seiten: [seite(20000, null, 800, null)] };
    const z = anlageZuschnitt(a, { unten: 410, oben: 410 });
    expect(z[0]!.unten!.innen).toBeNull();
    expect(z[0]!.offen[0]).toContain("Wand links nicht rechtwinklig");
  });
});
