import { describe, expect, it } from "vitest";
import { COVER_TEILARTEN, eigenschaftLesen, eigenschaftText } from ".";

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
