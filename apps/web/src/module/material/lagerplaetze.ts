import { artikel, lagerplatz, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, ne } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";

/**
 * Lagerplätze im Hauptlager (Entscheid Burak 16.12.2026). Pflege durch wer Material bearbeiten darf.
 * Deaktivieren statt löschen, damit Buchungen ihren Platz behalten.
 */

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, Lagerplätze zu verwalten." } as const;
const UUID = /^[0-9a-f-]{36}$/i;

export interface LagerplatzZeile {
  id: string;
  code: string;
  bezeichnung: string | null;
  aktiv: boolean;
}

export async function lagerplaetzeListe(db: Db, nurAktive = false): Promise<LagerplatzZeile[]> {
  return db
    .select({ id: lagerplatz.id, code: lagerplatz.code, bezeichnung: lagerplatz.bezeichnung, aktiv: lagerplatz.aktiv })
    .from(lagerplatz)
    .where(nurAktive ? eq(lagerplatz.aktiv, true) : undefined)
    .orderBy(asc(lagerplatz.code));
}

export async function lagerplatzSpeichern(db: Db, wer: Ausfuehrend, e: { id?: string; code: string; bezeichnung: string }): Promise<Ergebnis<{ id: string }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const code = e.code.trim().toUpperCase();
  if (!code || code.length > 20 || /\s/.test(code)) return { ok: false, fehler: "Code: 1 bis 20 Zeichen ohne Leerzeichen." };
  if (e.id !== undefined && !UUID.test(e.id)) return { ok: false, fehler: "Lagerplatz nicht gefunden." };
  const bezeichnung = e.bezeichnung.trim() || null;
  return db.transaction(async (tx) => {
    const doppelt = await tx.select({ id: lagerplatz.id }).from(lagerplatz).where(e.id ? and(eq(lagerplatz.code, code), ne(lagerplatz.id, e.id)) : eq(lagerplatz.code, code));
    if (doppelt.length) return { ok: false, fehler: `Lagerplatz ${code} gibt es schon.` } as const;
    let id: string;
    if (e.id) {
      const r = await tx.update(lagerplatz).set({ code, bezeichnung }).where(eq(lagerplatz.id, e.id)).returning({ id: lagerplatz.id });
      if (!r[0]) return { ok: false, fehler: "Lagerplatz nicht gefunden." } as const;
      id = r[0].id;
    } else {
      id = (await tx.insert(lagerplatz).values({ code, bezeichnung }).returning({ id: lagerplatz.id }))[0]!.id;
    }
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: e.id ? "lagerplatz_geaendert" : "lagerplatz_angelegt", objektTyp: "lagerplatz", objektId: id, details: { code, bezeichnung } });
    return { ok: true, wert: { id } } as const;
  });
}

export async function lagerplatzAktivSetzen(db: Db, wer: Ausfuehrend, id: string, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!UUID.test(id)) return { ok: false, fehler: "Lagerplatz nicht gefunden." };
  return db.transaction(async (tx) => {
    const r = await tx.update(lagerplatz).set({ aktiv }).where(eq(lagerplatz.id, id)).returning({ id: lagerplatz.id });
    if (!r.length) return { ok: false, fehler: "Lagerplatz nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: aktiv ? "lagerplatz_aktiviert" : "lagerplatz_deaktiviert", objektTyp: "lagerplatz", objektId: id });
    return { ok: true, wert: null } as const;
  });
}

/** Üblichen Lagerplatz eines Artikels setzen (leer = keiner). */
export async function artikelLagerplatzSetzen(db: Db, wer: Ausfuehrend, artikelId: string, lagerplatzId: string | null): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung, Artikel zu ändern." };
  if (!UUID.test(artikelId) || (lagerplatzId !== null && !UUID.test(lagerplatzId))) return { ok: false, fehler: "Artikel oder Lagerplatz nicht gefunden." };
  return db.transaction(async (tx) => {
    if (lagerplatzId) {
      const [p] = await tx.select({ aktiv: lagerplatz.aktiv }).from(lagerplatz).where(eq(lagerplatz.id, lagerplatzId));
      if (!p) return { ok: false, fehler: "Lagerplatz nicht gefunden." } as const;
      if (!p.aktiv) return { ok: false, fehler: "Der Lagerplatz ist deaktiviert." } as const;
    }
    const r = await tx.update(artikel).set({ lagerplatzId, geaendertAm: new Date() }).where(eq(artikel.id, artikelId)).returning({ id: artikel.id });
    if (!r.length) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "artikel_lagerplatz_gesetzt", objektTyp: "artikel", objektId: artikelId, details: { lagerplatzId } });
    return { ok: true, wert: null } as const;
  });
}
