import { artikel, artikelLieferant, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { istLieferant, kontaktNamen } from "../kontakte/kontakte";

/**
 * Lieferanten je Artikel: Bestellnummer, Einkaufspreis, Mindestmenge, Verpackungseinheit, Lieferzeit.
 * Grundlage für Bestellvorschläge. Lieferanten kommen aus dem Kontaktstamm (nur über dessen Funktionen).
 */

export interface LieferantEingabe {
  artikelId: string;
  lieferantId: string;
  bestellnummer?: string | null;
  preisRappen?: number | null;
  mindestmenge?: number | null;
  verpackungseinheit?: number | null;
  lieferzeitTage?: number | null;
  bevorzugt?: boolean;
}

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, den Artikelstamm zu bearbeiten." } as const;

function zahl(name: string, w: number | null | undefined, min: number): string | null {
  if (w === null || w === undefined) return null;
  return Number.isSafeInteger(w) && w >= min ? null : `${name}: ganze Zahl >= ${min} erwartet.`;
}

/** Legt die Zuordnung an oder aktualisiert sie. «bevorzugt» nimmt die Markierung anderen Lieferanten des Artikels weg. */
export async function lieferantZuordnen(db: Db, wer: Ausfuehrend, e: LieferantEingabe): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const fehler =
    zahl("Preis", e.preisRappen, 0) ??
    zahl("Mindestmenge", e.mindestmenge, 1) ??
    zahl("Verpackungseinheit", e.verpackungseinheit, 1) ??
    zahl("Lieferzeit", e.lieferzeitTage, 0);
  if (fehler) return { ok: false, fehler };
  if (!(await istLieferant(db, e.lieferantId))) return { ok: false, fehler: "Kontakt ist kein aktiver Lieferant." };
  const werte = {
    bestellnummer: e.bestellnummer?.trim() || null,
    preisRappen: e.preisRappen ?? null,
    mindestmenge: e.mindestmenge ?? null,
    verpackungseinheit: e.verpackungseinheit ?? null,
    lieferzeitTage: e.lieferzeitTage ?? null,
    bevorzugt: e.bevorzugt === true,
  };
  return db.transaction(async (tx) => {
    const a = await tx.select({ id: artikel.id }).from(artikel).where(eq(artikel.id, e.artikelId)).limit(1);
    if (a.length === 0) return { ok: false, fehler: "Artikel nicht gefunden." } as const;
    const [alt] = await tx
      .select()
      .from(artikelLieferant)
      .where(and(eq(artikelLieferant.artikelId, e.artikelId), eq(artikelLieferant.lieferantId, e.lieferantId)));
    if (werte.bevorzugt) await tx.update(artikelLieferant).set({ bevorzugt: false }).where(eq(artikelLieferant.artikelId, e.artikelId));
    await tx
      .insert(artikelLieferant)
      .values({ artikelId: e.artikelId, lieferantId: e.lieferantId, ...werte })
      .onConflictDoUpdate({ target: [artikelLieferant.artikelId, artikelLieferant.lieferantId], set: { ...werte, geaendertAm: new Date() } });
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: alt ? "artikel_lieferant_geaendert" : "artikel_lieferant_zugeordnet",
      objektTyp: "artikel",
      objektId: e.artikelId,
      details: { lieferantId: e.lieferantId, vorher: alt ? { ...alt, geaendertAm: undefined } : null, nachher: werte },
    });
    return { ok: true, wert: null } as const;
  });
}

export async function lieferantEntfernen(db: Db, wer: Ausfuehrend, artikelId: string, lieferantId: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "material", "bearbeiten")) return KEINE_BERECHTIGUNG;
  return db.transaction(async (tx) => {
    const r = await tx
      .delete(artikelLieferant)
      .where(and(eq(artikelLieferant.artikelId, artikelId), eq(artikelLieferant.lieferantId, lieferantId)))
      .returning({ id: artikelLieferant.id });
    if (r.length === 0) return { ok: false, fehler: "Zuordnung nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "artikel_lieferant_entfernt", objektTyp: "artikel", objektId: artikelId, details: { lieferantId } });
    return { ok: true, wert: null } as const;
  });
}

export interface LieferantZeile {
  lieferantId: string;
  lieferantNummer: number | null;
  lieferant: string;
  bestellnummer: string | null;
  /** null auch, wenn die Person keine Preise sehen darf */
  preisRappen: number | null;
  mindestmenge: number | null;
  verpackungseinheit: number | null;
  lieferzeitTage: number | null;
  bevorzugt: boolean;
}

/** Lieferanten eines Artikels, bevorzugter zuerst. Preise nur mitPreisen (darfPreiseSehen). */
export async function lieferantenZuArtikel(db: Db, artikelId: string, mitPreisen = false): Promise<LieferantZeile[]> {
  const zeilen = await db
    .select()
    .from(artikelLieferant)
    .where(eq(artikelLieferant.artikelId, artikelId))
    .orderBy(desc(artikelLieferant.bevorzugt), asc(artikelLieferant.lieferzeitTage));
  const namen = await kontaktNamen(db, zeilen.map((z) => z.lieferantId));
  return zeilen.map((z) => ({
    lieferantId: z.lieferantId,
    lieferantNummer: namen.get(z.lieferantId)?.nummer ?? null,
    lieferant: namen.get(z.lieferantId)?.name ?? "?",
    bestellnummer: z.bestellnummer,
    preisRappen: mitPreisen ? z.preisRappen : null,
    mindestmenge: z.mindestmenge,
    verpackungseinheit: z.verpackungseinheit,
    lieferzeitTage: z.lieferzeitTage,
    bevorzugt: z.bevorzugt,
  }));
}

