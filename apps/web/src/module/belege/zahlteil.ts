import { beleg, protokoll, zahlungsempfaenger, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { eq } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { anzeigename, kontaktLesen } from "../kontakte/kontakte";
import { BELEG_ART_NAMEN, belegLesen } from "./belege";
import { ibanBereinigen, istQrIban, qrInhalt, qrReferenz, strasseTrennen, type QrAdresse } from "./qr";

/** Belegarten, die einen QR-Zahlteil bekommen. */
const MIT_ZAHLTEIL = new Set<string>(["vorauszahlung", "akonto", "rechnung"]);

export interface ZahlungsempfaengerEingabe {
  name: string;
  strasse?: string | null;
  hausnummer?: string | null;
  plz: string;
  ort: string;
  land?: string | null;
  qrIban: string;
  telefon?: string | null;
  email?: string | null;
  webseite?: string | null;
}

export async function zahlungsempfaengerLesen(db: Db) {
  const [z] = await db.select().from(zahlungsempfaenger).where(eq(zahlungsempfaenger.id, 1)).limit(1);
  return z ?? null;
}

/** Nur Administrator (Einstellungen bearbeiten). Das Protokoll hält von der IBAN nur die letzten 4 Stellen fest. */
export async function zahlungsempfaengerSpeichern(db: Db, wer: Ausfuehrend, e: ZahlungsempfaengerEingabe): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return { ok: false, fehler: "Nur der Administrator kann die Kontodaten ändern." };
  const name = e.name.trim();
  const plz = e.plz.trim();
  const ort = e.ort.trim();
  const land = (e.land?.trim() || "CH").toUpperCase();
  const qrIbanWert = ibanBereinigen(e.qrIban);
  if (!name || !plz || !ort) return { ok: false, fehler: "Name, PLZ und Ort sind nötig." };
  if (!/^[A-Z]{2}$/.test(land)) return { ok: false, fehler: "Land als zweistelliger Code, z. B. CH." };
  const email = e.email?.trim() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, fehler: "Die E-Mail-Adresse ist ungültig." };
  if (!istQrIban(qrIbanWert)) return { ok: false, fehler: "Das ist keine gültige QR-IBAN (CH/LI, Institut 30000–31999, Prüfziffer)." };
  const werte = { name, strasse: e.strasse?.trim() || null, hausnummer: e.hausnummer?.trim() || null, plz, ort, land, qrIban: qrIbanWert, telefon: e.telefon?.trim() || null, email, webseite: e.webseite?.trim() || null };
  await db.transaction(async (tx) => {
    await tx
      .insert(zahlungsempfaenger)
      .values({ id: 1, ...werte, geaendertVon: wer.id })
      .onConflictDoUpdate({ target: zahlungsempfaenger.id, set: { ...werte, geaendertVon: wer.id, geaendertAm: new Date() } });
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "zahlungsempfaenger_gespeichert",
      objektTyp: "einstellung",
      objektId: "zahlungsempfaenger",
      details: { ...werte, qrIban: `…${qrIbanWert.slice(-4)}` },
    });
  });
  return { ok: true, wert: null };
}

export interface Zahlteil {
  inhalt: string;
  qrIban: string;
  referenz: string;
  betragRappen: number;
  empfaenger: QrAdresse;
  zahler: QrAdresse;
  mitteilung: string;
}

/**
 * Daten für den QR-Zahlteil eines abgeschlossenen Rechnungsbelegs. Gibt eine Meldung zurück, wenn etwas fehlt
 * (z. B. Kontodaten noch nicht erfasst), statt eine falsche QR-Rechnung zu erzeugen.
 */
export async function zahlteilLesen(db: Db, belegId: string): Promise<Zahlteil | { fehler: string } | null> {
  const b = await belegLesen(db, belegId, true);
  if (!b || !MIT_ZAHLTEIL.has(b.art) || b.status !== "abgeschlossen" || !b.total) return null;
  if (b.total.totalGerundet <= 0) return { fehler: "Kein Zahlteil: der Betrag ist null oder negativ (Gutschrift)." };
  const z = await zahlungsempfaengerLesen(db);
  if (!z) return { fehler: "Kontodaten für die QR-Rechnung fehlen: bitte unter Verwaltung › Zahlungsempfänger erfassen (Administrator)." };
  const k = await kontaktLesen(db, b.empfaengerId);
  if (!k) return { fehler: "Rechnungsempfänger nicht gefunden." };
  const getrennt = strasseTrennen(k.strasse);
  const zahler: QrAdresse = { name: anzeigename(k), ...getrennt, plz: k.plz ?? "", ort: k.ort ?? "", land: k.land };
  const empfaenger: QrAdresse = { name: z.name, strasse: z.strasse, hausnummer: z.hausnummer, plz: z.plz, ort: z.ort, land: z.land };
  const referenz = qrReferenz(b.nummer);
  const mitteilung = [`${BELEG_ART_NAMEN[b.art]} ${b.nummer}`, b.projekt ? `Projekt ${b.projekt.nummer}` : null].filter(Boolean).join(", ");
  const betragRappen = b.total.totalGerundet;
  const inhalt = qrInhalt({ qrIban: z.qrIban, empfaenger, betragRappen, zahler, referenz, mitteilung });
  if (typeof inhalt === "object") return inhalt;
  return { inhalt, qrIban: z.qrIban, referenz, betragRappen, empfaenger, zahler, mitteilung };
}

/** Für den Zahlungsabgleich später (Abacus/camt): Beleg zu einer QR-Referenz. */
export async function belegZuReferenz(db: Db, referenz: string): Promise<{ id: string; nummer: number } | null> {
  const r = referenz.replace(/\s/g, "");
  if (!/^\d{27}$/.test(r)) return null;
  const nummer = Number(r.slice(0, 26));
  if (!Number.isSafeInteger(nummer) || nummer <= 0 || qrReferenz(nummer) !== r) return null;
  const [b] = await db.select({ id: beleg.id, nummer: beleg.nummer }).from(beleg).where(eq(beleg.nummer, nummer)).limit(1);
  return b ?? null;
}
