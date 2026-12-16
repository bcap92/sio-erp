/**
 * Swiss QR Code (QR-Rechnung) nach den Implementation Guidelines von SIX, Version 2.x.
 * SIO arbeitet mit QR-IBAN und QR-Referenz (Entscheid Burak 16.12.2026). Adressen nur strukturiert (Typ «S»).
 * Reine Funktionen ohne Datenbank; die Kontodaten erfasst der Administrator im System, nie im Code.
 */

const MOD10_TABELLE = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];

/** Prüfziffer Modulo 10 rekursiv (wie ESR/QR-Referenz). */
export function mod10Rekursiv(ziffern: string): number {
  if (!/^\d*$/.test(ziffern)) throw new Error("mod10Rekursiv: nur Ziffern");
  let uebertrag = 0;
  for (const z of ziffern) uebertrag = MOD10_TABELLE[(uebertrag + Number(z)) % 10]!;
  return (10 - uebertrag) % 10;
}

/** QR-Referenz (27 Ziffern) aus der Belegnummer: 26 Stellen mit führenden Nullen + Prüfziffer. */
export function qrReferenz(belegnummer: number): string {
  if (!Number.isSafeInteger(belegnummer) || belegnummer <= 0) throw new Error("qrReferenz: Belegnummer ungültig");
  const basis = String(belegnummer).padStart(26, "0");
  return basis + mod10Rekursiv(basis);
}

export function qrReferenzPruefen(ref: string): boolean {
  const r = ref.replace(/\s/g, "");
  return /^\d{27}$/.test(r) && !/^0+$/.test(r) && mod10Rekursiv(r.slice(0, 26)) === Number(r[26]);
}

/** «210000000003139471430009017» -> «21 00000 00003 13947 14300 09017» */
export function qrReferenzAnzeigen(ref: string): string {
  return `${ref.slice(0, 2)} ${ref.slice(2).replace(/(\d{5})(?=\d)/g, "$1 ")}`;
}

export function ibanBereinigen(iban: string): string {
  return iban.replace(/\s/g, "").toUpperCase();
}

/** IBAN-Prüfung (ISO 13616, Modulo 97), nur CH und LI (21 Stellen) wie für die QR-Rechnung verlangt. */
export function ibanPruefen(iban: string): boolean {
  const i = ibanBereinigen(iban);
  if (!/^(CH|LI)\d{2}[0-9A-Z]{17}$/.test(i)) return false;
  const umgestellt = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const z of umgestellt) rest = (rest * 10 + Number(z)) % 97;
  return rest === 1;
}

/** QR-IBAN: Institutsidentifikation (Stellen 5–9) zwischen 30000 und 31999. */
export function istQrIban(iban: string): boolean {
  const i = ibanBereinigen(iban);
  if (!ibanPruefen(i)) return false;
  const iid = Number(i.slice(4, 9));
  return iid >= 30000 && iid <= 31999;
}

export function ibanAnzeigen(iban: string): string {
  return ibanBereinigen(iban).replace(/(.{4})(?=.)/g, "$1 ");
}

export interface QrAdresse {
  name: string;
  strasse: string | null;
  hausnummer: string | null;
  plz: string;
  ort: string;
  /** ISO-Ländercode, z. B. CH */
  land: string;
}

/** «Industriestrasse 12a» -> Strasse und Hausnummer getrennt (strukturierte Adresse). */
export function strasseTrennen(eingabe: string | null): { strasse: string | null; hausnummer: string | null } {
  const t = (eingabe ?? "").trim();
  if (!t) return { strasse: null, hausnummer: null };
  const m = /^(.*\D)\s+(\d+\s?[a-zA-Z]?(?:[-/]\d+[a-zA-Z]?)?)$/.exec(t);
  return m ? { strasse: m[1]!.trim(), hausnummer: m[2]!.replace(/\s/g, "") } : { strasse: t, hausnummer: null };
}

export interface QrRechnung {
  qrIban: string;
  empfaenger: QrAdresse;
  /** Betrag in Rappen; Swiss QR erlaubt 0.01 bis 999 999 999.99 */
  betragRappen: number;
  zahler: QrAdresse | null;
  referenz: string;
  mitteilung: string;
}

function feld(w: string | null | undefined, max: number): string {
  // Zeilenumbrüche sind Feldtrenner und dürfen im Inhalt nicht vorkommen
  return (w ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}

function adresse(a: QrAdresse | null): string[] {
  if (!a) return ["", "", "", "", "", "", ""];
  return ["S", feld(a.name, 70), feld(a.strasse, 70), feld(a.hausnummer, 16), feld(a.plz, 16), feld(a.ort, 35), feld(a.land, 2).toUpperCase()];
}

export function betragText(rappen: number): string {
  return `${Math.floor(rappen / 100)}.${String(rappen % 100).padStart(2, "0")}`;
}

/** Prüft die Daten und liefert den Inhalt des Swiss QR Code (Zeilen mit LF getrennt) oder eine Fehlermeldung. */
export function qrInhalt(r: QrRechnung): string | { fehler: string } {
  if (!istQrIban(r.qrIban)) return { fehler: "Die hinterlegte IBAN ist keine gültige QR-IBAN." };
  if (!qrReferenzPruefen(r.referenz)) return { fehler: "QR-Referenz ungültig." };
  if (!Number.isSafeInteger(r.betragRappen) || r.betragRappen < 1 || r.betragRappen > 99999999999)
    return { fehler: "Betrag für die QR-Rechnung muss zwischen 0.01 und 999 999 999.99 liegen." };
  for (const a of [r.empfaenger, r.zahler]) {
    if (a && (!a.name.trim() || !a.plz.trim() || !a.ort.trim() || !/^[A-Za-z]{2}$/.test(a.land)))
      return { fehler: `Adresse von «${a.name || "?"}» unvollständig (Name, PLZ, Ort und Land nötig).` };
  }
  const zeilen = [
    "SPC",
    "0200",
    "1",
    ibanBereinigen(r.qrIban),
    ...adresse(r.empfaenger),
    ...adresse(null), // endgültiger Zahlungsempfänger: leer (reserviert)
    betragText(r.betragRappen),
    "CHF",
    ...adresse(r.zahler),
    "QRR",
    r.referenz,
    feld(r.mitteilung, 140),
    "EPD",
  ];
  return zeilen.join("\n");
}
