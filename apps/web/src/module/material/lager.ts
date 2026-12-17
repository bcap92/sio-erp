import { artikel, lagerbewegung, lagerplatz, protokoll, type Db } from "@sio/db";
import { darf, darfEntnahmeBuchen } from "@sio/rechte";
import { and, asc, desc, eq, ilike, or, sql, sum } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { benutzerNamen } from "../verwaltung/benutzer";

/**
 * Lagerbestand (Soll-Konzept Materialwirtschaft): Bestand = Summe der Lagerbewegungen je Artikel und Lagerplatz.
 * Lagereinheit: Stangenware (Lagerlänge gesetzt) in ganzen Stangen (Entscheid Burak 17.12.2026), sonst Artikeleinheit.
 * Zugang und Korrektur (Inventur): Material bearbeiten. Entnahme: zusätzlich Werkstatt und Montage.
 * Eine Entnahme darf den Bestand am Lagerplatz nicht unterschreiten.
 */

const UUID = /^[0-9a-f-]{36}$/i;

export interface Lagereinheit {
  stangen: boolean;
  /** Anzeige, z. B. «Stg» oder «m» */
  text: string;
}

export function lagereinheit(a: { einheit: string; lagerlaengeMm: number | null }): Lagereinheit {
  return a.lagerlaengeMm ? { stangen: true, text: "Stg" } : { stangen: false, text: a.einheit };
}

async function bestandAmPlatz(db: Db, artikelId: string, lagerplatzId: string): Promise<number> {
  const [r] = await db
    .select({ s: sum(lagerbewegung.mengeTausendstel) })
    .from(lagerbewegung)
    .where(and(eq(lagerbewegung.artikelId, artikelId), eq(lagerbewegung.lagerplatzId, lagerplatzId)));
  return Number(r?.s ?? 0);
}

export interface BuchungEingabe {
  artikelId: string;
  lagerplatzId: string;
  art: "zugang" | "entnahme";
  /** positive Menge in Tausendsteln der Lagereinheit */
  mengeTausendstel: number;
  werkauftragId?: string | null;
  bemerkung?: string | null;
}

async function pruefen(db: Db, artikelId: string, lagerplatzId: string, mengeTausendstel: number, nullErlaubt = false) {
  if (!UUID.test(artikelId) || !UUID.test(lagerplatzId)) return { fehler: "Artikel oder Lagerplatz nicht gefunden." };
  const [a] = await db.select({ einheit: artikel.einheit, lagerlaengeMm: artikel.lagerlaengeMm, nummer: artikel.nummer }).from(artikel).where(eq(artikel.id, artikelId)).for("update");
  if (!a) return { fehler: "Artikel nicht gefunden." };
  const [p] = await db.select({ aktiv: lagerplatz.aktiv, code: lagerplatz.code }).from(lagerplatz).where(eq(lagerplatz.id, lagerplatzId));
  if (!p) return { fehler: "Lagerplatz nicht gefunden." };
  if (!p.aktiv) return { fehler: "Der Lagerplatz ist deaktiviert." };
  const le = lagereinheit(a);
  if (!Number.isSafeInteger(mengeTausendstel) || mengeTausendstel < 0 || (!nullErlaubt && mengeTausendstel === 0)) return { fehler: "Menge muss grösser als 0 sein." };
  if (le.stangen && mengeTausendstel % 1000 !== 0) return { fehler: "Stangenware nur in ganzen Stangen buchen." };
  return { artikel: a, platz: p, le };
}

export async function lagerBuchen(db: Db, wer: Ausfuehrend, e: BuchungEingabe): Promise<Ergebnis<{ bestandTausendstel: number }>> {
  const recht = e.art === "zugang" ? darf(wer.rollen, "material", "bearbeiten") : darfEntnahmeBuchen(wer.rollen);
  if (!recht) return { ok: false, fehler: e.art === "zugang" ? "Keine Berechtigung, Zugänge zu buchen." : "Keine Berechtigung, Entnahmen zu buchen." };
  if (e.werkauftragId && !UUID.test(e.werkauftragId)) return { ok: false, fehler: "Werkauftrag nicht gefunden." };
  return db.transaction(async (tx) => {
    const g = await pruefen(tx as unknown as Db, e.artikelId, e.lagerplatzId, e.mengeTausendstel);
    if ("fehler" in g) return { ok: false, fehler: g.fehler! } as const;
    const vorher = await bestandAmPlatz(tx as unknown as Db, e.artikelId, e.lagerplatzId);
    const delta = e.art === "zugang" ? e.mengeTausendstel : -e.mengeTausendstel;
    if (vorher + delta < 0) {
      return { ok: false, fehler: `Am Lagerplatz ${g.platz.code} sind nur ${vorher / 1000} ${g.le.text} an Lager.` } as const;
    }
    await tx.insert(lagerbewegung).values({
      artikelId: e.artikelId,
      lagerplatzId: e.lagerplatzId,
      art: e.art,
      mengeTausendstel: delta,
      werkauftragId: e.werkauftragId || null,
      bemerkung: e.bemerkung?.trim() || null,
      benutzerId: wer.id,
    });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: `lager_${e.art}`, objektTyp: "artikel", objektId: e.artikelId, details: { lagerplatz: g.platz.code, menge: delta } });
    return { ok: true, wert: { bestandTausendstel: vorher + delta } } as const;
  });
}

/** Inventur: gezählten Ist-Bestand am Lagerplatz erfassen; gebucht wird die Differenz als Korrektur. */
export async function inventurBuchen(
  db: Db,
  wer: Ausfuehrend,
  e: { artikelId: string; lagerplatzId: string; istTausendstel: number; bemerkung?: string | null },
): Promise<Ergebnis<{ differenzTausendstel: number }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung, Korrekturen zu buchen." };
  return db.transaction(async (tx) => {
    const g = await pruefen(tx as unknown as Db, e.artikelId, e.lagerplatzId, e.istTausendstel, true);
    if ("fehler" in g) return { ok: false, fehler: g.fehler! } as const;
    const vorher = await bestandAmPlatz(tx as unknown as Db, e.artikelId, e.lagerplatzId);
    const diff = e.istTausendstel - vorher;
    if (diff !== 0) {
      await tx.insert(lagerbewegung).values({
        artikelId: e.artikelId,
        lagerplatzId: e.lagerplatzId,
        art: "korrektur",
        mengeTausendstel: diff,
        bemerkung: e.bemerkung?.trim() || "Inventur",
        benutzerId: wer.id,
      });
      await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "lager_korrektur", objektTyp: "artikel", objektId: e.artikelId, details: { lagerplatz: g.platz.code, vorher, ist: e.istTausendstel } });
    }
    return { ok: true, wert: { differenzTausendstel: diff } } as const;
  });
}

/** Bestand eines Artikels je Lagerplatz (nur Plätze mit Bestand ungleich 0). */
export async function bestandJeLagerplatz(db: Db, artikelId: string): Promise<{ lagerplatzId: string; code: string; mengeTausendstel: number }[]> {
  if (!UUID.test(artikelId)) return [];
  const r = await db
    .select({ lagerplatzId: lagerbewegung.lagerplatzId, code: lagerplatz.code, s: sum(lagerbewegung.mengeTausendstel) })
    .from(lagerbewegung)
    .innerJoin(lagerplatz, eq(lagerplatz.id, lagerbewegung.lagerplatzId))
    .where(eq(lagerbewegung.artikelId, artikelId))
    .groupBy(lagerbewegung.lagerplatzId, lagerplatz.code)
    .orderBy(asc(lagerplatz.code));
  return r.map((x) => ({ lagerplatzId: x.lagerplatzId, code: x.code, mengeTausendstel: Number(x.s ?? 0) })).filter((x) => x.mengeTausendstel !== 0);
}

export interface BestandZeile {
  id: string;
  nummer: string;
  bezeichnung: string;
  einheit: Lagereinheit;
  lagerplatz: string | null;
  bestandTausendstel: number;
  /** Mindestbestand in Tausendsteln der Lagereinheit; null = keiner */
  mindestTausendstel: number | null;
  unterMindest: boolean;
}

/** Bestandsliste aller aktiven, lagergeführten Artikel. */
export async function bestandsliste(db: Db, suche = "", nurUnterMindest = false): Promise<BestandZeile[]> {
  const s = suche.trim();
  const summen = db
    .select({ artikelId: lagerbewegung.artikelId, s: sql<string>`sum(${lagerbewegung.mengeTausendstel})`.as("s") })
    .from(lagerbewegung)
    .groupBy(lagerbewegung.artikelId)
    .as("summen");
  const r = await db
    .select({
      id: artikel.id,
      nummer: artikel.nummer,
      bezeichnung: artikel.bezeichnung,
      einheit: artikel.einheit,
      lagerlaengeMm: artikel.lagerlaengeMm,
      mindestbestand: artikel.mindestbestand,
      platz: lagerplatz.code,
      s: summen.s,
    })
    .from(artikel)
    .leftJoin(summen, eq(summen.artikelId, artikel.id))
    .leftJoin(lagerplatz, eq(lagerplatz.id, artikel.lagerplatzId))
    .where(
      and(
        eq(artikel.aktiv, true),
        eq(artikel.beschaffung, "lagergefuehrt"),
        s ? or(ilike(artikel.nummer, `%${s}%`), ilike(artikel.bezeichnung, `%${s}%`)) : undefined,
      ),
    )
    .orderBy(asc(artikel.nummer));
  const zeilen = r.map((x) => {
    const bestand = Number(x.s ?? 0);
    const mindest = x.mindestbestand === null ? null : x.mindestbestand * 1000;
    return {
      id: x.id,
      nummer: x.nummer,
      bezeichnung: x.bezeichnung,
      einheit: lagereinheit(x),
      lagerplatz: x.platz,
      bestandTausendstel: bestand,
      mindestTausendstel: mindest,
      unterMindest: mindest !== null && bestand < mindest,
    };
  });
  return nurUnterMindest ? zeilen.filter((z) => z.unterMindest) : zeilen;
}

export async function lagerbewegungen(db: Db, artikelId: string, limit = 50) {
  if (!UUID.test(artikelId)) return [];
  const r = await db
    .select({
      id: lagerbewegung.id,
      zeit: lagerbewegung.zeit,
      art: lagerbewegung.art,
      mengeTausendstel: lagerbewegung.mengeTausendstel,
      lagerplatz: lagerplatz.code,
      bemerkung: lagerbewegung.bemerkung,
      werkauftragId: lagerbewegung.werkauftragId,
      benutzerId: lagerbewegung.benutzerId,
    })
    .from(lagerbewegung)
    .innerJoin(lagerplatz, eq(lagerplatz.id, lagerbewegung.lagerplatzId))
    .where(eq(lagerbewegung.artikelId, artikelId))
    .orderBy(desc(lagerbewegung.zeit))
    .limit(limit);
  const namen = await benutzerNamen(db, [...new Set(r.map((x) => x.benutzerId).filter((x): x is string => x !== null))]);
  return r.map(({ benutzerId, ...x }) => ({ ...x, wer: benutzerId ? (namen.get(benutzerId) ?? null) : null }));
}
