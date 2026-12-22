import { describe, expect, it } from "vitest";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import { anlageMengen } from "./mengen";

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe("Mengengerüst Anlage", () => {
  // 1 Seite 3000 mm, 2 Paneele 1490 mm × Glashöhe 2000 mm, GRP 1492 innen / 1495 aussen, Anzahl 2
  const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
  const eingabe = {
    hoehe: 21000,
    ausfuehrung: { ...leereAusfuehrung(), anzahl: 2, dichtungLpUnten: ID(5), rundschnurGrp: ID(6) },
    seiten: [
      {
        laenge: 30000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl",
        zusatzbauteile: [{ artikelId: ID(7), menge: 3, lage: "unten", positionX: null, laenge: 2500 }],
        paneele: [{ ...fest, bewegung: "links", fluegel: true, oeffnet: "innen", verschluss: ID(8) }, fest],
      },
    ],
  } as never;
  const paneel = { breite: 14900, bestellt: 14900, grp: 14920, grpAussen: 14950, grpLinks: null, grpRechts: null };
  const q = {
    eingabe,
    zuschnitt: [{ unten: { aussen: 30000, innen: 29800, links: null, rechts: null }, oben: { aussen: 30000, innen: 29800, links: null, rechts: null }, offen: [] }],
    glas: [{ paneele: [paneel, paneel], offen: [] }],
    glasHoehe: 20000,
    artikel: { laufprofilUnten: ID(1), laufprofilOben: ID(2), glasleiste: ID(3), glastyp: ID(4) },
    auswahlArtikel: (id: string) => (id === ID(8) ? ID(9) : id === ID(5) ? "dicht" : null),
    auswahlName: () => "Rundschnur 4 mm",
  };

  it("zählt Profile, Glas, Dichtungen und Teile mal Anzahl", () => {
    const { zeilen, offen } = anlageMengen(q);
    const m = Object.fromEntries(zeilen.map((z) => [z.was, z.menge]));
    expect(m).toEqual({
      "Laufprofil unten": 6000, // 3.000 m × 2
      "Laufprofil oben": 6000,
      "Glasrahmenprofil (GRP)": 11960, // 2 Scheiben × 2 × 1.495 m × 2
      Glas: 11920, // 2 × 1.49 m × 2.0 m = 5.96 m² × 2
      "Dichtung LP unten": 6000,
      Zusatzbauteil: 6000, // 3 Stk × 2
      Verschluss: 2000,
    });
    expect(zeilen.find((z) => z.was === "Zusatzbauteil")!.laengeJeStueck).toBe(2500);
    expect(offen).toEqual(["Rundschnur GRP «Rundschnur 4 mm» hat keinen Artikel."]);
  });

  it("meldet nicht gerechnetes Glas", () => {
    expect(anlageMengen({ ...q, glas: [{ paneele: null, offen: ["Ecke ohne Regel."] }] }).offen).toContain("Seite 1: Glas nicht gerechnet (Ecke ohne Regel.).");
  });
});
