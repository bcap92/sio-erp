import { describe, expect, it } from "vitest";
import { BILD_BREITE, BILD_HOEHE, bmpKodieren, brauchtMontagebild, montagebildDateiname, montagebildPixel } from "./montagebild";

const schwarzIn = (px: Uint8Array, x0: number, x1: number, y0: number, y1: number) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (px[y * BILD_BREITE + x] === 0) return true;
  return false;
};

describe("Montagebild (Ci40 XML Montage)", () => {
  it("BMP 950 × 2200, 32 Bit, unten beginnend (wie die Ci40-Dateien)", () => {
    const bmp = bmpKodieren(montagebildPixel({ breite: 6840, hoehe: 22340, bohrungen: [] }));
    const v = new DataView(bmp.buffer);
    expect([bmp[0], bmp[1]]).toEqual([0x42, 0x4d]);
    expect([v.getInt32(18, true), v.getInt32(22, true), v.getUint16(28, true)]).toEqual([BILD_BREITE, BILD_HOEHE, 32]);
    expect(v.getUint32(2, true)).toBe(54 + 950 * 2200 * 4);
  });

  it("Bohrung ab der Kante, zu der der Flügel schiebt (R2 1R: 75 ab rechts, 1000 ab unten)", () => {
    const s = { breite: 6840, hoehe: 22340, bohrungen: [{ nummer: "116", name: "Drehgriff", x: 750, z: 10000, kante: "rechts" as const }] };
    const { px } = montagebildPixel(s);
    // Massstab wie im Bild: Glas zwischen Rand links 90 / rechts 170, oben 70 / unten 230
    const f = Math.min((950 - 260) / 6840, (2200 - 300) / 22340);
    const x0 = 90 + (950 - 260 - 6840 * f) / 2;
    const bx = Math.round(x0 + (6840 - 750) * f);
    const by = Math.round(70 + (22340 - 10000) * f);
    expect(schwarzIn(px, bx - 1, bx + 1, by - 1, by + 1)).toBe(true);
    // gespiegelt (Kante links) liegt dort nichts
    const links = montagebildPixel({ ...s, bohrungen: [{ ...s.bohrungen[0]!, kante: "links" }] }).px;
    expect(schwarzIn(links, bx - 3, bx + 3, by - 3, by + 3)).toBe(false);
  });

  it("nur Scheiben mit Bohrungen bekommen ein Bild; Name wie Ci40", () => {
    expect(brauchtMontagebild({ breite: 1, hoehe: 1, bohrungen: [] })).toBe(false);
    expect(montagebildDateiname("2026-0001-00", 12)).toBe("2026-0001-00_12.bmp");
  });
});
