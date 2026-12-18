import { describe, expect, it } from "vitest";
import type { AnlageEingabe } from "./index";
import { anlageModell } from "./modell";
import { leereAusfuehrung } from "./ausfuehrung";

const a: AnlageEingabe = {
  hoehe: 22000, ausfuehrung: leereAusfuehrung(),
  seiten: [
    { laenge: 30000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [{ bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null }, { bewegung: "links", fixBreite: null, fluegel: false, oeffnet: null }] },
    { laenge: 20000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [{ bewegung: "rechts", fixBreite: null, fluegel: true, oeffnet: "innen" }] },
  ],
};

describe("anlageModell (Darstellung)", () => {
  it("baut Profile, Paneele, Wand und Pfeile aus den Eingaben", () => {
    const m = anlageModell(a, { untenBreite: 600, untenHoehe: 580, obenBreite: 600, obenHoehe: 1100, glasstaerke: 100 });
    expect(m.ersatz).toEqual([]);
    expect(m.koerper.filter((k) => k.art === "laufprofil_unten").map((k) => Math.round(k.laenge))).toEqual([3000, 2000]);
    const oben = m.koerper.find((k) => k.art === "laufprofil_oben")!;
    expect(oben.mitte.z).toBeCloseTo(58 + 2200 + 55);
    expect(m.koerper.filter((k) => k.art === "glas")).toHaveLength(2);
    expect(m.koerper.filter((k) => k.art === "fluegel")).toHaveLength(1);
    expect(m.koerper.filter((k) => k.art === "wand")).toHaveLength(1);
    // je Paneel ein GRP oben und unten
    expect(m.koerper.filter((k) => k.art === "grp").map((k) => `${k.seite}.${k.paneel}${k.lage}`)).toEqual(["1.1unten", "1.1oben", "1.2unten", "1.2oben", "2.1unten", "2.1oben"]);
    expect(m.pfeile.map((p) => [p.seite, p.paneel])).toEqual([[1, 2], [2, 1]]);
    // Paneel 2 schiebt nach links: Pfeil zeigt gegen die Laufrichtung der Seite (−x)
    const p = m.pfeile[0]!;
    expect(p.bis.x).toBeLessThan(p.von.x);
    expect(m.groesse.z).toBeCloseTo(58 + 2200 + 110);
  });

  it("meldet Ersatzwerte, wenn der Produktstamm keine Masse hat", () => {
    const m = anlageModell(a, { untenBreite: null, untenHoehe: null, obenBreite: 600, obenHoehe: 1100, glasstaerke: null });
    expect(m.ersatz).toEqual(["Breite Laufprofil unten", "Höhe Laufprofil unten", "Glasstärke"]);
  });
});
