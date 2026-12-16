/**
 * Grundregel (CLAUDE.md, Regel 5): Masse werden als ganze Millimeter geführt,
 * Geldbeträge als ganze Rappen. So entstehen keine Rundungsfehler aus Gleitkommazahlen.
 */
export type Millimeter = number & { readonly __einheit: "mm" };
export type Rappen = number & { readonly __einheit: "Rp" };

export function mm(wert: number): Millimeter {
  if (!Number.isSafeInteger(wert) || wert < 0) {
    throw new RangeError(`Ungültiges Mass: ${wert} (erwartet: ganze Millimeter >= 0)`);
  }
  return wert as Millimeter;
}

export function rappen(wert: number): Rappen {
  if (!Number.isSafeInteger(wert)) {
    throw new RangeError(`Ungültiger Betrag: ${wert} (erwartet: ganze Rappen)`);
  }
  return wert as Rappen;
}

/** Formatiert Rappen als CHF-Betrag, z. B. 123456 -> "1'234.56". */
export function formatChf(betrag: Rappen): string {
  const negativ = betrag < 0;
  const abs = Math.abs(betrag);
  const franken = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  const rp = (abs % 100).toString().padStart(2, "0");
  return `${negativ ? "-" : ""}${franken}.${rp}`;
}
