import { kontakt, kontaktRolle, protokoll, type Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import { and, asc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";

/**
 * Kontaktstamm: Firmen und Personen nur einmal (Soll-Konzept «Ein Datensatz, eine Stelle»), mit Rollen
 * Endkunde, Fachpartner, Lieferant, Architekt. Neue Kontakte werden auf Dubletten geprüft.
 * Rechte: Bereich «Kontakte/Projekte» (bearbeiten: Auftragsabwicklung, Administrator).
 */

export const KONTAKT_ARTEN = ["firma", "person"] as const;
export type KontaktArt = (typeof KONTAKT_ARTEN)[number];

export const KONTAKT_ROLLEN = ["endkunde", "fachpartner", "lieferant", "architekt"] as const;
export type KontaktRolle = (typeof KONTAKT_ROLLEN)[number];
export const KONTAKT_ROLLEN_NAMEN: Record<KontaktRolle, string> = {
  endkunde: "Endkunde",
  fachpartner: "Fachpartner",
  lieferant: "Lieferant",
  architekt: "Architekt",
};

export interface KontaktEingabe {
  art: string;
  name: string;
  vorname?: string | null;
  anrede?: string | null;
  zusatz?: string | null;
  firmaId?: string | null;
  funktion?: string | null;
  strasse?: string | null;
  plz?: string | null;
  ort?: string | null;
  land?: string | null;
  telefon?: string | null;
  mobile?: string | null;
  email?: string | null;
  web?: string | null;
  notiz?: string | null;
  /** Rabatt in Prozent als Text, z. B. «12.5» oder «12,5» (nur Fachpartner) */
  rabatt?: string | null;
  /** Zahlungsfrist in Tagen (nur Fachpartner), leer = allgemeine Frist */
  zahlungsfrist?: string | null;
  rollen?: readonly string[];
}

export interface DubletteKandidat {
  id: string;
  nummer: number;
  anzeigename: string;
  ort: string | null;
  grund: "name_ort" | "email";
}

export type AnlegenErgebnis =
  | { ok: true; wert: { id: string; nummer: number } }
  | { ok: false; fehler: string; dubletten?: DubletteKandidat[] };

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, Kontakte zu bearbeiten." } as const;

const RECHTSFORMEN = /\b(ag|gmbh|sa|sarl|sàrl|kg|klg|co|cie|und|et|genossenschaft|stiftung|verein|einzelfirma)\b/g;

/** Normalisierter Name für Suche und Dublettenprüfung: klein, Umlaute ausgeschrieben, ohne Rechtsform und Sonderzeichen. */
export function suchnameBilden(name: string, vorname?: string | null): string {
  const roh = `${name} ${vorname ?? ""}`
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(RECHTSFORMEN, " ");
  return roh.replace(/\s+/g, " ").trim();
}

export function anzeigename(k: { art: string; name: string; vorname: string | null }): string {
  return k.art === "person" && k.vorname ? `${k.name} ${k.vorname}` : k.name;
}

function leerZuNull(w: string | null | undefined): string | null {
  const t = (w ?? "").trim();
  return t === "" ? null : t;
}

interface Bereinigt {
  art: KontaktArt;
  name: string;
  vorname: string | null;
  anrede: string | null;
  zusatz: string | null;
  firmaId: string | null;
  funktion: string | null;
  strasse: string | null;
  plz: string | null;
  ort: string | null;
  land: string;
  telefon: string | null;
  mobile: string | null;
  email: string | null;
  web: string | null;
  notiz: string | null;
  rabattBp: number | null;
  zahlungsfristTage: number | null;
  suchname: string;
}

/** «12,5» -> 1250 (Hundertstelprozent), ohne Gleitkomma; null bei leerer Eingabe; Fehlertext bei Unsinn. */
export function prozentZuBasispunkte(eingabe: string | null | undefined): number | null | { fehler: string } {
  const t = (eingabe ?? "").trim().replace(",", ".").replace(/\s*%$/, "");
  if (t === "") return null;
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { fehler: "Rabatt in Prozent eingeben, z. B. 12.5 (höchstens 2 Nachkommastellen)." };
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bp > 10000 ? { fehler: "Rabatt höchstens 100 %." } : bp;
}

/** 1250 -> «12.50 %» */
export function basispunkteAnzeigen(bp: number): string {
  return `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")} %`;
}

function bereinigen(e: KontaktEingabe): { fehler: string } | { daten: Bereinigt; rollen: KontaktRolle[] } {
  if (!(KONTAKT_ARTEN as readonly string[]).includes(e.art)) return { fehler: "Unbekannte Kontaktart." };
  const art = e.art as KontaktArt;
  const name = (e.name ?? "").trim();
  if (!name) return { fehler: art === "firma" ? "Firmenname fehlt." : "Nachname fehlt." };
  const email = leerZuNull(e.email)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { fehler: "E-Mail-Adresse ist ungültig." };
  const land = (leerZuNull(e.land) ?? "CH").toUpperCase();
  if (!/^[A-Z]{2}$/.test(land)) return { fehler: "Land als zweistelliger Code, z. B. CH." };
  const plz = leerZuNull(e.plz);
  if (plz && land === "CH" && !/^\d{4}$/.test(plz)) return { fehler: "Schweizer PLZ hat 4 Ziffern." };
  const rollen = [...new Set(e.rollen ?? [])];
  for (const r of rollen) if (!(KONTAKT_ROLLEN as readonly string[]).includes(r)) return { fehler: "Unbekannte Rolle." };
  const rabatt = prozentZuBasispunkte(e.rabatt);
  if (rabatt !== null && typeof rabatt === "object") return { fehler: rabatt.fehler };
  if (rabatt !== null && !rollen.includes("fachpartner")) return { fehler: "Rabatt gibt es nur für Fachpartner." };
  const fristText = (e.zahlungsfrist ?? "").trim();
  if (fristText && !/^\d{1,3}$/.test(fristText)) return { fehler: "Zahlungsfrist in ganzen Tagen eingeben, z. B. 30." };
  const frist = fristText ? Number(fristText) : null;
  if (frist !== null && frist > 365) return { fehler: "Zahlungsfrist höchstens 365 Tage." };
  if (frist !== null && !rollen.includes("fachpartner")) return { fehler: "Eine eigene Zahlungsfrist gibt es nur für Fachpartner." };
  const vorname = art === "person" ? leerZuNull(e.vorname) : null;
  const firmaId = art === "person" ? leerZuNull(e.firmaId) : null;
  return {
    rollen: rollen as KontaktRolle[],
    daten: {
      art,
      name,
      vorname,
      anrede: art === "person" ? leerZuNull(e.anrede) : null,
      zusatz: leerZuNull(e.zusatz),
      firmaId,
      funktion: art === "person" ? leerZuNull(e.funktion) : null,
      strasse: leerZuNull(e.strasse),
      plz,
      ort: leerZuNull(e.ort),
      land,
      telefon: leerZuNull(e.telefon),
      mobile: leerZuNull(e.mobile),
      email,
      web: leerZuNull(e.web),
      notiz: leerZuNull(e.notiz),
      rabattBp: rabatt,
      zahlungsfristTage: frist,
      suchname: suchnameBilden(name, vorname),
    },
  };
}

/**
 * Mögliche Dubletten: gleicher normalisierter Name am gleichen Ort (PLZ, oder eine Seite ohne PLZ),
 * oder gleiche E-Mail-Adresse. Ansprechpersonen verschiedener Firmen gelten nicht als Dublette.
 */
export async function dublettenSuchen(
  db: Db,
  d: { suchname: string; plz: string | null; email: string | null; firmaId?: string | null },
  ohneId?: string,
): Promise<DubletteKandidat[]> {
  const nameGleich = and(
    eq(kontakt.suchname, d.suchname),
    d.plz ? or(eq(kontakt.plz, d.plz), sql`${kontakt.plz} is null`) : undefined,
    d.firmaId ? or(eq(kontakt.firmaId, d.firmaId), sql`${kontakt.firmaId} is null`) : undefined,
  );
  const bedingung = d.email ? or(nameGleich, eq(kontakt.email, d.email)) : nameGleich;
  const treffer = await db
    .select()
    .from(kontakt)
    .where(and(bedingung, ohneId ? ne(kontakt.id, ohneId) : undefined))
    .orderBy(asc(kontakt.nummer))
    .limit(10);
  return treffer.map((k) => ({
    id: k.id,
    nummer: k.nummer,
    anzeigename: anzeigename(k),
    ort: k.ort,
    grund: d.email && k.email === d.email ? "email" : "name_ort",
  }));
}

async function firmaPruefen(db: Db, firmaId: string | null): Promise<string | null> {
  if (!firmaId) return null;
  const [f] = await db.select({ art: kontakt.art }).from(kontakt).where(eq(kontakt.id, firmaId)).limit(1);
  return f?.art === "firma" ? null : "Zugehörige Firma nicht gefunden.";
}

export async function kontaktAnlegen(
  db: Db,
  wer: Ausfuehrend,
  e: KontaktEingabe,
  optionen: { trotzDublette?: boolean; nummer?: number } = {},
): Promise<AnlegenErgebnis> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const b = bereinigen(e);
  if ("fehler" in b) return { ok: false, fehler: b.fehler };
  const nummer = optionen.nummer;
  if (nummer !== undefined) {
    // Bestehende Nummer (HBS-Kundennummer, Frage 18) nur bei der Übernahme durch den Administrator
    if (!darf(wer.rollen, "einstellungen", "bearbeiten")) return { ok: false, fehler: "Nur der Administrator übernimmt bestehende Kundennummern." };
    if (!Number.isSafeInteger(nummer) || nummer <= 0 || nummer > 2147483647) return { ok: false, fehler: "Kundennummer: ganze Zahl > 0 erwartet." };
  }
  return db.transaction(async (tx) => {
    if (nummer !== undefined) {
      const belegt = await tx.select({ id: kontakt.id }).from(kontakt).where(eq(kontakt.nummer, nummer)).limit(1);
      if (belegt.length > 0) return { ok: false, fehler: `Kundennummer ${nummer} ist schon vergeben.` } as const;
    }
    const fFehler = await firmaPruefen(tx as unknown as Db, b.daten.firmaId);
    if (fFehler) return { ok: false, fehler: fFehler } as const;
    if (!optionen.trotzDublette) {
      const dubletten = await dublettenSuchen(tx as unknown as Db, b.daten);
      if (dubletten.length > 0) return { ok: false, fehler: "Möglicherweise gibt es diesen Kontakt schon.", dubletten } as const;
    }
    const [neu] = await tx
      .insert(kontakt)
      .values(nummer !== undefined ? { ...b.daten, nummer } : b.daten)
      .returning({ id: kontakt.id, nummer: kontakt.nummer });
    if (nummer !== undefined) await nummernfolgeNachziehen(tx as unknown as Db);
    if (b.rollen.length > 0) await tx.insert(kontaktRolle).values(b.rollen.map((rolle) => ({ kontaktId: neu!.id, rolle })));
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "kontakt_angelegt",
      objektTyp: "kontakt",
      objektId: neu!.id,
      details: { nummer: neu!.nummer, rollen: b.rollen, trotzDublette: optionen.trotzDublette === true },
    });
    return { ok: true, wert: { id: neu!.id, nummer: neu!.nummer } } as const;
  });
}

const PROTOKOLL_FELDER = ["name", "vorname", "anrede", "zusatz", "firmaId", "funktion", "strasse", "plz", "ort", "land", "telefon", "mobile", "email", "web", "notiz", "rabattBp", "zahlungsfristTage"] as const;

/** Neue Kundennummern zählen nach der höchsten vergebenen (auch übernommenen HBS-) Nummer weiter. */
async function nummernfolgeNachziehen(db: Db): Promise<void> {
  await db.execute(
    sql`select setval(pg_get_serial_sequence('kontakt', 'nummer'), greatest((select max(nummer) from kontakt), 9999))`,
  );
}

export async function kontaktAendern(db: Db, wer: Ausfuehrend, id: string, e: KontaktEingabe): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const b = bereinigen(e);
  if ("fehler" in b) return { ok: false, fehler: b.fehler };
  if (b.daten.firmaId === id) return { ok: false, fehler: "Ein Kontakt kann nicht zu sich selbst gehören." };
  return db.transaction(async (tx) => {
    const [alt] = await tx.select().from(kontakt).where(eq(kontakt.id, id)).limit(1);
    if (!alt) return { ok: false, fehler: "Kontakt nicht gefunden." } as const;
    if (alt.art !== b.daten.art) return { ok: false, fehler: "Die Kontaktart kann nicht geändert werden." } as const;
    const fFehler = await firmaPruefen(tx as unknown as Db, b.daten.firmaId);
    if (fFehler) return { ok: false, fehler: fFehler } as const;
    // Wer keine Preise sieht, sieht auch den Rabatt nicht und kann ihn nicht ändern
    if (!darfPreiseSehen(wer.rollen)) {
      b.daten.rabattBp = alt.rabattBp;
      b.daten.zahlungsfristTage = alt.zahlungsfristTage;
    }
    const altRollen = (await tx.select({ r: kontaktRolle.rolle }).from(kontaktRolle).where(eq(kontaktRolle.kontaktId, id))).map((x) => x.r);
    const aenderungen: Record<string, { vorher: unknown; nachher: unknown }> = {};
    for (const f of PROTOKOLL_FELDER) if (alt[f] !== b.daten[f]) aenderungen[f] = { vorher: alt[f], nachher: b.daten[f] };
    const rollenGeaendert = [...altRollen].sort().join() !== [...b.rollen].sort().join();
    if (rollenGeaendert) aenderungen.rollen = { vorher: altRollen, nachher: b.rollen };
    if (Object.keys(aenderungen).length === 0) return { ok: true, wert: null } as const;
    await tx.update(kontakt).set({ ...b.daten, geaendertAm: new Date() }).where(eq(kontakt.id, id));
    if (rollenGeaendert) {
      await tx.delete(kontaktRolle).where(eq(kontaktRolle.kontaktId, id));
      if (b.rollen.length > 0) await tx.insert(kontaktRolle).values(b.rollen.map((rolle) => ({ kontaktId: id, rolle })));
    }
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "kontakt_geaendert", objektTyp: "kontakt", objektId: id, details: aenderungen });
    return { ok: true, wert: null } as const;
  });
}

export async function kontaktAktivSetzen(db: Db, wer: Ausfuehrend, id: string, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  return db.transaction(async (tx) => {
    const r = await tx.update(kontakt).set({ aktiv, geaendertAm: new Date() }).where(eq(kontakt.id, id)).returning({ id: kontakt.id });
    if (r.length === 0) return { ok: false, fehler: "Kontakt nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: aktiv ? "kontakt_aktiviert" : "kontakt_deaktiviert", objektTyp: "kontakt", objektId: id });
    return { ok: true, wert: null } as const;
  });
}

export interface KontaktZeile {
  id: string;
  nummer: number;
  art: KontaktArt;
  anzeigename: string;
  firma: string | null;
  plz: string | null;
  ort: string | null;
  telefon: string | null;
  email: string | null;
  aktiv: boolean;
  rollen: KontaktRolle[];
}

async function rollenZu(db: Db, ids: string[]): Promise<Map<string, KontaktRolle[]>> {
  const m = new Map<string, KontaktRolle[]>();
  if (ids.length === 0) return m;
  for (const r of await db.select().from(kontaktRolle).where(inArray(kontaktRolle.kontaktId, ids))) {
    m.set(r.kontaktId, [...(m.get(r.kontaktId) ?? []), r.rolle]);
  }
  for (const v of m.values()) v.sort((a, b) => KONTAKT_ROLLEN.indexOf(a) - KONTAKT_ROLLEN.indexOf(b));
  return m;
}

/** Kontakte suchen: Name (auch ohne Rechtsform/Umlaute), Nummer, Ort, E-Mail; optional nach Rolle und Art. */
export async function kontaktListe(
  db: Db,
  filter: { suche?: string; rolle?: string; art?: string; auchInaktive?: boolean } = {},
): Promise<KontaktZeile[]> {
  const s = (filter.suche ?? "").trim();
  const bedingungen: (SQL | undefined)[] = [filter.auchInaktive ? undefined : eq(kontakt.aktiv, true)];
  if (s) {
    const norm = suchnameBilden(s);
    bedingungen.push(
      or(
        norm ? ilike(kontakt.suchname, `%${norm}%`) : undefined,
        ilike(kontakt.ort, `%${s}%`),
        ilike(kontakt.email, `%${s}%`),
        /^\d+$/.test(s) ? eq(kontakt.nummer, Number(s)) : undefined,
        /^\d{4}$/.test(s) ? eq(kontakt.plz, s) : undefined,
      ),
    );
  }
  if (filter.art && (KONTAKT_ARTEN as readonly string[]).includes(filter.art)) bedingungen.push(eq(kontakt.art, filter.art as KontaktArt));
  if (filter.rolle && (KONTAKT_ROLLEN as readonly string[]).includes(filter.rolle)) {
    bedingungen.push(
      inArray(
        kontakt.id,
        db.select({ id: kontaktRolle.kontaktId }).from(kontaktRolle).where(eq(kontaktRolle.rolle, filter.rolle as KontaktRolle)),
      ),
    );
  }
  const zeilen = await db.select().from(kontakt).where(and(...bedingungen)).orderBy(asc(kontakt.suchname), asc(kontakt.nummer)).limit(200);
  const firmenIds = [...new Set(zeilen.map((z) => z.firmaId).filter((x): x is string => x !== null))];
  const firmen = firmenIds.length
    ? new Map((await db.select({ id: kontakt.id, name: kontakt.name }).from(kontakt).where(inArray(kontakt.id, firmenIds))).map((f) => [f.id, f.name]))
    : new Map<string, string>();
  const rollen = await rollenZu(db, zeilen.map((z) => z.id));
  return zeilen.map((k) => ({
    id: k.id,
    nummer: k.nummer,
    art: k.art,
    anzeigename: anzeigename(k),
    firma: k.firmaId ? (firmen.get(k.firmaId) ?? null) : null,
    plz: k.plz,
    ort: k.ort,
    telefon: k.telefon ?? k.mobile,
    email: k.email,
    aktiv: k.aktiv,
    rollen: rollen.get(k.id) ?? [],
  }));
}

/** Ein Kontakt mit Rollen, zugehöriger Firma und (bei Firmen) seinen Ansprechpersonen. */
/** mitKonditionen: Rabatt nur für Personen, die Preise sehen dürfen (darfPreiseSehen, Frage 15). */
export async function kontaktLesen(db: Db, id: string, mitKonditionen = false) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [gelesen] = await db.select().from(kontakt).where(eq(kontakt.id, id)).limit(1);
  if (!gelesen) return null;
  const k = mitKonditionen ? gelesen : { ...gelesen, rabattBp: null, zahlungsfristTage: null };
  const rollen = (await rollenZu(db, [id])).get(id) ?? [];
  const firma = k.firmaId
    ? ((await db.select({ id: kontakt.id, nummer: kontakt.nummer, name: kontakt.name }).from(kontakt).where(eq(kontakt.id, k.firmaId)).limit(1))[0] ?? null)
    : null;
  const personen =
    k.art === "firma"
      ? await db
          .select({ id: kontakt.id, nummer: kontakt.nummer, name: kontakt.name, vorname: kontakt.vorname, funktion: kontakt.funktion, telefon: kontakt.telefon, mobile: kontakt.mobile, email: kontakt.email, aktiv: kontakt.aktiv })
          .from(kontakt)
          .where(eq(kontakt.firmaId, id))
          .orderBy(asc(kontakt.suchname))
      : [];
  return { ...k, anzeigename: anzeigename(k), rollen, firma, personen };
}

/** Firmen zur Auswahl (Zuordnung von Ansprechpersonen). */
export async function firmenAuswahl(db: Db, suche = ""): Promise<{ id: string; nummer: number; name: string; ort: string | null }[]> {
  const norm = suchnameBilden(suche);
  return db
    .select({ id: kontakt.id, nummer: kontakt.nummer, name: kontakt.name, ort: kontakt.ort })
    .from(kontakt)
    .where(and(eq(kontakt.art, "firma"), eq(kontakt.aktiv, true), norm ? ilike(kontakt.suchname, `%${norm}%`) : undefined))
    .orderBy(asc(kontakt.suchname))
    .limit(500);
}

/** Für andere Module: ist der Kontakt ein aktiver Lieferant? */
export async function istLieferant(db: Db, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const r = await db
    .select({ id: kontakt.id })
    .from(kontakt)
    .innerJoin(kontaktRolle, and(eq(kontaktRolle.kontaktId, kontakt.id), eq(kontaktRolle.rolle, "lieferant")))
    .where(and(eq(kontakt.id, id), eq(kontakt.aktiv, true)))
    .limit(1);
  return r.length > 0;
}

/** Für andere Module: aktive Lieferanten zur Auswahl. */
export async function lieferantenAuswahl(db: Db): Promise<{ id: string; nummer: number; name: string; ort: string | null }[]> {
  return db
    .select({ id: kontakt.id, nummer: kontakt.nummer, name: kontakt.name, ort: kontakt.ort })
    .from(kontakt)
    .innerJoin(kontaktRolle, and(eq(kontaktRolle.kontaktId, kontakt.id), eq(kontaktRolle.rolle, "lieferant")))
    .where(eq(kontakt.aktiv, true))
    .orderBy(asc(kontakt.suchname))
    .limit(1000);
}

/** Für andere Module: Anzeigenamen und Nummern zu Kontakt-IDs. */
export async function kontaktNamen(db: Db, ids: string[]): Promise<Map<string, { nummer: number; name: string }>> {
  if (ids.length === 0) return new Map();
  const r = await db.select().from(kontakt).where(inArray(kontakt.id, [...new Set(ids)]));
  return new Map(r.map((k) => [k.id, { nummer: k.nummer, name: anzeigename(k) }]));
}

/** Für andere Module: welche der IDs sind aktive Kontakte? */
export async function aktiveKontakte(db: Db, ids: string[]): Promise<Set<string>> {
  const gueltig = ids.filter((i) => /^[0-9a-f-]{36}$/i.test(i));
  if (gueltig.length === 0) return new Set();
  const r = await db.select({ id: kontakt.id }).from(kontakt).where(and(inArray(kontakt.id, gueltig), eq(kontakt.aktiv, true)));
  return new Set(r.map((x) => x.id));
}

/** Für andere Module: aktive Kontakte zur Auswahl, optional nur mit einer Rolle. */
export async function kontakteAuswahl(db: Db, rolle?: KontaktRolle): Promise<{ id: string; nummer: number; name: string; ort: string | null }[]> {
  const basis = db.select({ id: kontakt.id, nummer: kontakt.nummer, name: kontakt.name, vorname: kontakt.vorname, art: kontakt.art, ort: kontakt.ort }).from(kontakt);
  const zeilen = rolle
    ? await basis
        .innerJoin(kontaktRolle, and(eq(kontaktRolle.kontaktId, kontakt.id), eq(kontaktRolle.rolle, rolle)))
        .where(eq(kontakt.aktiv, true))
        .orderBy(asc(kontakt.suchname))
        .limit(2000)
    : await basis.where(eq(kontakt.aktiv, true)).orderBy(asc(kontakt.suchname)).limit(2000);
  return zeilen.map((k) => ({ id: k.id, nummer: k.nummer, name: anzeigename(k), ort: k.ort }));
}

/** Für andere Module: Rabatt eines Fachpartners in Hundertstelprozent (0 ohne Rabatt). */
export async function kontaktRabatt(db: Db, id: string): Promise<number> {
  const [k] = await db.select({ r: kontakt.rabattBp }).from(kontakt).where(eq(kontakt.id, id)).limit(1);
  return k?.r ?? 0;
}

/** Für andere Module: eigene Zahlungsfrist eines Fachpartners in Tagen, null = allgemeine Frist. */
export async function kontaktZahlungsfrist(db: Db, id: string): Promise<number | null> {
  const [k] = await db.select({ f: kontakt.zahlungsfristTage }).from(kontakt).where(eq(kontakt.id, id)).limit(1);
  return k?.f ?? null;
}
