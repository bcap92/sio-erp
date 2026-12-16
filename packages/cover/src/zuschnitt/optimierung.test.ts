import { describe, expect, it } from "vitest";
import referenz from "./ci40-referenz.json";
import { zuschnittOptimieren, type ZuschnittStange } from "./optimierung";

type Kurz = { stange: number; teile: number[] };
const kurz = (l: ZuschnittStange[] | null | undefined): Kurz[] | null | undefined =>
  l === undefined ? undefined : l === null ? null : l.map((b) => ({ stange: b.stange, teile: b.teile.map((t) => t.laenge) }));
const gesamt = (l: { stange: number }[]) => l.reduce((s, b) => s + b.stange, 0);
const teileSortiert = (l: { teile: number[] }[]) => l.flatMap((b) => b.teile).sort((a, b) => a - b);

describe("Zuschnittoptimierung gegen Ci40-Referenzwerte", () => {
  for (const fall of referenz.faelle) {
    it(fall.name, () => {
      const ergebnis = zuschnittOptimieren(fall.stangen, fall.teile, { zeitlimitMs: 5_000 });
      const ci40 = fall.ci40 as Record<string, Kurz[] | null>;

      if (Object.keys(ci40).length === 0) {
        expect(ergebnis.loesungen).toEqual({});
        expect(ergebnis.empfehlung).toBeNull();
        return;
      }
      // Schranke und beste Länge: gleiche Stangen mit gleichen Teilen wie Ci40
      expect(kurz(ergebnis.loesungen.schranke)).toEqual(ci40.schranke);
      expect(kurz(ergebnis.loesungen.beste_laenge)).toEqual(ci40.beste_laenge);
      // Ci40 lieferte in keinem Fall eine Permutationslösung
      expect(ergebnis.loesungen.absolut_beste_laenge).toEqual(ci40.absolut_beste_laenge);

      // Empfehlung: kürzeste Gesamtlänge der Ci40-Lösungen, alle Teile genau einmal
      const ci40Loesungen = Object.values(ci40).filter((l): l is Kurz[] => Array.isArray(l));
      const kuerzeste = Math.min(...ci40Loesungen.map(gesamt));
      expect(ergebnis.empfehlung).not.toBeNull();
      expect(gesamt(ergebnis.empfehlung!)).toBe(kuerzeste);
      const erwarteteTeile = fall.teile.flatMap((t) => Array<number>(t.anzahl).fill(t.laenge)).sort((a, b) => a - b);
      expect(teileSortiert(kurz(ergebnis.empfehlung)!)).toEqual(erwarteteTeile);
    });
  }
});

describe("Zuschnittoptimierung – Grundregeln", () => {
  it("keine Stange ist überbelegt und Rest = Stange - belegt", () => {
    const e = zuschnittOptimieren([6000, 4500], [
      { id: "A", laenge: 1730, anzahl: 4 },
      { id: "B", laenge: 990, anzahl: 5 },
    ]);
    for (const l of Object.values(e.loesungen)) {
      for (const b of l ?? []) {
        expect(b.belegt).toBe(b.teile.reduce((s, t) => s + t.laenge, 0));
        expect(b.belegt).toBeLessThanOrEqual(b.stange);
        expect(b.rest).toBe(b.stange - b.belegt);
      }
    }
  });

  it("findet bei wenigen Teilen per Permutation die absolut kürzeste Lösung", () => {
    // 2 x 2500 + 2 x 1500 passen genau in 2 x 4000; First Fit braucht mehr
    const e = zuschnittOptimieren([4000], [
      { id: "A", laenge: 2500, anzahl: 2 },
      { id: "B", laenge: 1500, anzahl: 2 },
    ]);
    expect(gesamt(e.empfehlung!)).toBe(8000);
  });

  it("ohne Teile oder Stangen gibt es keine Lösung", () => {
    expect(zuschnittOptimieren([6000], []).empfehlung).toBeNull();
    expect(zuschnittOptimieren([], [{ id: "A", laenge: 100, anzahl: 1 }]).empfehlung).toBeNull();
  });

  it("verlangt ganze Millimeter", () => {
    expect(() => zuschnittOptimieren([6000], [{ id: "A", laenge: 12.5, anzahl: 1 }])).toThrow(RangeError);
  });
});
