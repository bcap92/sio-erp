import { auftragszeit, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { gaengeFuerZeit } from "../planung/werkauftrag";
import { projekteKurz } from "../projekte/projekte";
import { tagVon } from "./berechnung";
import { darfZeitVerwalten, gesperrterMonat, sperrText, zustandHeute } from "./zeit";

/**
 * Auftragszeit: Start/Stopp je Arbeitsgang (Produktion) oder Stunden je Projekt nachtragen (Büro, Montage).
 * Höchstens ein laufender Arbeitsgang je Person; ein neuer Start stoppt den laufenden. Starten nur, wenn die
 * Person angemeldet (Kommen gestempelt) ist; Pause und Gehen stoppen den laufenden Gang (siehe stempeln).
 */

const ID = /^[0-9a-f-]{36}$/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

function minutenZwischen(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

async function laufend(db: Db, benutzerId: string) {
  const [r] = await db
    .select()
    .from(auftragszeit)
    .where(and(eq(auftragszeit.benutzerId, benutzerId), isNull(auftragszeit.ende), sql`${auftragszeit.start} is not null`, eq(auftragszeit.storniert, false)))
    .limit(1);
  return r ?? null;
}

/** Laufenden Arbeitsgang der Person stoppen (falls einer läuft). Wird auch beim Stempeln von Pause/Gehen aufgerufen. */
export async function laufendeStoppen(db: Db, benutzerId: string, jetzt: Date): Promise<boolean> {
  const l = await laufend(db, benutzerId);
  if (!l) return false;
  await db.update(auftragszeit).set({ ende: jetzt, minuten: minutenZwischen(l.start!, jetzt) }).where(eq(auftragszeit.id, l.id));
  return true;
}

/** Arbeitsgang starten (eigene Zeit). Akzeptiert die id des Arbeitsgangs (z. B. aus einem Barcode). */
export async function gangStarten(db: Db, wer: Ausfuehrend, gangId: string, jetzt = new Date()): Promise<Ergebnis<{ bezeichnung: string }>> {
  if (!darf(wer.rollen, "zeit_eigene", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für die Zeiterfassung." };
  const code = gangId.trim();
  if (!ID.test(code)) return { ok: false, fehler: "Arbeitsgang wählen oder Code scannen." };
  const [g] = await gaengeFuerZeit(db, [code]);
  if (!g) return { ok: false, fehler: "Arbeitsgang nicht gefunden." };
  if ((await zustandHeute(db, wer.id, jetzt)) !== "anwesend") return { ok: false, fehler: "Zuerst «Kommen» stempeln (bzw. Pause beenden)." };
  const sperre = await gesperrterMonat(db, wer.id, tagVon(jetzt), tagVon(jetzt));
  if (sperre) return { ok: false, fehler: sperrText(sperre) };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`auftrag:${wer.id}`}))`);
    const l = await laufend(t, wer.id);
    if (l?.werkauftragGangId === g.id) return { ok: false, fehler: "Dieser Arbeitsgang läuft schon." } as const;
    await laufendeStoppen(t, wer.id, jetzt);
    await tx.insert(auftragszeit).values({ benutzerId: wer.id, projektId: g.projektId, werkauftragGangId: g.id, tag: tagVon(jetzt), start: jetzt, erfasstVon: wer.id });
    return { ok: true, wert: { bezeichnung: `${g.abNummer} ${g.bezeichnung}` } } as const;
  });
}

export async function gangStoppen(db: Db, wer: Ausfuehrend, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!(await laufendeStoppen(db, wer.id, jetzt))) return { ok: false, fehler: "Es läuft kein Arbeitsgang." };
  return { ok: true, wert: null };
}

/**
 * Stunden je Projekt nachtragen: eigene (Tag heute oder früher) oder, mit Zeitverwaltung, für andere Personen.
 */
export async function stundenErfassen(
  db: Db,
  wer: Ausfuehrend,
  e: { benutzerId: string; projektId: string; tag: string; minuten: number; bemerkung?: string },
  jetzt = new Date(),
): Promise<Ergebnis<null>> {
  const fremd = e.benutzerId !== wer.id;
  if (fremd ? !darfZeitVerwalten(wer.rollen) : !darf(wer.rollen, "zeit_eigene", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für die Zeiterfassung." };
  if (!DATUM.test(e.tag) || Number.isNaN(Date.parse(e.tag))) return { ok: false, fehler: "Ungültiges Datum." };
  if (e.tag > tagVon(jetzt)) return { ok: false, fehler: "Stunden nur für heute oder vergangene Tage." };
  if (!Number.isInteger(e.minuten) || e.minuten < 1 || e.minuten > 1440) return { ok: false, fehler: "Dauer zwischen 0:01 und 24:00 Stunden." };
  if (!(await projekteKurz(db, [e.projektId])).has(e.projektId)) return { ok: false, fehler: "Projekt wählen." };
  const sperre = await gesperrterMonat(db, e.benutzerId, e.tag, e.tag);
  if (sperre) return { ok: false, fehler: sperrText(sperre) };
  await db.transaction(async (tx) => {
    const [neu] = await tx
      .insert(auftragszeit)
      .values({ benutzerId: e.benutzerId, projektId: e.projektId, tag: e.tag, minuten: e.minuten, bemerkung: e.bemerkung?.trim() || null, erfasstVon: wer.id })
      .returning({ id: auftragszeit.id });
    if (fremd) await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "auftragszeit_erfasst", objektTyp: "auftragszeit", objektId: neu!.id, details: { fuer: e.benutzerId, projektId: e.projektId, tag: e.tag, minuten: e.minuten } });
  });
  return { ok: true, wert: null };
}

/** Eintrag stornieren: eigene am selben Tag, sonst Zeitverwaltung (mit Grund). */
export async function auftragszeitStornieren(db: Db, wer: Ausfuehrend, id: string, grund: string, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!ID.test(id)) return { ok: false, fehler: "Eintrag nicht gefunden." };
  const g = grund.trim();
  return db.transaction(async (tx) => {
    const [a] = await tx.select().from(auftragszeit).where(eq(auftragszeit.id, id)).limit(1);
    if (!a || a.storniert) return { ok: false, fehler: "Eintrag nicht gefunden." } as const;
    const eigenHeute = a.benutzerId === wer.id && a.tag === tagVon(jetzt);
    if (!eigenHeute && !darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Nur am selben Tag selbst stornierbar; sonst die Personalabteilung." } as const;
    if (!eigenHeute && !g) return { ok: false, fehler: "Grund für das Stornieren angeben." } as const;
    const sperre = await gesperrterMonat(tx as unknown as Db, a.benutzerId, a.tag, a.tag);
    if (sperre) return { ok: false, fehler: sperrText(sperre) } as const;
    await tx.update(auftragszeit).set({ storniert: true, grund: g || "selbst storniert", ...(a.start && !a.ende ? { ende: jetzt, minuten: minutenZwischen(a.start, jetzt) } : {}) }).where(eq(auftragszeit.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "auftragszeit_storniert", objektTyp: "auftragszeit", objektId: id, details: { fuer: a.benutzerId, grund: g || null } });
    return { ok: true, wert: null } as const;
  });
}

export interface AuftragszeitZeile {
  id: string;
  tag: string;
  start: Date | null;
  ende: Date | null;
  minuten: number;
  laeuft: boolean;
  projekt: string;
  gang: string | null;
  bemerkung: string | null;
  storniert: boolean;
  grund: string | null;
}

/** Einträge einer Person im Zeitraum; laufende zählen bis «jetzt». */
export async function auftragszeitenVon(db: Db, benutzerId: string, von: string, bis: string, jetzt = new Date()): Promise<AuftragszeitZeile[]> {
  const z = await db
    .select()
    .from(auftragszeit)
    .where(and(eq(auftragszeit.benutzerId, benutzerId), gte(auftragszeit.tag, von), lte(auftragszeit.tag, bis)))
    .orderBy(asc(auftragszeit.tag), asc(auftragszeit.start), asc(auftragszeit.erfasstAm));
  const projekte = await projekteKurz(db, z.map((x) => x.projektId));
  const gaenge = new Map((await gaengeFuerZeit(db, z.map((x) => x.werkauftragGangId).filter((x): x is string => !!x))).map((g) => [g.id, g]));
  return z.map((x) => {
    const laeuft = !!x.start && !x.ende && !x.storniert;
    const p = projekte.get(x.projektId);
    const g = x.werkauftragGangId ? gaenge.get(x.werkauftragGangId) : undefined;
    return {
      id: x.id,
      tag: x.tag,
      start: x.start,
      ende: x.ende,
      minuten: laeuft ? minutenZwischen(x.start!, jetzt) : (x.minuten ?? 0),
      laeuft,
      projekt: p ? `${p.nummer} ${p.bezeichnung}` : "?",
      gang: g ? `WA ${g.abNummer} · ${g.produkt} · ${g.bezeichnung} (${g.arbeitsplatz})` : null,
      bemerkung: x.bemerkung,
      storniert: x.storniert,
      grund: x.grund,
    };
  });
}

/** Ist-Zeit je Arbeitsgang in Sekunden (nicht stornierte; laufende bis «jetzt»), für die Werkauftragsseite. */
export async function istJeGang(db: Db, gangIds: string[], jetzt = new Date()): Promise<Map<string, number>> {
  const g = gangIds.filter((i) => ID.test(i));
  if (g.length === 0) return new Map();
  const z = await db.select().from(auftragszeit).where(and(inArray(auftragszeit.werkauftragGangId, g), eq(auftragszeit.storniert, false)));
  const m = new Map<string, number>();
  for (const x of z) {
    const min = x.start && !x.ende ? minutenZwischen(x.start, jetzt) : (x.minuten ?? 0);
    m.set(x.werkauftragGangId!, (m.get(x.werkauftragGangId!) ?? 0) + min * 60);
  }
  return m;
}
