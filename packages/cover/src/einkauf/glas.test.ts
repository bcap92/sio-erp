import { describe, expect, it } from "vitest";
import { anlageGlas, anlageHoehen, type GlasRegeln } from "../anlage/glas";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import type { AnlageEingabe, PaneelEingabe } from "../anlage/index";
import { anlageScheiben, glasPositionen, type GlasEintrag, type VerschlussDaten } from "./glas";

const R: GlasRegeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12, glasRundung: 7, abzugElementHoehe: 80, abzugGlasHoehe: 350, grpFluegelWinkel: 950, grpFluegelUeberstand: 17, grpFluegelNachbarUeberstand: 3, grpEckeRueckmass: 43, grpSchnittTiefe: 235 };
const fest: PaneelEingabe = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const seite = (laenge: number, paneele: PaneelEingabe[]) => ({
  laenge, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele,
});
const VERSCHLUSS: Record<string, VerschlussDaten> = {
  dg: { name: "Drehgriff", bearbeitungen: [{ nummer: "101", x: "griff", xMass: null, z: "griff", zweiterFluegel: false }] },
  arcos: {
    name: "ARCOS",
    bearbeitungen: [
      { nummer: "128", x: "fest", xMass: 2200, z: "null", zweiterFluegel: true },
      { nummer: "129", x: "fest", xMass: 6000, z: "null", zweiterFluegel: false },
    ],
  },
};
const quelle = (a: AnlageEingabe) => ({
  eingabe: a,
  glas: anlageGlas(a, R),
  glasHoehe: anlageHoehen(a.hoehe, R).glas,
  glasRundung: 7,
  verschluss: (id: string) => VERSCHLUSS[id] ?? null,
  bearbeitungName: (n: string) => `Bohrung ${n}`,
});

describe("Glasbestellung", () => {
  // R2 V1: 9 Scheiben 707 × 2203 (Glas-XML), Flügel links mit Drehgriff
  const v1: AnlageEingabe = {
    hoehe: 22460,
    ausfuehrung: leereAusfuehrung(),
    seiten: [seite(63870, [{ bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen", verschluss: "dg", griffX: 600, griffZ: 10000 }, ...Array(8).fill(fest)])],
  };

  it("Scheiben mit Bestellmass und Bohrung am Griff", () => {
    const { scheiben, offen } = anlageScheiben(quelle(v1));
    expect(offen).toEqual([]);
    expect(scheiben).toHaveLength(9);
    expect(scheiben.every((s) => s.breite === 7070 && s.hoehe === 22030)).toBe(true);
    expect(scheiben[0]).toMatchObject({ name: "S1-P1", fluegel: true, verschluss: "Drehgriff", bohrungen: [{ nummer: "101", x: 600, z: 10000 }] });
    expect(scheiben[1]!.bohrungen).toEqual([]);
  });

  it("gleiche Scheiben werden eine Position, Bohrbilder trennen", () => {
    const { scheiben } = anlageScheiben(quelle(v1));
    const e: GlasEintrag[] = scheiben.map((scheibe) => ({ anlage: "A", glastyp: "ESG 10", glasstaerke: 100, waermebehandlung: "HST", scheibe }));
    const p = glasPositionen(e);
    expect(p.map((x) => [x.pos, x.scheiben.length, x.bohrungen.length])).toEqual([
      [1, 8, 0],
      [2, 1, 1],
    ]);
    expect(p[1]!.scheiben[0]).toMatchObject({ name: "S1-P1", verschluss: "Drehgriff" });
  });

  it("ARCOS: Zeile «2. Flügel» geht an den Nachbarn in Gegenrichtung der Schieberichtung", () => {
    const a: AnlageEingabe = { ...v1, seiten: [seite(63870, [{ bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen", verschluss: "arcos" }, ...Array(8).fill(fest)])] };
    const { scheiben, offen } = anlageScheiben(quelle(a));
    expect(offen).toEqual([]);
    expect(scheiben[0]!.bohrungen).toEqual([{ nummer: "129", name: "Bohrung 129", x: 6000, z: 0, kante: "links" }]);
    expect(scheiben[1]!.bohrungen).toEqual([{ nummer: "128", name: "Bohrung 128", x: 2200, z: 0, kante: "links" }]);
  });

  it("fehlende Griffposition wird gemeldet, Scheibe bleibt drin", () => {
    const a: AnlageEingabe = { ...v1, seiten: [seite(63870, [{ bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen", verschluss: "dg" }, ...Array(8).fill(fest)])] };
    const { scheiben, offen } = anlageScheiben(quelle(a));
    expect(scheiben[0]!.bohrungen[0]).toMatchObject({ x: null, z: null });
    expect(offen).toEqual(["S1-P1: Griff X/Z fehlt für Bohrung 101."]);
  });
});
