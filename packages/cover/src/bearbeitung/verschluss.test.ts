import { describe, expect, it } from "vitest";
import { CI40_BEARBEITUNGSARTEN } from "./index";
import { CI40_VERSCHLUSS_VORLAGEN, verschlussBearbeitungenPruefen } from "./verschluss";

describe("Bearbeitungen je Verschluss", () => {
  const nummern = new Set(CI40_BEARBEITUNGSARTEN.map((b) => b.nummer));

  it("Ci40-Vorlagen: 15 Verschlüsse, 105 Zeilen, alle Bearbeitungsarten im Stamm und gültig", () => {
    expect(CI40_VERSCHLUSS_VORLAGEN).toHaveLength(15);
    expect(CI40_VERSCHLUSS_VORLAGEN.reduce((n, v) => n + v.bearbeitungen.length, 0)).toBe(105);
    for (const v of CI40_VERSCHLUSS_VORLAGEN) expect(verschlussBearbeitungenPruefen(v.bearbeitungen, nummern), v.name).toMatchObject({ ok: true });
  });

  it("ARCOS: Bohrbild am 2. Flügel unten (festes Mass 22) und am Öffnungsflügel oben (60), Z an Griffhöhe", () => {
    const arcos = CI40_VERSCHLUSS_VORLAGEN.find((v) => v.ci40Id === 2)!;
    expect(arcos.name).toMatch(/ARCOS/);
    expect(arcos.bearbeitungen.filter((b) => b.x === "fest")).toEqual([
      { nummer: "128", x: "fest", xMass: 220, z: "griff", zweiterFluegel: true, lage: "unten", nurLpUnten: null },
      { nummer: "129", x: "fest", xMass: 600, z: "griff", zweiterFluegel: false, lage: "oben", nurLpUnten: null },
    ]);
  });

  it("prüft Nummer, Lagen, festes Mass und Bedingung", () => {
    const r = verschlussBearbeitungenPruefen(
      [{ nummer: "999", x: "fest", xMass: 30000, z: "x", lage: "mitte", nurLpUnten: "schwebend" }],
      nummern,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toHaveLength(5);
    expect(verschlussBearbeitungenPruefen("x", nummern).ok).toBe(false);
    expect(verschlussBearbeitungenPruefen([{ nummer: "3", x: "ausschnitt", z: "null", lage: "oben", nurLpUnten: "" }], nummern)).toEqual({
      ok: true,
      liste: [{ nummer: "3", x: "ausschnitt", xMass: null, z: "null", zweiterFluegel: false, lage: "oben", nurLpUnten: null }],
    });
  });
});
