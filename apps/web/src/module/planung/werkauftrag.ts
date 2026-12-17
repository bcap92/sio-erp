import { arbeitsgang, arbeitsplan, arbeitsplatz, protokoll, werkauftrag, werkauftragGang, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { vorgabezeitSekunden } from "./stammdaten";

/**
 * Werkauftrag (Soll-Konzept «Werkauftrag und Planung»): entsteht aus der abgeschlossenen AB,
 * genau einer je AB (Entscheid Burak 17.12.2026). Für jede AB-Position, deren Artikel einen aktiven
 * Arbeitsplan hat, werden die Arbeitsgänge übernommen und die Vorgabezeit für die AB-Menge berechnet.
 * Positionen ohne Arbeitsplan (Zubehör, Montage-Pauschalen) erzeugen keine Arbeitsgänge.
 */

const UUID = /^[0-9a-f-]{36}$/i;

/** Was der Werkauftrag von der AB braucht; das Belegmodul liefert es (keine Abhängigkeit Planung -> Belege). */
export interface AbDaten {
  id: string;
  nummer: number;
  projektId: string;
  liefertermin: string | null;
  positionen: { pos: number; artikelId: string | null; text: string; mengeTausendstel: number }[];
}

export async function werkauftragAnlegen(db: Db, wer: Ausfuehrend, ab: AbDaten): Promise<Ergebnis<{ id: string; ohnePlan: number[] }>> {
  if (!darf(wer.rollen, "werkauftrag_planung", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Werkauftrag/Planung." };
  const artikelIds = [...new Set(ab.positionen.map((p) => p.artikelId).filter((x): x is string => x !== null))];
  const plaene = artikelIds.length
    ? await db
        .select({ planId: arbeitsplan.id, artikelId: arbeitsplan.artikelId })
        .from(arbeitsplan)
        .where(and(inArray(arbeitsplan.artikelId, artikelIds), eq(arbeitsplan.aktiv, true)))
    : [];
  const planJeArtikel = new Map(plaene.map((p) => [p.artikelId!, p.planId]));
  const gaenge = plaene.length
    ? await db.select().from(arbeitsgang).where(inArray(arbeitsgang.arbeitsplanId, plaene.map((p) => p.planId))).orderBy(asc(arbeitsgang.position))
    : [];

  return db.transaction(async (tx) => {
    const vorhanden = await tx.select({ id: werkauftrag.id }).from(werkauftrag).where(eq(werkauftrag.abBelegId, ab.id));
    if (vorhanden.length) return { ok: false, fehler: `Zur AB ${ab.nummer} gibt es schon einen Werkauftrag.` } as const;
    const [wa] = await tx
      .insert(werkauftrag)
      .values({ projektId: ab.projektId, abBelegId: ab.id, abNummer: ab.nummer, liefertermin: ab.liefertermin, erstelltVon: wer.id })
      .returning({ id: werkauftrag.id });
    const ohnePlan: number[] = [];
    const zeilen = [];
    for (const p of ab.positionen) {
      const planId = p.artikelId ? planJeArtikel.get(p.artikelId) : undefined;
      if (!planId) {
        ohnePlan.push(p.pos);
        continue;
      }
      for (const g of gaenge.filter((x) => x.arbeitsplanId === planId)) {
        zeilen.push({
          werkauftragId: wa!.id,
          abPos: p.pos,
          produkt: p.text,
          mengeTausendstel: p.mengeTausendstel,
          position: g.position,
          bezeichnung: g.bezeichnung,
          arbeitsplatzId: g.arbeitsplatzId,
          vorgabeSekunden: vorgabezeitSekunden(g, p.mengeTausendstel),
        });
      }
    }
    if (zeilen.length) await tx.insert(werkauftragGang).values(zeilen);
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "werkauftrag_angelegt",
      objektTyp: "werkauftrag",
      objektId: wa!.id,
      details: { ab: ab.nummer, arbeitsgaenge: zeilen.length, ohnePlan },
    });
    return { ok: true, wert: { id: wa!.id, ohnePlan } } as const;
  });
}

export async function werkauftragZuAb(db: Db, abBelegId: string): Promise<{ id: string } | null> {
  if (!UUID.test(abBelegId)) return null;
  const [w] = await db.select({ id: werkauftrag.id }).from(werkauftrag).where(eq(werkauftrag.abBelegId, abBelegId)).limit(1);
  return w ?? null;
}

export interface WerkauftragGangZeile {
  id: string;
  abPos: number;
  produkt: string;
  mengeTausendstel: number;
  position: number;
  bezeichnung: string;
  arbeitsplatzId: string;
  arbeitsplatz: string;
  vorgabeSekunden: number;
  start: string | null;
  ende: string | null;
}

export async function werkauftragLesen(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [w] = await db.select().from(werkauftrag).where(eq(werkauftrag.id, id)).limit(1);
  if (!w) return null;
  const gaenge: WerkauftragGangZeile[] = await db
    .select({
      id: werkauftragGang.id,
      abPos: werkauftragGang.abPos,
      produkt: werkauftragGang.produkt,
      mengeTausendstel: werkauftragGang.mengeTausendstel,
      position: werkauftragGang.position,
      bezeichnung: werkauftragGang.bezeichnung,
      arbeitsplatzId: werkauftragGang.arbeitsplatzId,
      arbeitsplatz: arbeitsplatz.kuerzel,
      vorgabeSekunden: werkauftragGang.vorgabeSekunden,
      start: werkauftragGang.start,
      ende: werkauftragGang.ende,
    })
    .from(werkauftragGang)
    .innerJoin(arbeitsplatz, eq(arbeitsplatz.id, werkauftragGang.arbeitsplatzId))
    .where(eq(werkauftragGang.werkauftragId, id))
    .orderBy(asc(werkauftragGang.abPos), asc(werkauftragGang.position));
  return { ...w, gaenge, vorgabeTotalSekunden: gaenge.reduce((s, g) => s + g.vorgabeSekunden, 0) };
}

export async function werkauftraegeListe(db: Db) {
  const liste = await db.select().from(werkauftrag).orderBy(desc(werkauftrag.abNummer));
  const summen = await db.select({ w: werkauftragGang.werkauftragId, s: werkauftragGang.vorgabeSekunden }).from(werkauftragGang);
  const total = new Map<string, number>();
  for (const z of summen) total.set(z.w, (total.get(z.w) ?? 0) + z.s);
  return liste.map((w) => ({ id: w.id, projektId: w.projektId, abBelegId: w.abBelegId, abNummer: w.abNummer, liefertermin: w.liefertermin, vorgabeTotalSekunden: total.get(w.id) ?? 0 }));
}

/** Sekunden als Stunden-Text mit einer Nachkommastelle, z. B. 5400 -> «1.5 h». */
export function stundenText(sekunden: number): string {
  return `${(Math.round(sekunden / 360) / 10).toFixed(1)} h`;
}
