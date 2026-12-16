import { einheit, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { asc, eq } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "./artikel";

/**
 * Einheiten des Artikelstamms, vom Administrator verwaltet (Entscheid Burak 16.12.2026, offene Frage 14).
 * Grundeinheiten Stk, m, m², kg kommen mit der Migration. Einheiten werden deaktiviert statt gelöscht,
 * damit bestehende Artikel gültig bleiben.
 */

export interface EinheitZeile {
  kuerzel: string;
  bezeichnung: string;
  aktiv: boolean;
}

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, Einheiten zu verwalten." } as const;

export async function einheitenListe(db: Db, nurAktive = false): Promise<EinheitZeile[]> {
  return db
    .select({ kuerzel: einheit.kuerzel, bezeichnung: einheit.bezeichnung, aktiv: einheit.aktiv })
    .from(einheit)
    .where(nurAktive ? eq(einheit.aktiv, true) : undefined)
    .orderBy(asc(einheit.kuerzel));
}

export async function einheitAnlegen(db: Db, wer: Ausfuehrend, kuerzel: string, bezeichnung: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const k = kuerzel.trim();
  const b = bezeichnung.trim();
  if (!k || k.length > 10 || /\s/.test(k)) return { ok: false, fehler: "Kürzel: 1 bis 10 Zeichen ohne Leerzeichen." };
  if (!b) return { ok: false, fehler: "Bezeichnung fehlt." };
  return db.transaction(async (tx) => {
    const alle = await tx.select({ k: einheit.kuerzel }).from(einheit);
    if (alle.some((x) => x.k.toLowerCase() === k.toLowerCase())) return { ok: false, fehler: `Einheit ${k} gibt es schon.` } as const;
    await tx.insert(einheit).values({ kuerzel: k, bezeichnung: b });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "einheit_angelegt", objektTyp: "einheit", objektId: k, details: { bezeichnung: b } });
    return { ok: true, wert: null } as const;
  });
}

export async function einheitAktivSetzen(db: Db, wer: Ausfuehrend, kuerzel: string, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return KEINE_BERECHTIGUNG;
  return db.transaction(async (tx) => {
    const r = await tx.update(einheit).set({ aktiv }).where(eq(einheit.kuerzel, kuerzel)).returning({ k: einheit.kuerzel });
    if (r.length === 0) return { ok: false, fehler: "Einheit nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: aktiv ? "einheit_aktiviert" : "einheit_deaktiviert", objektTyp: "einheit", objektId: kuerzel });
    return { ok: true, wert: null } as const;
  });
}
