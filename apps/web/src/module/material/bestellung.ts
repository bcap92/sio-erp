import { artikel, artikelLieferant, bestellPosition, bestellung, lagerbewegung, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { istLieferant, kontaktNamen } from "../kontakte/kontakte";
import { heute } from "./artikel";
import { lagerBuchen, lagereinheit, type Lagereinheit } from "./lager";

/**
 * Einkauf: Bestellvorschlag und Bestellungen an Lieferanten (Soll-Konzept Materialwirtschaft).
 * Entscheide Burak 17.12.2026: Vorschlag, sobald der verfügbare Bestand (Lager + offene Bestellungen) unter dem
 * Mindestbestand liegt; aufgefüllt wird bis zum Zielbestand, aufgerundet auf Mindestmenge und Verpackungseinheit
 * des Lieferanten; die Menge ist änderbar. Keine Bestellfreigabe (16.12.2026). Profile in ganzen Stangen.
 * Mindestmenge und VE beim Lieferanten gelten für Stangenware in Stangen (Entscheid Burak 17.12.2026, Frage 29).
 */

const UUID = /^[0-9a-f-]{36}$/i;
const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung für den Einkauf." } as const;

export type BestellStatus = "entwurf" | "bestellt" | "erledigt" | "storniert";
export const BESTELL_STATUS_NAMEN: Record<BestellStatus, string> = {
  entwurf: "Entwurf",
  bestellt: "Bestellt",
  erledigt: "Erledigt",
  storniert: "Storniert",
};

export interface MengeEingabe {
  /** Lagerbestand in Tausendsteln der Lagereinheit */
  bestandTausendstel: number;
  /** Noch nicht gelieferte Menge aus Entwürfen und offenen Bestellungen */
  offenTausendstel: number;
  /** Mindestbestand und Zielbestand in Lagereinheiten */
  mindestbestand: number | null;
  zielbestand: number | null;
  /** Mindestmenge und Verpackungseinheit des Lieferanten in Lagereinheiten */
  mindestmenge: number | null;
  verpackungseinheit: number | null;
}

export type MengeVorschlag =
  | { art: "genug" }
  | { art: "ohne_ziel" }
  | { art: "bestellen"; menge: number };

/**
 * Vorgeschlagene Bestellmenge in ganzen Lagereinheiten. Bestellt wird, wenn Bestand + offen < Mindestbestand;
 * Menge = Zielbestand − verfügbar, aufgerundet auf ganze Einheiten, mindestens die Mindestmenge, als Vielfaches der VE.
 */
export function bestellMenge(e: MengeEingabe): MengeVorschlag {
  if (e.mindestbestand === null) return { art: "genug" };
  const verfuegbar = e.bestandTausendstel + e.offenTausendstel;
  if (verfuegbar >= e.mindestbestand * 1000) return { art: "genug" };
  if (e.zielbestand === null) return { art: "ohne_ziel" };
  const fehlt = e.zielbestand * 1000 - verfuegbar;
  let menge = Math.max(1, Math.ceil(fehlt / 1000));
  if (e.mindestmenge && menge < e.mindestmenge) menge = e.mindestmenge;
  const ve = e.verpackungseinheit && e.verpackungseinheit > 0 ? e.verpackungseinheit : 1;
  menge = Math.ceil(menge / ve) * ve;
  return { art: "bestellen", menge };
}

/** Einkaufspreis je Lagereinheit: bei Stangenware in Metern Preis/m × Stangenlänge, sonst Preis je Einheit. */
export function preisJeLagereinheit(a: { einheit: string; lagerlaengeMm: number | null }, preisRappen: number | null): number | null {
  if (preisRappen === null) return null;
  if (!a.lagerlaengeMm) return preisRappen;
  if (a.einheit !== "m") return null;
  return Math.round((preisRappen * a.lagerlaengeMm) / 1000);
}

function ganz(name: string, w: number | null): string | null {
  if (w === null) return null;
  return Number.isSafeInteger(w) && w >= 0 ? null : `${name}: ganze Zahl >= 0 erwartet.`;
}

/** Mindest- und Zielbestand eines Artikels (Lagereinheiten). Zielbestand darf nicht unter dem Mindestbestand liegen. */
export async function lagerwerteSetzen(
  db: Db,
  wer: Ausfuehrend,
  artikelId: string,
  w: { mindestbestand: number | null; zielbestand: number | null },
): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!UUID.test(artikelId)) return { ok: false, fehler: "Artikel nicht gefunden." };
  const f = ganz("Mindestbestand", w.mindestbestand) ?? ganz("Zielbestand", w.zielbestand);
  if (f) return { ok: false, fehler: f };
  if (w.zielbestand !== null && w.mindestbestand !== null && w.zielbestand < w.mindestbestand) {
    return { ok: false, fehler: "Der Zielbestand darf nicht kleiner als der Mindestbestand sein." };
  }
  return db.transaction(async (tx) => {
    const [alt] = await tx.select({ m: artikel.mindestbestand, z: artikel.zielbestand }).from(artikel).where(eq(artikel.id, artikelId)).limit(1);
    if (!alt) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
    await tx.update(artikel).set({ mindestbestand: w.mindestbestand, zielbestand: w.zielbestand, geaendertAm: new Date() }).where(eq(artikel.id, artikelId));
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "lagerwerte_gesetzt",
      objektTyp: "artikel",
      objektId: artikelId,
      details: { vorher: { mindestbestand: alt.m, zielbestand: alt.z }, nachher: w },
    });
    return { ok: true, wert: null } as const;
  });
}

/** Noch offene Menge je Artikel aus Entwürfen und bestellten Bestellungen (bestellt − geliefert, nicht negativ). */
async function offeneMengen(db: Db, artikelIds?: string[]): Promise<Map<string, number>> {
  const r = await db
    .select({
      artikelId: bestellPosition.artikelId,
      offen: sql<string>`sum(greatest(${bestellPosition.mengeTausendstel} - ${bestellPosition.geliefertTausendstel}, 0))`,
    })
    .from(bestellPosition)
    .innerJoin(bestellung, eq(bestellung.id, bestellPosition.bestellungId))
    .where(and(inArray(bestellung.status, ["entwurf", "bestellt"]), artikelIds ? inArray(bestellPosition.artikelId, artikelIds) : undefined))
    .groupBy(bestellPosition.artikelId);
  return new Map(r.map((x) => [x.artikelId, Number(x.offen ?? 0)]));
}

export interface VorschlagZeile {
  artikelId: string;
  nummer: string;
  bezeichnung: string;
  einheit: Lagereinheit;
  bestandTausendstel: number;
  offenTausendstel: number;
  mindestbestand: number;
  zielbestand: number | null;
  /** Vorgeschlagene Menge in Lagereinheiten; null = Zielbestand fehlt */
  menge: number | null;
  lieferant: { id: string; name: string; bestellnummer: string | null; mindestmenge: number | null; verpackungseinheit: number | null; lieferzeitTage: number | null } | null;
  /** Mehrere Lieferanten, keiner bevorzugt */
  lieferantUnklar: boolean;
}

/**
 * Bestellvorschlag: lagergeführte, aktive Artikel mit Mindestbestand, deren verfügbarer Bestand darunter liegt.
 * Lieferant: der bevorzugte, sonst der einzige zugeordnete.
 */
export async function bestellvorschlag(db: Db): Promise<VorschlagZeile[]> {
  const kandidaten = await db
    .select({
      id: artikel.id,
      nummer: artikel.nummer,
      bezeichnung: artikel.bezeichnung,
      einheit: artikel.einheit,
      lagerlaengeMm: artikel.lagerlaengeMm,
      mindestbestand: artikel.mindestbestand,
      zielbestand: artikel.zielbestand,
    })
    .from(artikel)
    .where(and(eq(artikel.aktiv, true), eq(artikel.beschaffung, "lagergefuehrt"), sql`${artikel.mindestbestand} is not null`))
    .orderBy(asc(artikel.nummer));
  if (kandidaten.length === 0) return [];
  const ids = kandidaten.map((k) => k.id);
  const summen = await db
    .select({ artikelId: lagerbewegung.artikelId, s: sql<string>`sum(${lagerbewegung.mengeTausendstel})` })
    .from(lagerbewegung)
    .where(inArray(lagerbewegung.artikelId, ids))
    .groupBy(lagerbewegung.artikelId);
  const bestaende = new Map(summen.map((x) => [x.artikelId, Number(x.s ?? 0)]));
  const offen = await offeneMengen(db, ids);
  const zeilen = kandidaten
    .map((k) => {
      const bestand = bestaende.get(k.id) ?? 0;
      const o = offen.get(k.id) ?? 0;
      return { k, bestand, offen: o };
    })
    .filter(({ k, bestand, offen: o }) => bestand + o < (k.mindestbestand ?? 0) * 1000);
  if (zeilen.length === 0) return [];
  const zuordnungen = await db
    .select()
    .from(artikelLieferant)
    .where(inArray(artikelLieferant.artikelId, zeilen.map((z) => z.k.id)));
  const namen = await kontaktNamen(db, [...new Set(zuordnungen.map((z) => z.lieferantId))]);
  return zeilen.map(({ k, bestand, offen: o }) => {
    const eigene = zuordnungen.filter((z) => z.artikelId === k.id);
    const l = eigene.find((z) => z.bevorzugt) ?? (eigene.length === 1 ? eigene[0] : undefined);
    const v = bestellMenge({
      bestandTausendstel: bestand,
      offenTausendstel: o,
      mindestbestand: k.mindestbestand,
      zielbestand: k.zielbestand,
      mindestmenge: l?.mindestmenge ?? null,
      verpackungseinheit: l?.verpackungseinheit ?? null,
    });
    return {
      artikelId: k.id,
      nummer: k.nummer,
      bezeichnung: k.bezeichnung,
      einheit: lagereinheit(k),
      bestandTausendstel: bestand,
      offenTausendstel: o,
      mindestbestand: k.mindestbestand ?? 0,
      zielbestand: k.zielbestand,
      menge: v.art === "bestellen" ? v.menge : null,
      lieferant: l
        ? {
            id: l.lieferantId,
            name: namen.get(l.lieferantId)?.name ?? "",
            bestellnummer: l.bestellnummer,
            mindestmenge: l.mindestmenge,
            verpackungseinheit: l.verpackungseinheit,
            lieferzeitTage: l.lieferzeitTage,
          }
        : null,
      lieferantUnklar: !l && eigene.length > 1,
    };
  });
}

export interface PositionEingabe {
  artikelId: string;
  /** Menge in Tausendsteln der Lagereinheit */
  mengeTausendstel: number;
}

async function artikelFuerPosition(db: Db, lieferantId: string, artikelId: string) {
  const [a] = await db.select().from(artikel).where(eq(artikel.id, artikelId)).limit(1);
  if (!a) return null;
  const [l] = await db
    .select()
    .from(artikelLieferant)
    .where(and(eq(artikelLieferant.artikelId, artikelId), eq(artikelLieferant.lieferantId, lieferantId)))
    .limit(1);
  return { a, l: l ?? null };
}

function mengePruefen(menge: number, stangen: boolean): string | null {
  if (!Number.isSafeInteger(menge) || menge <= 0) return "Menge muss grösser als 0 sein.";
  if (stangen && menge % 1000 !== 0) return "Stangenware nur in ganzen Stangen bestellen.";
  return null;
}

/** Legt eine Bestellung (Entwurf) an einen Lieferanten an. Preis und Bestellnummer kommen aus der Artikel-Lieferant-Zuordnung. */
export async function bestellungAnlegen(
  db: Db,
  wer: Ausfuehrend,
  lieferantId: string,
  positionen: PositionEingabe[],
): Promise<Ergebnis<{ id: string; nummer: number }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!UUID.test(lieferantId) || !(await istLieferant(db, lieferantId))) return { ok: false, fehler: "Lieferant nicht gefunden (Kontakt mit Rolle Lieferant)." };
  if (positionen.length === 0) return { ok: false, fehler: "Keine Positionen gewählt." };
  if (new Set(positionen.map((p) => p.artikelId)).size !== positionen.length) return { ok: false, fehler: "Ein Artikel ist doppelt gewählt." };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const werte = [];
    for (const [i, p] of positionen.entries()) {
      if (!UUID.test(p.artikelId)) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
      const g = await artikelFuerPosition(t, lieferantId, p.artikelId);
      if (!g) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
      const f = mengePruefen(p.mengeTausendstel, !!g.a.lagerlaengeMm);
      if (f) return { ok: false, fehler: `${g.a.nummer}: ${f}` } as const;
      werte.push({
        pos: (i + 1) * 10,
        artikelId: p.artikelId,
        bestellnummer: g.l?.bestellnummer ?? null,
        mengeTausendstel: p.mengeTausendstel,
        preisRappen: preisJeLagereinheit(g.a, g.l?.preisRappen ?? null),
      });
    }
    const [neu] = await tx
      .insert(bestellung)
      .values({ lieferantId, datum: heute(), erstelltVon: wer.id })
      .returning({ id: bestellung.id, nummer: bestellung.nummer });
    await tx.insert(bestellPosition).values(werte.map((w) => ({ ...w, bestellungId: neu!.id })));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "bestellung_angelegt", objektTyp: "bestellung", objektId: neu!.id, details: { nummer: neu!.nummer, positionen: werte.length } });
    return { ok: true, wert: neu! } as const;
  });
}

async function entwurfSperren(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [b] = await db.select().from(bestellung).where(eq(bestellung.id, id)).for("update").limit(1);
  return b ?? null;
}

/** Menge einer Position im Entwurf ändern; Menge 0 entfernt die Position. */
export async function positionMengeSetzen(db: Db, wer: Ausfuehrend, positionId: string, mengeTausendstel: number): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!UUID.test(positionId)) return { ok: false, fehler: "Position nicht gefunden." };
  return db.transaction(async (tx) => {
    const [p] = await tx
      .select({ id: bestellPosition.id, bestellungId: bestellPosition.bestellungId, lagerlaengeMm: artikel.lagerlaengeMm })
      .from(bestellPosition)
      .innerJoin(artikel, eq(artikel.id, bestellPosition.artikelId))
      .where(eq(bestellPosition.id, positionId))
      .limit(1);
    if (!p) return { ok: false, fehler: "Position nicht gefunden." } as const;
    const b = await entwurfSperren(tx as unknown as Db, p.bestellungId);
    if (b?.status !== "entwurf") return { ok: false, fehler: "Nur Entwürfe können geändert werden." } as const;
    if (mengeTausendstel === 0) {
      await tx.delete(bestellPosition).where(eq(bestellPosition.id, positionId));
      return { ok: true, wert: null } as const;
    }
    const f = mengePruefen(mengeTausendstel, !!p.lagerlaengeMm);
    if (f) return { ok: false, fehler: f } as const;
    await tx.update(bestellPosition).set({ mengeTausendstel }).where(eq(bestellPosition.id, positionId));
    return { ok: true, wert: null } as const;
  });
}

/** Kopfdaten im Entwurf: gewünschter Liefertermin und Bemerkung. */
export async function bestellKopfAendern(db: Db, wer: Ausfuehrend, id: string, k: { liefertermin: string | null; bemerkung: string | null }): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (k.liefertermin && (!/^\d{4}-\d{2}-\d{2}$/.test(k.liefertermin) || Number.isNaN(Date.parse(k.liefertermin)))) return { ok: false, fehler: "Ungültiges Datum." };
  return db.transaction(async (tx) => {
    const b = await entwurfSperren(tx as unknown as Db, id);
    if (!b) return { ok: false, fehler: "Bestellung nicht gefunden." } as const;
    if (b.status !== "entwurf") return { ok: false, fehler: "Nur Entwürfe können geändert werden." } as const;
    await tx.update(bestellung).set({ liefertermin: k.liefertermin || null, bemerkung: k.bemerkung?.trim() || null }).where(eq(bestellung.id, id));
    return { ok: true, wert: null } as const;
  });
}

/** Status wechseln: Entwurf -> bestellt (mit mindestens einer Position); Entwurf oder bestellt ohne Lieferung -> storniert. */
export async function bestellStatusSetzen(db: Db, wer: Ausfuehrend, id: string, ziel: "bestellt" | "storniert"): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  return db.transaction(async (tx) => {
    const b = await entwurfSperren(tx as unknown as Db, id);
    if (!b) return { ok: false, fehler: "Bestellung nicht gefunden." } as const;
    const pos = await tx.select({ geliefert: bestellPosition.geliefertTausendstel }).from(bestellPosition).where(eq(bestellPosition.bestellungId, id));
    if (ziel === "bestellt") {
      if (b.status !== "entwurf") return { ok: false, fehler: "Die Bestellung ist kein Entwurf mehr." } as const;
      if (pos.length === 0) return { ok: false, fehler: "Die Bestellung hat keine Positionen." } as const;
      await tx.update(bestellung).set({ status: "bestellt", bestelltAm: new Date(), datum: heute() }).where(eq(bestellung.id, id));
    } else {
      if (b.status !== "entwurf" && b.status !== "bestellt") return { ok: false, fehler: "Diese Bestellung kann nicht storniert werden." } as const;
      if (pos.some((p) => p.geliefert > 0)) return { ok: false, fehler: "Es ist schon Ware eingegangen; Stornieren nicht möglich." } as const;
      await tx.update(bestellung).set({ status: "storniert" }).where(eq(bestellung.id, id));
    }
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: `bestellung_${ziel}`, objektTyp: "bestellung", objektId: id, details: { nummer: b.nummer } });
    return { ok: true, wert: null } as const;
  });
}

/**
 * Wareneingang zu einer Position: bucht den Zugang am Lagerplatz und zählt die gelieferte Menge hoch.
 * Mehrlieferung ist erlaubt (wird so gebucht, wie sie ankommt). Sind alle Positionen geliefert, ist die Bestellung erledigt.
 */
export async function wareneingangBuchen(
  db: Db,
  wer: Ausfuehrend,
  e: { positionId: string; lagerplatzId: string; mengeTausendstel: number; bemerkung?: string | null },
): Promise<Ergebnis<{ erledigt: boolean }>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!UUID.test(e.positionId)) return { ok: false, fehler: "Position nicht gefunden." };
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [p] = await tx.select().from(bestellPosition).where(eq(bestellPosition.id, e.positionId)).limit(1);
    if (!p) return { ok: false, fehler: "Position nicht gefunden." } as const;
    const b = await entwurfSperren(t, p.bestellungId);
    if (b?.status !== "bestellt") return { ok: false, fehler: "Wareneingang nur für bestellte, offene Bestellungen." } as const;
    const z = await lagerBuchen(t, wer, {
      artikelId: p.artikelId,
      lagerplatzId: e.lagerplatzId,
      art: "zugang",
      mengeTausendstel: e.mengeTausendstel,
      bemerkung: [`Bestellung ${b.nummer}`, e.bemerkung?.trim()].filter(Boolean).join(", "),
    });
    if (!z.ok) return z;
    await tx
      .update(bestellPosition)
      .set({ geliefertTausendstel: p.geliefertTausendstel + e.mengeTausendstel })
      .where(eq(bestellPosition.id, p.id));
    const alle = await tx.select({ m: bestellPosition.mengeTausendstel, g: bestellPosition.geliefertTausendstel }).from(bestellPosition).where(eq(bestellPosition.bestellungId, b.id));
    const erledigt = alle.every((x) => x.g >= x.m);
    if (erledigt) await tx.update(bestellung).set({ status: "erledigt" }).where(eq(bestellung.id, b.id));
    return { ok: true, wert: { erledigt } } as const;
  });
}

export async function bestellungLesen(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [b] = await db.select().from(bestellung).where(eq(bestellung.id, id)).limit(1);
  if (!b) return null;
  const positionen = await db
    .select({
      id: bestellPosition.id,
      pos: bestellPosition.pos,
      artikelId: bestellPosition.artikelId,
      nummer: artikel.nummer,
      bezeichnung: artikel.bezeichnung,
      einheit: artikel.einheit,
      lagerlaengeMm: artikel.lagerlaengeMm,
      bestellnummer: bestellPosition.bestellnummer,
      mengeTausendstel: bestellPosition.mengeTausendstel,
      geliefertTausendstel: bestellPosition.geliefertTausendstel,
      preisRappen: bestellPosition.preisRappen,
    })
    .from(bestellPosition)
    .innerJoin(artikel, eq(artikel.id, bestellPosition.artikelId))
    .where(eq(bestellPosition.bestellungId, id))
    .orderBy(asc(bestellPosition.pos));
  const name = (await kontaktNamen(db, [b.lieferantId])).get(b.lieferantId)?.name ?? "";
  return {
    ...b,
    lieferant: name,
    positionen: positionen.map((p) => ({ ...p, lagereinheit: lagereinheit(p) })),
  };
}

export async function bestellungenListe(db: Db, status?: BestellStatus) {
  const r = await db
    .select({
      id: bestellung.id,
      nummer: bestellung.nummer,
      status: bestellung.status,
      datum: bestellung.datum,
      liefertermin: bestellung.liefertermin,
      lieferantId: bestellung.lieferantId,
      positionen: sql<number>`(select count(*)::int from "bestell_position" p where p."bestellung_id" = "bestellung"."id")`,
    })
    .from(bestellung)
    .where(status ? eq(bestellung.status, status) : undefined)
    .orderBy(desc(bestellung.nummer))
    .limit(200);
  const namen = await kontaktNamen(db, [...new Set(r.map((x) => x.lieferantId))]);
  return r.map((x) => ({ ...x, lieferant: namen.get(x.lieferantId)?.name ?? "" }));
}
