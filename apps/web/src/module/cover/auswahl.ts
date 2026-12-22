import { anlageAuswahlIds, auswahlKategorie, verschlussBearbeitungenPruefen, verschlussEinkaufPruefen, type AnlageEingabe, type AuswahlKategorie, type VerschlussBearbeitung, type VerschlussEinkauf } from "@sio/cover";
import { coverAuswahl, protokoll, type Db } from "@sio/db";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { artikelKurz, artikelNachNummer } from "../material/artikel";
import { bearbeitungsarten } from "./bearbeitungsarten";
import { darfProduktstammBearbeiten } from "./produktstamm";

/**
 * Auswahllisten für die Ausführung einer COVER-Anlage (Anordnung, Entwässerung, Dichtungen, Oberflächen …).
 * Dichtungen sind Artikel (Burak 17.12.2026): ihre Einträge verweisen auf einen Artikel; Oberflächen nicht.
 * Die Einträge pflegt SIO selbst (Recht «Material bearbeiten», wie der Produktstamm); es gibt keine
 * vorgegebenen Werte im Code. Einträge werden nicht gelöscht, sondern inaktiv gesetzt.
 */

const UUID = /^[0-9a-f-]{36}$/i;
const KEIN_RECHT = { ok: false, fehler: "Keine Berechtigung für die COVER-Auswahllisten." } as const;

export interface AuswahlEintrag {
  id: string;
  kategorie: AuswahlKategorie;
  bezeichnung: string;
  /** Artikel bei Kategorien mit Artikel (Dichtungen) */
  artikel: { id: string; nummer: string; bezeichnung: string } | null;
  reihenfolge: number;
  aktiv: boolean;
  /** Standard der Liste: neue Anlagen übernehmen ihn */
  standard: boolean;
  /** nur Entwässerung: Laufprofil unten bekommt seitliche Wasserschlitze */
  wasserschlitze: boolean;
  /** nur Verschluss: Bohrbilder im Glas am Öffnungsflügel / 2. Flügel (für die Glasbestellung) */
  bearbeitungen: VerschlussBearbeitung[];
  /** nur Verschluss: Einkauf Seil/Drehgriff; null = noch nicht erfasst */
  einkauf: VerschlussEinkauf | null;
}

/** Alle Einträge (auch inaktive), nach Kategorie, Reihenfolge und Bezeichnung. */
export async function auswahlListe(db: Db): Promise<AuswahlEintrag[]> {
  const r = await db.select().from(coverAuswahl).orderBy(asc(coverAuswahl.kategorie), asc(coverAuswahl.reihenfolge), asc(coverAuswahl.bezeichnung));
  const kurz = await artikelKurz(db, [...new Set(r.flatMap((e) => (e.artikelId ? [e.artikelId] : [])))]);
  return r.map((e) => {
    const a = e.artikelId ? kurz.get(e.artikelId) : undefined;
    return {
      id: e.id,
      kategorie: e.kategorie,
      bezeichnung: e.bezeichnung,
      artikel: e.artikelId && a ? { id: e.artikelId, nummer: a.nummer, bezeichnung: a.bezeichnung } : null,
      reihenfolge: e.reihenfolge,
      aktiv: e.aktiv,
      standard: e.standard,
      wasserschlitze: e.wasserschlitze,
      bearbeitungen: (e.bearbeitungen as VerschlussBearbeitung[] | null) ?? [],
      einkauf: (e.einkauf as VerschlussEinkauf | null) ?? null,
    };
  });
}

/**
 * Bohrbilder eines Verschlusses speichern (ganze Liste ersetzt). Jede Zeile muss eine vorhandene Bearbeitungsart
 * mit Ziel Glas nennen (Stamm /cover/bearbeitungsarten); sie gehen in die Glasbestellung.
 */
export async function verschlussBearbeitungenSpeichern(db: Db, wer: Ausfuehrend, id: string, roh: unknown): Promise<Ergebnis<{ anzahl: number }>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  if (!UUID.test(id)) return { ok: false, fehler: "Verschluss nicht gefunden." };
  const [alt] = await db.select().from(coverAuswahl).where(eq(coverAuswahl.id, id));
  if (!alt || alt.kategorie !== "verschluss") return { ok: false, fehler: "Verschluss nicht gefunden." };
  const nummern = new Set((await bearbeitungsarten(db)).filter((b) => b.ziel === "glas").map((b) => b.nummer));
  const p = verschlussBearbeitungenPruefen(roh, nummern);
  if (!p.ok) return { ok: false, fehler: p.fehler.join(" ") };
  await db.transaction(async (tx) => {
    await tx.update(coverAuswahl).set({ bearbeitungen: p.liste, geaendertVon: wer.id, geaendertAm: new Date() }).where(eq(coverAuswahl.id, id));
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "cover_verschluss_bearbeitungen",
      objektTyp: "cover_auswahl",
      objektId: id,
      details: { bezeichnung: alt.bezeichnung, anzahl: p.liste.length },
    });
  });
  return { ok: true, wert: { anzahl: p.liste.length } };
}

/** Einkaufsangaben eines Verschlusses speichern (Gruppe Seil/Drehgriff, Seilkorrekturen wie Ci40 LockSfProperties). */
export async function verschlussEinkaufSpeichern(db: Db, wer: Ausfuehrend, id: string, roh: unknown): Promise<Ergebnis<null>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  if (!UUID.test(id)) return { ok: false, fehler: "Verschluss nicht gefunden." };
  const [alt] = await db.select().from(coverAuswahl).where(eq(coverAuswahl.id, id));
  if (!alt || alt.kategorie !== "verschluss") return { ok: false, fehler: "Verschluss nicht gefunden." };
  const p = verschlussEinkaufPruefen(roh);
  if (!p.ok) return { ok: false, fehler: p.fehler.join(" ") };
  await db.transaction(async (tx) => {
    await tx.update(coverAuswahl).set({ einkauf: p.wert, geaendertVon: wer.id, geaendertAm: new Date() }).where(eq(coverAuswahl.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_verschluss_einkauf", objektTyp: "cover_auswahl", objektId: id, details: { bezeichnung: alt.bezeichnung, einkauf: p.wert } });
  });
  return { ok: true, wert: null };
}

export interface AuswahlEingabe {
  id?: string;
  kategorie: string;
  bezeichnung: string;
  /** Artikelnummer; Pflicht bei Kategorien mit Artikel, sonst leer */
  artikelNummer: string;
  reihenfolge: number;
  aktiv: boolean;
  /** als Standard der Liste setzen (ein anderer Standard wird aufgehoben); nur aktive Einträge */
  standard: boolean;
  /** nur Liste Entwässerung: seitliche Wasserschlitze im Laufprofil unten */
  wasserschlitze?: boolean;
}

export async function auswahlSpeichern(db: Db, wer: Ausfuehrend, e: AuswahlEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  const def = auswahlKategorie(e.kategorie);
  if (!def) return { ok: false, fehler: "Unbekannte Liste." };
  const bezeichnung = e.bezeichnung.trim().replace(/\s+/g, " ");
  if (!bezeichnung || bezeichnung.length > 80) return { ok: false, fehler: "Bezeichnung angeben (höchstens 80 Zeichen)." };
  if (!Number.isSafeInteger(e.reihenfolge) || e.reihenfolge < 0 || e.reihenfolge > 999) return { ok: false, fehler: "Reihenfolge ist eine ganze Zahl von 0 bis 999." };
  const nummer = e.artikelNummer.trim();
  let artikelId: string | null = null;
  if (def.artikel) {
    if (!nummer) return { ok: false, fehler: `Artikelnummer angeben: Einträge der Liste «${def.name}» sind Artikel.` };
    const a = await artikelNachNummer(db, nummer);
    if (!a) return { ok: false, fehler: `Artikel «${nummer}» gibt es nicht. Zuerst im Artikelstamm anlegen.` };
    artikelId = a.id;
  } else if (nummer) return { ok: false, fehler: `Einträge der Liste «${def.name}» haben keinen Artikel.` };
  if (e.standard && !e.aktiv) return { ok: false, fehler: "Ein inaktiver Eintrag kann nicht Standard sein." };
  const wasserschlitze = e.wasserschlitze === true;
  if (wasserschlitze && def.kategorie !== "entwaesserung") return { ok: false, fehler: "Wasserschlitze gibt es nur bei der Entwässerung." };
  if (e.id !== undefined) {
    if (!UUID.test(e.id)) return { ok: false, fehler: "Eintrag nicht gefunden." };
    const [alt] = await db.select().from(coverAuswahl).where(eq(coverAuswahl.id, e.id));
    if (!alt || alt.kategorie !== def.kategorie) return { ok: false, fehler: "Eintrag nicht gefunden." };
  }
  const gleich = await db
    .select({ id: coverAuswahl.id })
    .from(coverAuswahl)
    .where(and(eq(coverAuswahl.kategorie, def.kategorie), eq(coverAuswahl.bezeichnung, bezeichnung), ...(e.id ? [ne(coverAuswahl.id, e.id)] : [])));
  if (gleich.length) return { ok: false, fehler: `«${bezeichnung}» gibt es in der Liste «${def.name}» schon.` };

  const werte = { kategorie: def.kategorie, bezeichnung, artikelId, reihenfolge: e.reihenfolge, aktiv: e.aktiv, standard: e.standard, wasserschlitze, geaendertVon: wer.id, geaendertAm: new Date() };
  return db.transaction(async (tx) => {
    if (e.standard) {
      const andere = and(eq(coverAuswahl.kategorie, def.kategorie), eq(coverAuswahl.standard, true), ...(e.id ? [ne(coverAuswahl.id, e.id)] : []));
      await tx.update(coverAuswahl).set({ standard: false }).where(andere);
    }
    let id = e.id;
    if (id) await tx.update(coverAuswahl).set(werte).where(eq(coverAuswahl.id, id));
    else id = (await tx.insert(coverAuswahl).values(werte).returning({ id: coverAuswahl.id }))[0]!.id;
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: e.id ? "cover_auswahl_geaendert" : "cover_auswahl_angelegt",
      objektTyp: "cover_auswahl",
      objektId: id,
      details: { kategorie: def.kategorie, bezeichnung, artikelId, reihenfolge: e.reihenfolge, aktiv: e.aktiv, standard: e.standard, wasserschlitze },
    });
    return { ok: true, wert: { id: id! } } as const;
  });
}

/**
 * Prüft die gewählten Einträge einer Anlage (Ausführung, Seiten, Paneele): jede Id muss in der passenden Liste
 * stehen; inaktive Einträge darf eine Anlage nur behalten (irgendwo schon gewählt), nicht neu wählen.
 */
export async function ausfuehrungAuswahlPruefen(db: Db, neu: AnlageEingabe, bisher: AnlageEingabe | null): Promise<string[]> {
  const ids = anlageAuswahlIds(neu);
  const schon = new Set(bisher ? anlageAuswahlIds(bisher).map((x) => x.id) : []);
  if (!ids.length) return [];
  const zeilen = await db.select().from(coverAuswahl).where(inArray(coverAuswahl.id, [...new Set(ids.map((x) => x.id))]));
  const nachId = new Map(zeilen.map((z) => [z.id, z]));
  const f: string[] = [];
  for (const x of ids) {
    const z = nachId.get(x.id);
    if (!z || z.kategorie !== x.kategorie) f.push(`${x.titel}: Auswahl gibt es nicht.`);
    else if (!z.aktiv && !schon.has(x.id)) f.push(`${x.titel}: «${z.bezeichnung}» ist nicht mehr aktiv.`);
  }
  return f;
}

/** Bezeichnungen zu den gewählten Ids, für die Anzeige. */
export async function auswahlTexte(db: Db, a: AnlageEingabe): Promise<Map<string, string>> {
  const ids = [...new Set(anlageAuswahlIds(a).map((x) => x.id))];
  if (!ids.length) return new Map();
  const z = await db.select({ id: coverAuswahl.id, b: coverAuswahl.bezeichnung, aktiv: coverAuswahl.aktiv }).from(coverAuswahl).where(inArray(coverAuswahl.id, ids));
  return new Map(z.map((x) => [x.id, x.aktiv ? x.b : `${x.b} (inaktiv)`]));
}

/** Ids der Entwässerungen mit seitlichen Wasserschlitzen (für die Bearbeitungen, auch inaktive). */
export async function entwaesserungMitWasserschlitzen(db: Db): Promise<Set<string>> {
  const z = await db
    .select({ id: coverAuswahl.id })
    .from(coverAuswahl)
    .where(and(eq(coverAuswahl.kategorie, "entwaesserung"), eq(coverAuswahl.wasserschlitze, true)));
  return new Set(z.map((x) => x.id));
}

/** Einträge für das Anlageformular: alle aktiven und die bei dieser Anlage schon gewählten inaktiven. */
export async function auswahlFuerAnlage(db: Db, a: AnlageEingabe | null): Promise<AuswahlEintrag[]> {
  const gewaehlt = new Set(a ? anlageAuswahlIds(a).map((x) => x.id) : []);
  return (await auswahlListe(db)).filter((e) => e.aktiv || gewaehlt.has(e.id));
}

