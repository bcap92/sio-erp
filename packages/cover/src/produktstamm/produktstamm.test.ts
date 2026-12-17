import { describe, expect, it } from "vitest";
import { CI40_TEILE, COVER_TEILARTEN, eigenschaftLesen, eigenschaftText } from ".";

describe("COVER-Produktstamm", () => {
  it("Schlüssel je Art eindeutig", () => {
    for (const t of COVER_TEILARTEN) expect(new Set(t.eigenschaften.map((e) => e.schluessel)).size).toBe(t.eigenschaften.length);
  });
  it("Masse auf 0,1 mm, Ganzzahlen sonst", () => {
    expect(eigenschaftLesen("mm", "25.9")).toBe(259);
    expect(eigenschaftLesen("mm", "8")).toBe(80);
    expect(eigenschaftLesen("mm", "-1,5")).toBe(-15);
    expect(eigenschaftLesen("mm", "1.25")).toBeNull();
    expect(eigenschaftLesen("grad", "45")).toBe(450);
    expect(eigenschaftLesen("g_m", "1250")).toBe(1250);
    expect(eigenschaftLesen("zahl", "2.5")).toBeNull();
    expect(eigenschaftText("mm", 259)).toBe("25.9");
    expect(eigenschaftText("mm", 80)).toBe("8");
    expect(eigenschaftText("mm", -15)).toBe("-1.5");
  });
});

describe("Ci40-Teile", () => {
  it("nur Eigenschaften aus dem Katalog, Ganzzahlen, Nummern eindeutig", () => {
    expect(CI40_TEILE.length).toBeGreaterThan(0);
    expect(new Set(CI40_TEILE.map((t) => t.nummer)).size).toBe(CI40_TEILE.length);
    for (const t of CI40_TEILE) {
      const erlaubt = new Set(COVER_TEILARTEN.find((a) => a.art === t.art)!.eigenschaften.map((e) => e.schluessel));
      for (const [k, v] of Object.entries(t.eigenschaften)) {
        expect(erlaubt.has(k), `${t.nummer} ${k}`).toBe(true);
        expect(Number.isSafeInteger(v)).toBe(true);
      }
      for (const k of Object.keys(t.ungenau ?? {})) expect(t.eigenschaften[k]).toBeUndefined();
    }
  });
  it("Referenzwerte aus dem Export (LPB2 unten, GRP 2 für 10 mm, Klarglas 10 mm)", () => {
    const lp = CI40_TEILE.find((t) => t.nummer === "100003")!;
    expect(lp).toMatchObject({ art: "laufprofil", lage: "unten", lagerlaengeMm: 6600 });
    expect(lp.eigenschaften).toMatchObject({ breite: 410, hoehe: 580 });
    const grp = CI40_TEILE.find((t) => t.nummer === "40860-10")!;
    expect(grp.eigenschaften).toMatchObject({ abstand_hinten: 31, abstand_mitte_glas_innen: 54 }); // Entscheid 17.12.: 0,1 mm reicht
    expect(CI40_TEILE.find((t) => t.bezeichnung === "Klarglas 10 mm")!.eigenschaften.glasstaerke).toBe(100);
    expect(CI40_TEILE.some((t) => t.bezeichnung.includes("+"))).toBe(false);
  });
});
