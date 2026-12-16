/**
 * Belegberechnung ohne Gleitkomma (CLAUDE.md Regel 5): Beträge in Rappen, Mengen in Tausendsteln der Einheit,
 * Prozentsätze in Hundertstelprozent (810 = 8.10 %). Gerundet wird kaufmännisch (halbe Rappen weg von null).
 * Reihenfolge: Positionsbetrag (Menge × Preis − Positionsrabatt, je auf Rappen) → Zwischensumme → Rabatt Fachpartner
 * → abzüglich Anzahlungen (netto) → Netto → MWST → Total → Total auf 5 Rappen (Entscheid Burak 16.12.2026, Frage 24) mit ausgewiesener Rundungsdifferenz.
 */

/** a / b kaufmännisch gerundet (b > 0), nur mit Ganzzahlen. */
export function teileGerundet(a: number, b: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b <= 0) throw new Error("teileGerundet: Ganzzahlen, b > 0");
  const vorzeichen = a < 0 ? -1 : 1;
  const betrag = Math.abs(a);
  const q = Math.floor(betrag / b);
  const rest = betrag - q * b;
  return vorzeichen * (rest * 2 >= b ? q + 1 : q);
}

export interface PositionWerte {
  /** Menge in Tausendsteln der Einheit (2.5 m = 2500) */
  mengeTausendstel: number;
  einzelpreisRappen: number;
  /** Positionsrabatt in Hundertstelprozent, 0 = kein Rabatt */
  rabattBp: number;
  /** Abzug einer Anzahlung in der Schlussrechnung: zählt zum Total, aber nicht zur Basis des Belegrabatts */
  anzahlungBelegId?: string | null;
}

export function positionsbetrag(p: PositionWerte): number {
  const brutto = teileGerundet(p.mengeTausendstel * p.einzelpreisRappen, 1000);
  return brutto - teileGerundet(brutto * p.rabattBp, 10000);
}

export interface Belegtotal {
  zwischensumme: number;
  rabatt: number;
  /** Summe der abgezogenen Anzahlungen (netto, negativ) */
  anzahlungen: number;
  netto: number;
  mwst: number;
  total: number;
  rundung: number;
  totalGerundet: number;
}

export function belegtotal(positionen: PositionWerte[], rabattBp: number, mwstSatzBp: number): Belegtotal {
  for (const v of [rabattBp, mwstSatzBp]) if (!Number.isSafeInteger(v) || v < 0 || v > 10000) throw new Error("Satz ausserhalb 0 bis 100 %");
  const leistungen = positionen.filter((p) => !p.anzahlungBelegId);
  const abzuege = positionen.filter((p) => p.anzahlungBelegId);
  const zwischensumme = leistungen.reduce((s, p) => s + positionsbetrag(p), 0);
  const rabatt = teileGerundet(zwischensumme * rabattBp, 10000);
  const anzahlungen = abzuege.reduce((s, p) => s + positionsbetrag(p), 0);
  const netto = zwischensumme - rabatt + anzahlungen;
  const mwst = teileGerundet(netto * mwstSatzBp, 10000);
  const total = netto + mwst;
  const totalGerundet = teileGerundet(total, 5) * 5;
  return { zwischensumme, rabatt, anzahlungen, netto, mwst, total, rundung: totalGerundet - total, totalGerundet };
}

/** «2,5» -> 2500 Tausendstel; höchstens 3 Nachkommastellen. */
export function mengeLesen(eingabe: string): number | null {
  const t = eingabe.trim().replace(/'/g, "").replace(",", ".");
  const m = /^(-?)(\d{1,9})(?:\.(\d{1,3}))?$/.exec(t);
  if (!m) return null;
  const wert = Number(m[2]) * 1000 + Number((m[3] ?? "").padEnd(3, "0"));
  return m[1] === "-" ? -wert : wert;
}

/** 2500 -> «2.5» */
export function mengeText(tausendstel: number): string {
  const v = Math.abs(tausendstel);
  const nach = String(v % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${tausendstel < 0 ? "-" : ""}${Math.floor(v / 1000)}${nach ? `.${nach}` : ""}`;
}
