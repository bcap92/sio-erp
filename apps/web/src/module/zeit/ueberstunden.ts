import { protokoll, zeitkorrektur, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { benutzerNamen } from "../verwaltung/benutzer";
import { darfAbsenzFreigeben } from "./absenzen";
import { tagVon } from "./berechnung";
import { darfZeitVerwalten, gesperrterMonat, modelleVon, saldoBis, sperrText } from "./zeit";

/**
 * Überstunden und Saldobuchungen: Auszahlung beantragen (Person) mit Freigabe durch GL oder Buchhaltung/Personal;
 * Personal erfasst Auszahlungen und Korrekturen (z. B. Startsaldo aus der alten Zeiterfassung) direkt.
 * Kompensation läuft über die Absenzart «Kompensation».
 */

const ID = /^[0-9a-f-]{36}$/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Verfügbarer Saldo für eine Auszahlung: Saldo bis heute minus offene Auszahlungsanträge. */
export async function auszahlbar(db: Db, benutzerId: string, jetzt = new Date()): Promise<number> {
  const saldo = await saldoBis(db, benutzerId, tagVon(jetzt), jetzt);
  const [offen] = await db
    .select({ s: sql<number>`coalesce(sum(${zeitkorrektur.minuten}), 0)::int` })
    .from(zeitkorrektur)
    .where(and(eq(zeitkorrektur.benutzerId, benutzerId), eq(zeitkorrektur.art, "auszahlung"), eq(zeitkorrektur.status, "beantragt")));
  return saldo + Number(offen?.s ?? 0);
}

async function pruefenTag(db: Db, benutzerId: string, tag: string, jetzt: Date): Promise<string | null> {
  if (!DATUM.test(tag) || Number.isNaN(Date.parse(tag))) return "Ungültiges Datum.";
  if (tag > tagVon(jetzt)) return "Nur für heute oder vergangene Tage.";
  const modelle = await modelleVon(db, benutzerId);
  if (modelle.length === 0 || modelle[0]!.gueltigAb > tag) return "Vor dem ersten Arbeitszeitmodell gibt es keinen Saldo.";
  const sperre = await gesperrterMonat(db, benutzerId, tag, tag);
  return sperre ? sperrText(sperre) : null;
}

async function anlegen(db: Db, wer: Ausfuehrend, benutzerId: string, art: "auszahlung" | "korrektur", tag: string, minuten: number, grund: string, status: "beantragt" | "bewilligt", jetzt: Date): Promise<Ergebnis<{ id: string }>> {
  const g = grund.trim();
  if (!g) return { ok: false, fehler: "Grund bzw. Bemerkung angeben." };
  if (!Number.isInteger(minuten) || minuten === 0 || Math.abs(minuten) > 60000) return { ok: false, fehler: "Stunden ungleich 0 und höchstens 1000 eingeben." };
  const f = await pruefenTag(db, benutzerId, tag, jetzt);
  if (f) return { ok: false, fehler: f };
  if (art === "auszahlung") {
    const frei = await auszahlbar(db, benutzerId, jetzt);
    if (-minuten > frei) return { ok: false, fehler: `Auszahlung höher als das verfügbare Guthaben (${Math.floor(Math.max(0, frei) / 60)}:${String(Math.max(0, frei) % 60).padStart(2, "0")} h).` };
  }
  const [neu] = await db
    .insert(zeitkorrektur)
    .values({ benutzerId, art, tag, minuten, grund: g, status, erfasstVon: wer.id, ...(status === "bewilligt" ? { entschiedenVon: wer.id, entschiedenAm: jetzt } : {}) })
    .returning({ id: zeitkorrektur.id });
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: status === "beantragt" ? "auszahlung_beantragt" : `${art}_erfasst`, objektTyp: "zeitkorrektur", objektId: neu!.id, details: { fuer: benutzerId, tag, minuten, grund: g } });
  return { ok: true, wert: { id: neu!.id } };
}

/** Eigene Auszahlung von Überstunden beantragen (Stunden positiv eingegeben). */
export async function auszahlungBeantragen(db: Db, wer: Ausfuehrend, stundenMinuten: number, grund: string, jetzt = new Date()): Promise<Ergebnis<{ id: string }>> {
  if (!darf(wer.rollen, "zeit_eigene", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für die Zeiterfassung." };
  if (!Number.isInteger(stundenMinuten) || stundenMinuten <= 0) return { ok: false, fehler: "Stunden grösser als 0 eingeben." };
  return anlegen(db, wer, wer.id, "auszahlung", tagVon(jetzt), -stundenMinuten, grund, "beantragt", jetzt);
}

/** Personal: Auszahlung (Minuten positiv) oder Korrektur (plus/minus) direkt bewilligt erfassen. */
export async function saldobuchungErfassen(
  db: Db,
  wer: Ausfuehrend,
  e: { benutzerId: string; art: string; tag: string; minuten: number; grund: string },
  jetzt = new Date(),
): Promise<Ergebnis<{ id: string }>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  if (e.art !== "auszahlung" && e.art !== "korrektur") return { ok: false, fehler: "Art wählen." };
  if (!(await benutzerNamen(db, [e.benutzerId])).has(e.benutzerId)) return { ok: false, fehler: "Person nicht gefunden." };
  if (e.art === "auszahlung" && e.minuten <= 0) return { ok: false, fehler: "Auszahlung als positive Stunden eingeben." };
  return anlegen(db, wer, e.benutzerId, e.art, e.tag, e.art === "auszahlung" ? -e.minuten : e.minuten, e.grund, "bewilligt", jetzt);
}

async function laden(db: Db, id: string) {
  if (!ID.test(id)) return null;
  const [k] = await db.select().from(zeitkorrektur).where(eq(zeitkorrektur.id, id)).limit(1);
  return k ?? null;
}

export async function auszahlungEntscheiden(db: Db, wer: Ausfuehrend, id: string, bewilligen: boolean, grund: string, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!darfAbsenzFreigeben(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung zum Freigeben." };
  const g = grund.trim();
  if (!bewilligen && !g) return { ok: false, fehler: "Grund für die Ablehnung angeben." };
  const k = await laden(db, id);
  if (!k || k.status !== "beantragt") return { ok: false, fehler: "Der Antrag ist nicht mehr offen." };
  if (k.benutzerId === wer.id) return { ok: false, fehler: "Eigene Anträge gibt eine andere Person frei." };
  if (bewilligen) {
    const sperre = await gesperrterMonat(db, k.benutzerId, k.tag, k.tag);
    if (sperre) return { ok: false, fehler: sperrText(sperre) };
    // Guthaben ohne diesen Antrag prüfen
    if (-k.minuten > (await auszahlbar(db, k.benutzerId, jetzt)) - k.minuten) return { ok: false, fehler: "Das Guthaben reicht für diese Auszahlung nicht mehr." };
  }
  await db.transaction(async (tx) => {
    await tx.update(zeitkorrektur).set({ status: bewilligen ? "bewilligt" : "abgelehnt", entschiedenVon: wer.id, entschiedenAm: jetzt, entscheidGrund: g || null }).where(eq(zeitkorrektur.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: bewilligen ? "auszahlung_bewilligt" : "auszahlung_abgelehnt", objektTyp: "zeitkorrektur", objektId: id, details: { fuer: k.benutzerId, grund: g || null } });
  });
  return { ok: true, wert: null };
}

export async function saldobuchungZurueckziehen(db: Db, wer: Ausfuehrend, id: string): Promise<Ergebnis<null>> {
  const k = await laden(db, id);
  if (!k || k.benutzerId !== wer.id) return { ok: false, fehler: "Antrag nicht gefunden." };
  if (k.status !== "beantragt") return { ok: false, fehler: "Nur offene Anträge lassen sich zurückziehen." };
  await db.update(zeitkorrektur).set({ status: "zurueckgezogen" }).where(eq(zeitkorrektur.id, id));
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "auszahlung_zurueckgezogen", objektTyp: "zeitkorrektur", objektId: id });
  return { ok: true, wert: null };
}

export async function saldobuchungStornieren(db: Db, wer: Ausfuehrend, id: string, grund: string): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  const g = grund.trim();
  if (!g) return { ok: false, fehler: "Grund für das Stornieren angeben." };
  const k = await laden(db, id);
  if (!k || k.status !== "bewilligt") return { ok: false, fehler: "Nur bewilligte Buchungen lassen sich stornieren." };
  const sperre = await gesperrterMonat(db, k.benutzerId, k.tag, k.tag);
  if (sperre) return { ok: false, fehler: sperrText(sperre) };
  await db.update(zeitkorrektur).set({ status: "storniert", entscheidGrund: g }).where(eq(zeitkorrektur.id, id));
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "saldobuchung_storniert", objektTyp: "zeitkorrektur", objektId: id, details: { fuer: k.benutzerId, grund: g } });
  return { ok: true, wert: null };
}

/** Saldobuchungen einer Person im Jahr (alle Status), neueste zuerst. */
export async function saldobuchungenVon(db: Db, benutzerId: string, jahr: number) {
  return db
    .select()
    .from(zeitkorrektur)
    .where(and(eq(zeitkorrektur.benutzerId, benutzerId), gte(zeitkorrektur.tag, `${jahr}-01-01`), lte(zeitkorrektur.tag, `${jahr}-12-31`)))
    .orderBy(sql`${zeitkorrektur.tag} desc`, sql`${zeitkorrektur.erfasstAm} desc`);
}

/** Offene Auszahlungsanträge anderer Personen, mit Namen. */
export async function offeneAuszahlungen(db: Db, wer: Ausfuehrend) {
  if (!darfAbsenzFreigeben(wer.rollen)) return [];
  const liste = (await db.select().from(zeitkorrektur).where(eq(zeitkorrektur.status, "beantragt")).orderBy(asc(zeitkorrektur.erfasstAm))).filter((k) => k.benutzerId !== wer.id);
  const namen = await benutzerNamen(db, [...new Set(liste.map((k) => k.benutzerId))]);
  return Promise.all(liste.map(async (k) => ({ ...k, name: namen.get(k.benutzerId) ?? "?", saldo: await saldoBis(db, k.benutzerId, tagVon(new Date())) })));
}
