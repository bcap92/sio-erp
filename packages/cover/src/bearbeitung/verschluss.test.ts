import { describe, expect, it } from "vitest";
import { CI40_BEARBEITUNGSARTEN } from "./index";
import { CI40_VERSCHLUSS_VORLAGEN, verschlussBearbeitungenPruefen } from "./verschluss";

describe("Bohrbilder je Verschluss (Glas)", () => {
  const glas = new Set(CI40_BEARBEITUNGSARTEN.filter((b) => b.ziel === "glas").map((b) => b.nummer));

  it("Ci40-Vorlagen: nur Zeilen am Glas (8 Verschlüsse, 12 Zeilen), alle gültig", () => {
    expect(CI40_VERSCHLUSS_VORLAGEN).toHaveLength(8);
    expect(CI40_VERSCHLUSS_VORLAGEN.reduce((n, v) => n + v.bearbeitungen.length, 0)).toBe(12);
    for (const v of CI40_VERSCHLUSS_VORLAGEN) expect(verschlussBearbeitungenPruefen(v.bearbeitungen, glas), v.name).toMatchObject({ ok: true });
  });

  it("ARCOS: Bohrbild am 2. Flügel (festes Mass 22) und am Öffnungsflügel (60), Z an Griffhöhe", () => {
    const arcos = CI40_VERSCHLUSS_VORLAGEN.find((v) => v.ci40Id === 2)!;
    expect(arcos.name).toMatch(/ARCOS/);
    expect(arcos.bearbeitungen).toEqual([
      { nummer: "128", x: "fest", xMass: 220, z: "griff", zweiterFluegel: true },
      { nummer: "129", x: "fest", xMass: 600, z: "griff", zweiterFluegel: false },
    ]);
  });

  it("nur Bearbeitungsarten am Glas; prüft Lagen und festes Mass", () => {
    const r = verschlussBearbeitungenPruefen([{ nummer: "3", x: "ausschnitt", z: "x" }, { nummer: "116", x: "fest", xMass: 30000, z: "griff" }], glas);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toHaveLength(4);
    expect(verschlussBearbeitungenPruefen("x", glas).ok).toBe(false);
    expect(verschlussBearbeitungenPruefen([{ nummer: "116", x: "griff", z: "griff" }], glas)).toEqual({
      ok: true,
      liste: [{ nummer: "116", x: "griff", xMass: null, z: "griff", zweiterFluegel: false }],
    });
  });
});
