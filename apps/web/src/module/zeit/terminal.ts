import { badge, protokoll, terminal, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, sql } from "drizzle-orm";
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { gaengeFuerZeit, kalenderwoche } from "../planung/werkauftrag";
import { benutzerNamen, rollenVon } from "../verwaltung/benutzer";
import { auftragszeitenVon, gangStarten, gangStoppen } from "./auftragszeit";
import { tagVon, type Zustand } from "./berechnung";
import { darfZeitVerwalten, saldoBis, stempeln, zeitraumAuswerten, zustandHeute } from "./zeit";

/**
 * Stempeln am Badge-Terminal und an Tablets (ADR 0005: RFID-Badge + PIN, USB-Leser).
 * Ein Gerät wird vom Administrator in seinem Browser eingerichtet und bekommt einen geheimen Schlüssel (Cookie).
 * Die Person hält den Badge an den Leser und gibt ihre PIN ein; danach gilt für kurze Zeit ein signiertes Ticket,
 * mit dem sie stempeln (und am Tablet einen Arbeitsgang starten oder stoppen) kann. Es gelten dieselben Regeln wie
 * beim Stempeln im Browser.
 */

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const MAX_FEHLVERSUCHE = 5;
export const SPERRE_MINUTEN = 15;
export const TICKET_SEKUNDEN = 120;
const PIN = /^\d{4,8}$/;
const ID = /^[0-9a-f-]{36}$/i;
const FALSCH = "Badge oder PIN falsch.";

export type TerminalArt = "terminal" | "tablet";

/** Terminals einrichten und sperren: Administrator (Einstellungen). */
export function darfTerminalsVerwalten(rollen: Ausfuehrend["rollen"]): boolean {
  return darf(rollen, "einstellungen", "bearbeiten");
}

/** Badges und PINs zuteilen: Buchhaltung/Personal oder Administrator. */
export function darfBadgesVerwalten(rollen: Ausfuehrend["rollen"]): boolean {
  return darfZeitVerwalten(rollen) || darfTerminalsVerwalten(rollen);
}

function sha256(wert: string): string {
  return createHash("sha256").update(wert).digest("hex");
}

/** Badge-Nummer vereinheitlichen (Leser liefern je nach Einstellung Gross-/Kleinbuchstaben, Leerzeichen). */
export function badgeNormalisieren(roh: string): string {
  return roh.replace(/\s+/g, "").toUpperCase();
}

async function pinHash(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(pin, salt, 32);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}

async function pinPasst(pin: string, gespeichert: string): Promise<boolean> {
  const [salt, hash] = gespeichert.split(":");
  if (!salt || !hash) return false;
  const h = await scrypt(pin, Buffer.from(salt, "hex"), 32);
  const soll = Buffer.from(hash, "hex");
  return soll.length === h.length && timingSafeEqual(soll, h);
}

// ---------- Geräte ----------

export async function terminalAnlegen(db: Db, wer: Ausfuehrend, t: { bezeichnung: string; art: string }): Promise<Ergebnis<{ id: string; schluessel: string }>> {
  if (!darfTerminalsVerwalten(wer.rollen)) return { ok: false, fehler: "Nur der Administrator richtet Terminals ein." };
  const bezeichnung = t.bezeichnung.trim();
  if (!bezeichnung || bezeichnung.length > 80) return { ok: false, fehler: "Bezeichnung angeben (z. B. «Eingang» oder «Säge 1»)." };
  if (t.art !== "terminal" && t.art !== "tablet") return { ok: false, fehler: "Art wählen: Terminal oder Tablet." };
  const schluessel = randomBytes(32).toString("base64url");
  const [r] = await db.insert(terminal).values({ bezeichnung, art: t.art, schluesselHash: sha256(schluessel), angelegtVon: wer.id }).returning({ id: terminal.id });
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "terminal_angelegt", objektTyp: "terminal", objektId: r!.id, details: { bezeichnung, art: t.art } });
  return { ok: true, wert: { id: r!.id, schluessel } };
}

export async function terminalAktivSetzen(db: Db, wer: Ausfuehrend, id: string, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darfTerminalsVerwalten(wer.rollen)) return { ok: false, fehler: "Nur der Administrator verwaltet Terminals." };
  if (!ID.test(id)) return { ok: false, fehler: "Terminal nicht gefunden." };
  const r = await db.update(terminal).set({ aktiv }).where(eq(terminal.id, id)).returning({ id: terminal.id });
  if (r.length === 0) return { ok: false, fehler: "Terminal nicht gefunden." };
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: aktiv ? "terminal_aktiviert" : "terminal_gesperrt", objektTyp: "terminal", objektId: id });
  return { ok: true, wert: null };
}

export async function terminals(db: Db) {
  return db
    .select({ id: terminal.id, bezeichnung: terminal.bezeichnung, art: terminal.art, aktiv: terminal.aktiv, angelegtAm: terminal.angelegtAm, zuletztGesehen: terminal.zuletztGesehen })
    .from(terminal)
    .orderBy(asc(terminal.bezeichnung));
}

/** Gerät zum Schlüssel aus dem Cookie, nur wenn aktiv. Merkt sich, wann das Gerät zuletzt gesehen wurde. */
export async function terminalZumSchluessel(db: Db, schluessel: string | undefined, jetzt = new Date()): Promise<{ id: string; bezeichnung: string; art: TerminalArt } | null> {
  if (!schluessel || schluessel.length < 20 || schluessel.length > 100) return null;
  const [t] = await db
    .update(terminal)
    .set({ zuletztGesehen: jetzt })
    .where(and(eq(terminal.schluesselHash, sha256(schluessel)), eq(terminal.aktiv, true)))
    .returning({ id: terminal.id, bezeichnung: terminal.bezeichnung, art: terminal.art });
  return t ?? null;
}

// ---------- Badge und PIN ----------

export async function badgeSetzen(db: Db, wer: Ausfuehrend, e: { benutzerId: string; badge: string; pin: string }): Promise<Ergebnis<null>> {
  if (!darfBadgesVerwalten(wer.rollen)) return { ok: false, fehler: "Badges teilt die Personalabteilung oder der Administrator zu." };
  const nummer = badgeNormalisieren(e.badge);
  if (nummer.length < 4 || nummer.length > 64) return { ok: false, fehler: "Badge an den Leser halten oder Nummer eingeben." };
  if (!PIN.test(e.pin)) return { ok: false, fehler: "PIN mit 4 bis 8 Ziffern." };
  if (!(await benutzerNamen(db, [e.benutzerId])).has(e.benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  const hash = sha256(nummer);
  const [andere] = await db.select({ id: badge.benutzerId }).from(badge).where(eq(badge.badgeHash, hash));
  if (andere && andere.id !== e.benutzerId) return { ok: false, fehler: "Dieser Badge gehört schon einer anderen Person." };
  const werte = { badgeHash: hash, pinHash: await pinHash(e.pin), fehlversuche: 0, gesperrtBis: null, gesetztVon: wer.id, gesetztAm: new Date() };
  await db.transaction(async (tx) => {
    await tx.insert(badge).values({ benutzerId: e.benutzerId, ...werte }).onConflictDoUpdate({ target: badge.benutzerId, set: werte });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "badge_gesetzt", objektTyp: "benutzer", objektId: e.benutzerId });
  });
  return { ok: true, wert: null };
}

export async function badgeEntfernen(db: Db, wer: Ausfuehrend, benutzerId: string): Promise<Ergebnis<null>> {
  if (!darfBadgesVerwalten(wer.rollen)) return { ok: false, fehler: "Badges teilt die Personalabteilung oder der Administrator zu." };
  const r = await db.delete(badge).where(eq(badge.benutzerId, benutzerId)).returning({ id: badge.benutzerId });
  if (r.length === 0) return { ok: false, fehler: "Diese Person hat keinen Badge." };
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "badge_entfernt", objektTyp: "benutzer", objektId: benutzerId });
  return { ok: true, wert: null };
}

/** Eigene PIN ändern (mit der bisherigen PIN). */
export async function pinAendern(db: Db, wer: Ausfuehrend, alt: string, neu: string): Promise<Ergebnis<null>> {
  const [b] = await db.select().from(badge).where(eq(badge.benutzerId, wer.id));
  if (!b) return { ok: false, fehler: "Sie haben noch keinen Badge." };
  if (!PIN.test(neu)) return { ok: false, fehler: "Neue PIN mit 4 bis 8 Ziffern." };
  if (!(await pinPasst(alt, b.pinHash))) return { ok: false, fehler: "Bisherige PIN falsch." };
  await db.update(badge).set({ pinHash: await pinHash(neu) }).where(eq(badge.benutzerId, wer.id));
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "pin_geaendert", objektTyp: "benutzer", objektId: wer.id });
  return { ok: true, wert: null };
}

export async function badgeStatus(db: Db, benutzerId: string, jetzt = new Date()): Promise<{ gesetztAm: Date; gesperrt: boolean } | null> {
  const [b] = await db.select({ gesetztAm: badge.gesetztAm, gesperrtBis: badge.gesperrtBis }).from(badge).where(eq(badge.benutzerId, benutzerId));
  return b ? { gesetztAm: b.gesetztAm, gesperrt: !!b.gesperrtBis && b.gesperrtBis > jetzt } : null;
}

/**
 * Anmeldung am Gerät mit Badge und PIN. Falsche PINs zählen; nach 5 ist der Badge 15 Minuten gesperrt.
 * Die Meldung verrät nicht, ob der Badge bekannt ist.
 */
export async function badgeAnmelden(db: Db, roh: string, pin: string, jetzt = new Date()): Promise<Ergebnis<{ benutzerId: string }>> {
  const nummer = badgeNormalisieren(roh);
  if (!nummer || !PIN.test(pin)) return { ok: false, fehler: FALSCH };
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`badge:${nummer}`}))`);
    const [b] = await tx.select().from(badge).where(eq(badge.badgeHash, sha256(nummer)));
    if (!b) return { ok: false, fehler: FALSCH } as const;
    if (b.gesperrtBis && b.gesperrtBis > jetzt) return { ok: false, fehler: `Badge wegen falscher PIN gesperrt bis ${b.gesperrtBis.toLocaleTimeString("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" })}.` } as const;
    if (!(await pinPasst(pin, b.pinHash))) {
      const fehl = (b.gesperrtBis && b.gesperrtBis <= jetzt ? 0 : b.fehlversuche) + 1;
      const sperre = fehl >= MAX_FEHLVERSUCHE ? new Date(jetzt.getTime() + SPERRE_MINUTEN * 60000) : null;
      await tx.update(badge).set({ fehlversuche: sperre ? 0 : fehl, gesperrtBis: sperre }).where(eq(badge.benutzerId, b.benutzerId));
      if (sperre) await tx.insert(protokoll).values({ benutzerId: b.benutzerId, aktion: "badge_gesperrt", objektTyp: "benutzer", objektId: b.benutzerId });
      return { ok: false, fehler: sperre ? `Zu viele falsche PINs: Badge ${SPERRE_MINUTEN} Minuten gesperrt.` : FALSCH } as const;
    }
    if (b.fehlversuche > 0 || b.gesperrtBis) await tx.update(badge).set({ fehlversuche: 0, gesperrtBis: null }).where(eq(badge.benutzerId, b.benutzerId));
    return { ok: true, wert: { benutzerId: b.benutzerId } } as const;
  });
}

// ---------- Ticket (kurze Anmeldung am Gerät) ----------

/** Signiertes Ticket «Person an Gerät bis Zeitpunkt». */
export function ticketErstellen(geheimnis: string, benutzerId: string, terminalId: string, jetzt = new Date()): string {
  const daten = `${benutzerId}.${terminalId}.${Math.floor(jetzt.getTime() / 1000) + TICKET_SEKUNDEN}`;
  const sig = createHmac("sha256", geheimnis).update(daten).digest("base64url");
  return `${Buffer.from(daten).toString("base64url")}.${sig}`;
}

export function ticketPruefen(geheimnis: string, ticket: string, terminalId: string, jetzt = new Date()): string | null {
  const [teil, sig] = ticket.split(".");
  if (!teil || !sig) return null;
  const daten = Buffer.from(teil, "base64url").toString();
  const soll = createHmac("sha256", geheimnis).update(daten).digest();
  const ist = Buffer.from(sig, "base64url");
  if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return null;
  const [benutzerId, tid, bis] = daten.split(".");
  if (!benutzerId || tid !== terminalId || !bis || Number(bis) * 1000 < jetzt.getTime()) return null;
  return benutzerId;
}

// ---------- Ansicht und Aktionen am Gerät ----------

export interface TerminalPerson {
  name: string;
  zustand: Zustand;
  istHeute: number;
  saldo: number;
  laufend: string | null;
  gaenge: { id: string; gruppe: string; text: string }[];
}

export async function terminalPerson(db: Db, benutzerId: string, art: TerminalArt, jetzt = new Date()): Promise<TerminalPerson> {
  const heute = tagVon(jetzt);
  const [namen, zustand, [zeile], saldo, eintraege, gaenge] = await Promise.all([
    benutzerNamen(db, [benutzerId]),
    zustandHeute(db, benutzerId, jetzt),
    zeitraumAuswerten(db, benutzerId, heute, heute, jetzt),
    saldoBis(db, benutzerId, heute, jetzt),
    auftragszeitenVon(db, benutzerId, heute, heute, jetzt),
    art === "tablet" ? gaengeFuerZeit(db) : Promise.resolve([]),
  ]);
  const l = eintraege.find((e) => e.laeuft);
  return {
    name: namen.get(benutzerId) ?? "",
    zustand,
    istHeute: zeile?.ist ?? 0,
    saldo,
    laufend: l ? (l.gang ?? l.projekt) : null,
    gaenge: gaenge.map((g) => ({ id: g.id, gruppe: `WA ${g.abNummer}${g.planWoche ? ` · ${kalenderwoche(g.planWoche)}` : ""}`, text: `${g.produkt} · ${g.bezeichnung} (${g.arbeitsplatz})` })),
  };
}

export type TerminalAktion = "kommen" | "gehen" | "pause_beginn" | "pause_ende" | "gang_start" | "gang_stopp";

/** Aktion der am Gerät angemeldeten Person; Rechte und Regeln wie beim Stempeln im Browser. */
export async function terminalAktion(db: Db, benutzerId: string, art: TerminalArt, aktion: string, gangId: string | null, jetzt = new Date()): Promise<Ergebnis<string>> {
  const wer = { id: benutzerId, rollen: await rollenVon(db, benutzerId) };
  if (aktion === "gang_start" || aktion === "gang_stopp") {
    if (art !== "tablet") return { ok: false, fehler: "Arbeitsgänge am Tablet starten." };
    if (aktion === "gang_stopp") {
      const r = await gangStoppen(db, wer, jetzt);
      return r.ok ? { ok: true, wert: "Arbeitsgang gestoppt." } : r;
    }
    const r = await gangStarten(db, wer, gangId ?? "", jetzt);
    return r.ok ? { ok: true, wert: `Gestartet: ${r.wert.bezeichnung}` } : r;
  }
  const r = await stempeln(db, wer, aktion, art, jetzt);
  if (!r.ok) return r;
  const text: Record<string, string> = { kommen: "Willkommen", gehen: "Auf Wiedersehen", pause_beginn: "Gute Pause", pause_ende: "Pause beendet" };
  return { ok: true, wert: text[aktion] ?? "Gestempelt" };
}
