import { CI40_TEILE, teilArt, type CoverTeilArt } from "@sio/cover";
import { artikel, coverSystem, coverSystemGlas, coverTeil, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { asc, eq, inArray } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { artikelAnlegen, artikelKurz } from "../material/artikel";

/**
 * COVER-Produktstamm (Etappe C1): technische Eigenschaften je Artikel (Glastyp, Glasleiste, Laufprofil) und
 * COVER-Systeme. Pflege mit dem Recht «Material bearbeiten» (wie der Artikelstamm).
 */

const UUID = /^[0-9a-f-]{36}$/i;
const KEIN_RECHT = { ok: false, fehler: "Keine Berechtigung für den COVER-Produktstamm." } as const;

export function darfProduktstammBearbeiten(rollen: Ausfuehrend["rollen"]): boolean {
  return darf(rollen, "material", "bearbeiten");
}

export interface CoverTeilDaten {
  art: CoverTeilArt;
  eigenschaften: Record<string, number>;
  /** Kurzname für Maschinen (z. B. ALP2), nur Laufprofile */
  kurzname: string | null;
}

export async function coverTeilLesen(db: Db, artikelId: string): Promise<CoverTeilDaten | null> {
  if (!UUID.test(artikelId)) return null;
  const [t] = await db.select({ art: coverTeil.art, eigenschaften: coverTeil.eigenschaften, kurzname: coverTeil.kurzname }).from(coverTeil).where(eq(coverTeil.artikelId, artikelId));
  return t ?? null;
}

/**
 * Technische Eigenschaften eines Artikels setzen. Nur Schlüssel aus dem Katalog der Art; leere Werte fehlen
 * einfach (keine Standardwerte). Art null = Artikel ist kein COVER-Teil mehr (nur wenn kein System ihn braucht).
 */
export async function coverTeilSetzen(db: Db, wer: Ausfuehrend, artikelId: string, art: string | null, werte: Record<string, number>, kurzname?: string | null): Promise<Ergebnis<null>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  if (!(await artikelKurz(db, [artikelId])).has(artikelId)) return { ok: false, fehler: "Artikel nicht gefunden." };
  const bisher = await coverTeilLesen(db, artikelId);
  if (bisher && bisher.art !== art && (await systemeMitTeil(db, artikelId)).length > 0) {
    return { ok: false, fehler: `Der Artikel wird in COVER-Systemen verwendet (${(await systemeMitTeil(db, artikelId)).join(", ")}). Zuerst dort ersetzen.` };
  }
  if (art === null) {
    if (bisher) {
      await db.delete(coverTeil).where(eq(coverTeil.artikelId, artikelId));
      await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_teil_entfernt", objektTyp: "artikel", objektId: artikelId });
    }
    return { ok: true, wert: null };
  }
  const def = teilArt(art);
  if (!def) return { ok: false, fehler: "Unbekannte Art." };
  const erlaubt = new Set(def.eigenschaften.map((e) => e.schluessel));
  for (const [k, v] of Object.entries(werte)) {
    if (!erlaubt.has(k)) return { ok: false, fehler: `Eigenschaft «${k}» gehört nicht zu ${def.name}.` };
    if (!Number.isSafeInteger(v)) return { ok: false, fehler: `Ungültiger Wert bei «${k}».` };
  }
  const kurz = kurzname === undefined ? (bisher?.kurzname ?? null) : kurzname?.trim() || null;
  if (kurz !== null && (def.art !== "laufprofil" || !/^[A-Za-z0-9+._-]{1,20}$/.test(kurz))) return { ok: false, fehler: def.art !== "laufprofil" ? "Kurzname nur bei Laufprofilen." : "Kurzname: höchstens 20 Zeichen, nur Buchstaben, Ziffern und + . _ -." };
  const daten = { art: def.art, eigenschaften: werte, kurzname: kurz, geaendertVon: wer.id, geaendertAm: new Date() };
  await db.transaction(async (tx) => {
    await tx.insert(coverTeil).values({ artikelId, ...daten }).onConflictDoUpdate({ target: coverTeil.artikelId, set: daten });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_teil_gesetzt", objektTyp: "artikel", objektId: artikelId, details: { art: def.art, eigenschaften: werte, kurzname: kurz } });
  });
  return { ok: true, wert: null };
}

async function systemeMitTeil(db: Db, artikelId: string): Promise<string[]> {
  const alle = await db.select().from(coverSystem);
  const glas = await db.select({ systemId: coverSystemGlas.systemId }).from(coverSystemGlas).where(eq(coverSystemGlas.glastypId, artikelId));
  const ids = new Set(glas.map((g) => g.systemId));
  return alle.filter((s) => s.glasleisteId === artikelId || s.laufprofilUntenId === artikelId || s.laufprofilObenId === artikelId || s.laufprofilOben2Id === artikelId || ids.has(s.id)).map((s) => s.name);
}

export interface TeilAuswahl {
  artikelId: string;
  nummer: string;
  bezeichnung: string;
}

/** Aktive Artikel einer Teilart (für die Auswahl im System). */
export async function teileDerArt(db: Db, art: CoverTeilArt): Promise<TeilAuswahl[]> {
  const t = await db.select({ artikelId: coverTeil.artikelId }).from(coverTeil).where(eq(coverTeil.art, art));
  const kurz = await artikelKurz(db, t.map((x) => x.artikelId));
  return t
    .filter((x) => kurz.get(x.artikelId)?.aktiv)
    .map((x) => ({ artikelId: x.artikelId, nummer: kurz.get(x.artikelId)!.nummer, bezeichnung: kurz.get(x.artikelId)!.bezeichnung }))
    .sort((a, b) => a.nummer.localeCompare(b.nummer, "de-CH", { numeric: true }));
}

// ---------- Systeme ----------

export interface SystemEingabe {
  id?: string;
  name: string;
  glasleisteId: string;
  laufprofilUntenId: string;
  laufprofilObenId: string;
  /** zweites Profil oben (z. B. AMP2 neben ALP2); leer = keins */
  laufprofilOben2Id?: string | null;
  glastypIds: string[];
  aktiv: boolean;
}

async function artPruefen(db: Db, id: string, art: CoverTeilArt): Promise<boolean> {
  const t = await coverTeilLesen(db, id);
  return t?.art === art;
}

export async function systemSpeichern(db: Db, wer: Ausfuehrend, e: SystemEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  const name = e.name.trim();
  if (!name || name.length > 80) return { ok: false, fehler: "Name angeben (z. B. «COVER 2.0»)." };
  if (!(await artPruefen(db, e.glasleisteId, "glasleiste"))) return { ok: false, fehler: "Glasleistenprofil wählen." };
  if (!(await artPruefen(db, e.laufprofilUntenId, "laufprofil"))) return { ok: false, fehler: "Laufprofil unten wählen." };
  if (!(await artPruefen(db, e.laufprofilObenId, "laufprofil"))) return { ok: false, fehler: "Laufprofil oben wählen." };
  const oben2 = e.laufprofilOben2Id || null;
  if (oben2 && (oben2 === e.laufprofilObenId || !(await artPruefen(db, oben2, "laufprofil")))) return { ok: false, fehler: "Zweites Laufprofil oben: ein anderes Laufprofil wählen oder leer lassen." };
  const glas = [...new Set(e.glastypIds)];
  if (glas.length === 0) return { ok: false, fehler: "Mindestens einen Glastyp wählen." };
  for (const g of glas) if (!(await artPruefen(db, g, "glastyp"))) return { ok: false, fehler: "Ungültiger Glastyp." };
  if (e.id && !UUID.test(e.id)) return { ok: false, fehler: "System nicht gefunden." };
  const [gleich] = await db.select({ id: coverSystem.id }).from(coverSystem).where(eq(coverSystem.name, name));
  if (gleich && gleich.id !== e.id) return { ok: false, fehler: "Ein System mit diesem Namen gibt es schon." };
  const werte = { name, glasleisteId: e.glasleisteId, laufprofilUntenId: e.laufprofilUntenId, laufprofilObenId: e.laufprofilObenId, laufprofilOben2Id: oben2, aktiv: e.aktiv, geaendertVon: wer.id, geaendertAm: new Date() };
  return db.transaction(async (tx) => {
    let id = e.id;
    if (id) {
      const r = await tx.update(coverSystem).set(werte).where(eq(coverSystem.id, id)).returning({ id: coverSystem.id });
      if (r.length === 0) return { ok: false, fehler: "System nicht gefunden." } as const;
      await tx.delete(coverSystemGlas).where(eq(coverSystemGlas.systemId, id));
    } else {
      const [r] = await tx.insert(coverSystem).values(werte).returning({ id: coverSystem.id });
      id = r!.id;
    }
    await tx.insert(coverSystemGlas).values(glas.map((g) => ({ systemId: id!, glastypId: g })));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: e.id ? "cover_system_geaendert" : "cover_system_angelegt", objektTyp: "cover_system", objektId: id, details: { ...werte, geaendertAm: undefined, glas } });
    return { ok: true, wert: { id: id! } } as const;
  });
}

export interface SystemZeile {
  id: string;
  name: string;
  aktiv: boolean;
  glasleiste: TeilAuswahl;
  laufprofilUnten: TeilAuswahl;
  laufprofilOben: TeilAuswahl;
  laufprofilOben2: TeilAuswahl | null;
  glastypen: TeilAuswahl[];
}

export async function systeme(db: Db): Promise<SystemZeile[]> {
  const s = await db.select().from(coverSystem).orderBy(asc(coverSystem.name));
  if (s.length === 0) return [];
  const glas = await db.select().from(coverSystemGlas).where(inArray(coverSystemGlas.systemId, s.map((x) => x.id)));
  const ids = [...new Set([...s.flatMap((x) => [x.glasleisteId, x.laufprofilUntenId, x.laufprofilObenId, ...(x.laufprofilOben2Id ? [x.laufprofilOben2Id] : [])]), ...glas.map((g) => g.glastypId)])];
  const kurz = await artikelKurz(db, ids);
  const teil = (id: string): TeilAuswahl => ({ artikelId: id, nummer: kurz.get(id)?.nummer ?? "?", bezeichnung: kurz.get(id)?.bezeichnung ?? "" });
  return s.map((x) => ({
    id: x.id,
    name: x.name,
    aktiv: x.aktiv,
    glasleiste: teil(x.glasleisteId),
    laufprofilUnten: teil(x.laufprofilUntenId),
    laufprofilOben: teil(x.laufprofilObenId),
    laufprofilOben2: x.laufprofilOben2Id ? teil(x.laufprofilOben2Id) : null,
    glastypen: glas.filter((g) => g.systemId === x.id).map((g) => teil(g.glastypId)).sort((a, b) => a.nummer.localeCompare(b.nummer, "de-CH", { numeric: true })),
  }));
}

// ---------- Übernahme aus Ci40 ----------

export interface Ci40Uebernahme {
  /** neu angelegte Artikel */
  angelegt: string[];
  /** bestehende Artikel, die COVER-Eigenschaften erhalten haben */
  ergaenzt: string[];
  /** Artikel, die schon COVER-Eigenschaften hatten (nicht verändert) */
  unveraendert: string[];
}

/**
 * Laufprofile, Glasleisten und Glastypen aus den Ci40-Stammdaten in den Artikelstamm übernehmen. Fehlende
 * Artikel werden angelegt (Nummer, Bezeichnung, Einheit, Stangenlänge, Abwicklung); bestehende Artikel und
 * bereits gesetzte COVER-Eigenschaften bleiben unverändert. Systeme legt SIO selbst an (Kombinationen offen).
 * Darf mehrfach laufen.
 */
export async function ci40TeileUebernehmen(db: Db, wer: Ausfuehrend): Promise<Ergebnis<Ci40Uebernahme>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  const r: Ci40Uebernahme = { angelegt: [], ergaenzt: [], unveraendert: [] };
  for (const t of CI40_TEILE) {
    const [da] = await db.select({ id: artikel.id }).from(artikel).where(eq(artikel.nummer, t.nummer)).limit(1);
    let id = da?.id;
    if (!id) {
      const neu = await artikelAnlegen(db, wer, {
        nummer: t.nummer,
        bezeichnung: t.bezeichnung,
        einheit: t.einheit,
        beschaffung: t.beschaffung,
        lagerlaengeMm: t.lagerlaengeMm,
        abwicklungMm: t.abwicklungMm,
        abwicklungEloxiertMm: t.abwicklungEloxiertMm,
      });
      if (!neu.ok) return { ok: false, fehler: `${t.nummer}: ${neu.fehler}` };
      id = neu.wert.id;
      r.angelegt.push(t.nummer);
    }
    const bisher = await coverTeilLesen(db, id);
    if (bisher) {
      // Laufprofile von vor dem Emmegi-Job (ohne Kurzname): Kurzname und Emmegi-Profilnummer ergänzen, sonst nichts
      const fehlend = Object.entries(t.eigenschaften).filter(([k]) => k === "emmegi_profil" && bisher.eigenschaften[k] === undefined);
      if (bisher.art !== t.art || bisher.kurzname || !t.kurzname) {
        if (da) r.unveraendert.push(t.nummer);
        continue;
      }
      const g = await coverTeilSetzen(db, wer, id, t.art, { ...bisher.eigenschaften, ...Object.fromEntries(fehlend) }, t.kurzname);
      if (!g.ok) return { ok: false, fehler: `${t.nummer}: ${g.fehler}` };
      r.ergaenzt.push(t.nummer);
      continue;
    }
    const gesetzt = await coverTeilSetzen(db, wer, id, t.art, { ...t.eigenschaften }, t.kurzname ?? null);
    if (!gesetzt.ok) return { ok: false, fehler: `${t.nummer}: ${gesetzt.fehler}` };
    if (da) r.ergaenzt.push(t.nummer);
  }
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_ci40_uebernommen", objektTyp: "cover_teil", details: { ...r } });
  return { ok: true, wert: r };
}
