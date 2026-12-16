import { describe, expect, it } from "vitest";
import { formatChf, mm, rappen } from "./einheiten";

describe("Einheiten", () => {
  it("akzeptiert ganze Millimeter", () => {
    expect(mm(2450)).toBe(2450);
  });

  it("lehnt Kommamasse und negative Masse ab", () => {
    expect(() => mm(12.5)).toThrow(RangeError);
    expect(() => mm(-1)).toThrow(RangeError);
  });

  it("lehnt Rappenbruchteile ab", () => {
    expect(() => rappen(10.5)).toThrow(RangeError);
  });

  it("formatiert CHF mit Schweizer Tausendertrennzeichen", () => {
    expect(formatChf(rappen(123456))).toBe("1'234.56");
    expect(formatChf(rappen(5))).toBe("0.05");
    expect(formatChf(rappen(-100000))).toBe("-1'000.00");
  });
});

describe("chfZuRappen", () => {
  it("liest übliche Schreibweisen", async () => {
    const { chfZuRappen } = await import("./einheiten");
    expect(chfZuRappen("12")).toBe(1200);
    expect(chfZuRappen("12.5")).toBe(1250);
    expect(chfZuRappen("1'234.05")).toBe(123405);
    expect(chfZuRappen("0,95")).toBe(95);
    expect(chfZuRappen("-3.10")).toBe(-310);
  });
  it("lehnt Unklares ab statt zu runden", async () => {
    const { chfZuRappen } = await import("./einheiten");
    for (const x of ["", "abc", "1.234", "12.505", "1.2.3"]) expect(() => chfZuRappen(x)).toThrow(RangeError);
  });
});
