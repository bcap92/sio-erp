import { artikel, lagerbewegung, lagerplatz, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { inventurBuchen, lagereinheit, type Lagereinheit } from "./lager";

/**
 * Inventur: Zählliste je Lagerplatz (auf Papier oder am Bildschirm) und Erfassung der gezählten Mengen.
 * Auf die Liste kommen alle aktiven, lagergeführten Artikel, deren Standardplatz dieser Lagerplatz ist oder die dort
 * Bestand haben. Gebucht wird je gezählter Zeile die Differenz als Korrektur (wie bisher je Artikel).
 * Leere Zeilen gelten als nicht gezählt und bleiben unverändert.
 */

const UUID = /^[0-9a-f-]{36}$/i;

export interface ZaehlZeile {
  artikelId: string;
  lagerplatzId: string;
  platz: string;
  nummer: string;
  bezeichnung: string;
  einheit: Lagereinheit;
  /** Buchbestand in Tausendsteln der Lagereinheit */
  buchTausendstel: number;
}

/** Zählliste; ohne lagerplatzId für alle aktiven Lagerplätze. Sortiert nach Lagerplatz und Artikelnummer. */
export async function zaehlliste(db: Db, lagerplatzId: string | null): Promise<ZaehlZeile[]> {
  if (lagerplatzId && !UUID.test(lagerplatzId)) return [];
  const bestand = await db
    .select({ artikelId: lagerbewegung.artikelId, lagerplatzId: lagerbewegung.lagerplatzId, s: sql<string>`sum(${lagerbewegung.mengeTausendstel})` })
    .from(lagerbewegung)
    .where(lagerplatzId ? eq(lagerbewegung.lagerplatzId, lagerplatzId) : undefined)
    .groupBy(lagerbewegung.artikelId, lagerbewegung.lagerplatzId);
  const plaetze = await db
    .select({ id: lagerplatz.id, code: lagerplatz.code })
    .from(lagerplatz)
    .where(and(eq(lagerplatz.aktiv, true), lagerplatzId ? eq(lagerplatz.id, lagerplatzId) : undefined));
  const platzCode = new Map(plaetze.map((p) => [p.id, p.code]));
  const artikelListe = await db
    .select({ id: artikel.id, nummer: artikel.nummer, bezeichnung: artikel.bezeichnung, einheit: artikel.einheit, lagerlaengeMm: artikel.lagerlaengeMm, platzId: artikel.lagerplatzId })
    .from(artikel)
    .where(and(eq(artikel.aktiv, true), eq(artikel.beschaffung, "lagergefuehrt")))
    .orderBy(asc(artikel.nummer));
  const zeilen = new Map<string, ZaehlZeile>();
  const art = new Map(artikelListe.map((a) => [a.id, a]));
  const neu = (a: (typeof artikelListe)[number], pid: string, menge: number) => {
    const code = platzCode.get(pid);
    if (!code) return;
    const k = `${pid}:${a.id}`;
    const z = zeilen.get(k);
    if (z) z.buchTausendstel += menge;
    else zeilen.set(k, { artikelId: a.id, lagerplatzId: pid, platz: code, nummer: a.nummer, bezeichnung: a.bezeichnung, einheit: lagereinheit(a), buchTausendstel: menge });
  };
  for (const a of artikelListe) if (a.platzId) neu(a, a.platzId, 0);
  for (const b of bestand) {
    const a = art.get(b.artikelId);
    const m = Number(b.s ?? 0);
    if (a && m !== 0) neu(a, b.lagerplatzId, m);
  }
  return [...zeilen.values()].sort((x, y) => x.platz.localeCompare(y.platz, "de-CH") || x.nummer.localeCompare(y.nummer, "de-CH"));
}

export interface Zaehlung {
  artikelId: string;
  lagerplatzId: string;
  istTausendstel: number;
}

/**
 * Gezählte Mengen buchen: alles oder nichts. Ist eine Zeile ungültig (z. B. halbe Stange), wird keine gebucht.
 */
export async function zaehlungBuchen(db: Db, wer: Ausfuehrend, zaehlungen: Zaehlung[], bemerkung: string): Promise<Ergebnis<{ gezaehlt: number; differenzen: number }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung, Inventur zu buchen." };
  if (zaehlungen.length === 0) return { ok: false, fehler: "Keine gezählte Menge eingegeben." };
  const text = bemerkung.trim() || "Inventur";
  class Abbruch extends Error {}
  try {
    return await db.transaction(async (tx) => {
      let differenzen = 0;
      for (const z of zaehlungen) {
        const r = await inventurBuchen(tx as unknown as Db, wer, { ...z, bemerkung: text });
        if (!r.ok) {
          const [a] = await tx.select({ nummer: artikel.nummer }).from(artikel).where(eq(artikel.id, z.artikelId));
          throw new Abbruch(a ? `${a.nummer}: ${r.fehler}` : r.fehler);
        }
        if (r.wert.differenzTausendstel !== 0) differenzen++;
      }
      return { ok: true, wert: { gezaehlt: zaehlungen.length, differenzen } } as const;
    });
  } catch (e) {
    if (e instanceof Abbruch) return { ok: false, fehler: `${e.message} Es wurde nichts gebucht.` };
    throw e;
  }
}
