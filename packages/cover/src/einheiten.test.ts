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
