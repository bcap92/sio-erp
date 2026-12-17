import { projekt, projektKontakt, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, count, desc, eq, ilike, inArray, max, notInArray, or, type SQL } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { aktiveKontakte, kontaktNamen } from "../kontakte/kontakte";
import { benutzerNamen } from "../verwaltung/benutzer";

/**
 * Projekte: Projektnummer (Jahr + Laufnummer + Index), Projektrollen auf Kontakte, Liegenschaft, Zuständige, Status.
 * Rechte: Bereich «Kontakte/Projekte». Kontakte und Benutzer nur über deren exportierte Funktionen (Regel 2).
 */

export const PROJEKT_STATUS = ["anfrage", "offerte", "auftrag", "produktion", "montage", "abgerechnet", "abgeschlossen", "verloren"] as const;
export type ProjektStatus = (typeof PROJEKT_STATUS)[number];
export const PROJEKT_STATUS_NAMEN: Record<ProjektStatus, string> = {
  anfrage: "Anfrage",
  offerte: "Offerte",
  auftrag: "Auftrag",
  produktion: "Produktion",
  montage: "Montage",
  abgerechnet: "Abgerechnet",
  abgeschlossen: "Abgeschlossen",
  verloren: "Verloren",
};

export const PROJEKT_ROLLEN = ["endkunde", "besteller", "rechnung", "lieferung", "architekt"] as const;
export type ProjektRolle = (typeof PROJEKT_ROLLEN)[number];
export const PROJEKT_ROLLEN_NAMEN: Record<ProjektRolle, string> = {
  endkunde: "Endkunde",
  besteller: "Besteller (Fachpartner)",
  rechnung: "Rechnungsempfänger",
  lieferung: "Lieferadresse",
  architekt: "Architekt",
};

export interface Projektnummer {
  jahr: number;
  laufnummer: number;
  index: number;
}

/**
 * Schreibweise der Projektnummer. VORLÄUFIG «JJJJ-LLLL-II», bis Burak ein echtes HBS-Beispiel schickt
 * (offene Frage 21); gespeichert sind die drei Teile getrennt, angepasst wird nur hier.
 */
export function projektnummerText(n: Projektnummer): string {
  return `${n.jahr}-${String(n.laufnummer).padStart(4, "0")}-${String(n.index).padStart(2, "0")}`;
}

/** Jahr in Schweizer Zeit */
export function aktuellesJahr(): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric" }).format(new Date()));
}

export interface ProjektEingabe {
  bezeichnung: string;
  /** Kontakt-IDs je Rolle; leer = Rolle nicht besetzt. Endkunde ist Pflicht. */
  kontakte: Partial<Record<string, string | null>>;
  liegenschaftStrasse?: string | null;
  liegenschaftPlz?: string | null;
  liegenschaftOrt?: string | null;
  verantwortlichId?: string | null;
  notiz?: string | null;
}

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, Projekte zu bearbeiten." } as const;

function leer(w: string | null | undefined): string | null {
  const t = (w ?? "").trim();
  return t === "" ? null : t;
}

async function pruefen(db: Db, e: ProjektEingabe) {
  const bezeichnung = e.bezeichnung.trim();
  if (!bezeichnung) return { fehler: "Bezeichnung fehlt." } as const;
  const rollen: [ProjektRolle, string][] = [];
  for (const [r, id] of Object.entries(e.kontakte)) {
    if (!(PROJEKT_ROLLEN as readonly string[]).includes(r)) return { fehler: "Unbekannte Projektrolle." } as const;
    const v = leer(id);
    if (v) rollen.push([r as ProjektRolle, v]);
  }
  if (!rollen.some(([r]) => r === "endkunde")) return { fehler: "Endkunde fehlt." } as const;
  const aktiv = await aktiveKontakte(db, rollen.map(([, id]) => id));
  const fehlt = rollen.find(([, id]) => !aktiv.has(id));
  if (fehlt) return { fehler: `${PROJEKT_ROLLEN_NAMEN[fehlt[0]]}: Kontakt nicht gefunden oder inaktiv.` } as const;
  const plz = leer(e.liegenschaftPlz);
  if (plz && !/^\d{4,5}$/.test(plz)) return { fehler: "PLZ der Liegenschaft ist ungültig." } as const;
  return {
    rollen,
    daten: {
      bezeichnung,
      liegenschaftStrasse: leer(e.liegenschaftStrasse),
      liegenschaftPlz: plz,
      liegenschaftOrt: leer(e.liegenschaftOrt),
      verantwortlichId: leer(e.verantwortlichId),
      notiz: leer(e.notiz),
    },
  } as const;
}

/**
 * Legt ein Projekt an. Die Laufnummer zählt je Jahr weiter (höchste + 1). Mit «nummer» übernimmt der Administrator
 * eine bestehende HBS-Projektnummer (Migration).
 */
export async function projektAnlegen(
  db: Db,
  wer: Ausfuehrend,
  e: ProjektEingabe,
  optionen: { jahr?: number; nummer?: Projektnummer } = {},
): Promise<Ergebnis<{ id: string; nummer: string }>> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (optionen.nummer && !darf(wer.rollen, "einstellungen", "bearbeiten")) return { ok: false, fehler: "Nur der Administrator übernimmt bestehende Projektnummern." };
  const p = await pruefen(db, e);
  if ("fehler" in p) return { ok: false, fehler: p.fehler! };
  const jahr = optionen.nummer?.jahr ?? optionen.jahr ?? aktuellesJahr();
  if (!Number.isSafeInteger(jahr) || jahr < 1990 || jahr > 2100) return { ok: false, fehler: "Ungültiges Jahr." };
  return db.transaction(async (tx) => {
    let nummer: Projektnummer;
    if (optionen.nummer) {
      nummer = optionen.nummer;
      const belegt = await tx
        .select({ id: projekt.id })
        .from(projekt)
        .where(and(eq(projekt.jahr, nummer.jahr), eq(projekt.laufnummer, nummer.laufnummer), eq(projekt.index, nummer.index)));
      if (belegt.length > 0) return { ok: false, fehler: `Projektnummer ${projektnummerText(nummer)} gibt es schon.` } as const;
    } else {
      const [m] = await tx.select({ m: max(projekt.laufnummer) }).from(projekt).where(eq(projekt.jahr, jahr));
      nummer = { jahr, laufnummer: (m?.m ?? 0) + 1, index: 0 };
    }
    const [neu] = await tx.insert(projekt).values({ ...p.daten, ...nummer }).returning({ id: projekt.id });
    await tx.insert(projektKontakt).values(p.rollen.map(([rolle, kontaktId]) => ({ projektId: neu!.id, rolle, kontaktId })));
    const text = projektnummerText(nummer);
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "projekt_angelegt", objektTyp: "projekt", objektId: neu!.id, details: { nummer: text } });
    return { ok: true, wert: { id: neu!.id, nummer: text } } as const;
  });
}

export async function projektAendern(db: Db, wer: Ausfuehrend, id: string, e: ProjektEingabe): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const p = await pruefen(db, e);
  if ("fehler" in p) return { ok: false, fehler: p.fehler! };
  return db.transaction(async (tx) => {
    const [alt] = await tx.select().from(projekt).where(eq(projekt.id, id)).limit(1);
    if (!alt) return { ok: false, fehler: "Projekt nicht gefunden." } as const;
    const altRollen = await tx.select().from(projektKontakt).where(eq(projektKontakt.projektId, id));
    const aenderungen: Record<string, { vorher: unknown; nachher: unknown }> = {};
    for (const [k, v] of Object.entries(p.daten)) if (alt[k as keyof typeof alt] !== v) aenderungen[k] = { vorher: alt[k as keyof typeof alt], nachher: v };
    for (const r of PROJEKT_ROLLEN) {
      const vorher = altRollen.find((x) => x.rolle === r)?.kontaktId ?? null;
      const nachher = p.rollen.find(([x]) => x === r)?.[1] ?? null;
      if (vorher !== nachher) aenderungen[`rolle_${r}`] = { vorher, nachher };
    }
    if (Object.keys(aenderungen).length === 0) return { ok: true, wert: null } as const;
    await tx.update(projekt).set({ ...p.daten, geaendertAm: new Date() }).where(eq(projekt.id, id));
    await tx.delete(projektKontakt).where(eq(projektKontakt.projektId, id));
    await tx.insert(projektKontakt).values(p.rollen.map(([rolle, kontaktId]) => ({ projektId: id, rolle, kontaktId })));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "projekt_geaendert", objektTyp: "projekt", objektId: id, details: aenderungen });
    return { ok: true, wert: null } as const;
  });
}

/**
 * Status von Hand setzen. Später setzen Belege den Status automatisch (Soll-Konzept «Prozess statt Häkchen»:
 * Offerte -> offerte, AB -> auftrag usw.); bis dahin manuell mit Protokoll.
 */
export async function projektStatusSetzen(db: Db, wer: Ausfuehrend, id: string, status: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "kontakte_projekte", "bearbeiten")) return KEINE_BERECHTIGUNG;
  if (!(PROJEKT_STATUS as readonly string[]).includes(status)) return { ok: false, fehler: "Unbekannter Status." };
  return db.transaction(async (tx) => {
    const [alt] = await tx.select({ status: projekt.status }).from(projekt).where(eq(projekt.id, id)).limit(1);
    if (!alt) return { ok: false, fehler: "Projekt nicht gefunden." } as const;
    if (alt.status === status) return { ok: true, wert: null } as const;
    await tx.update(projekt).set({ status: status as ProjektStatus, geaendertAm: new Date() }).where(eq(projekt.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "projekt_status", objektTyp: "projekt", objektId: id, details: { vorher: alt.status, nachher: status } });
    return { ok: true, wert: null } as const;
  });
}

export interface ProjektZeile {
  id: string;
  nummer: string;
  bezeichnung: string;
  status: ProjektStatus;
  endkunde: string | null;
  besteller: string | null;
  ort: string | null;
  verantwortlich: string | null;
}

async function zeilenAufbereiten(db: Db, zeilen: (typeof projekt.$inferSelect)[]): Promise<ProjektZeile[]> {
  if (zeilen.length === 0) return [];
  const rollen = await db.select().from(projektKontakt).where(inArray(projektKontakt.projektId, zeilen.map((z) => z.id)));
  const namen = await kontaktNamen(db, rollen.map((r) => r.kontaktId));
  const benutzer = await benutzerNamen(db, zeilen.map((z) => z.verantwortlichId).filter((x): x is string => x !== null));
  const name = (pid: string, r: ProjektRolle) => {
    const k = rollen.find((x) => x.projektId === pid && x.rolle === r);
    return k ? (namen.get(k.kontaktId)?.name ?? null) : null;
  };
  return zeilen.map((z) => ({
    id: z.id,
    nummer: projektnummerText(z),
    bezeichnung: z.bezeichnung,
    status: z.status,
    endkunde: name(z.id, "endkunde"),
    besteller: name(z.id, "besteller"),
    ort: z.liegenschaftOrt,
    verantwortlich: z.verantwortlichId ? (benutzer.get(z.verantwortlichId) ?? null) : null,
  }));
}

/** Projekte suchen (Bezeichnung, Ort, Laufnummer), optional nach Status und Jahr; neueste zuerst. */
export async function projektListe(db: Db, filter: { suche?: string; status?: string; jahr?: number } = {}): Promise<ProjektZeile[]> {
  const s = (filter.suche ?? "").trim();
  const b: (SQL | undefined)[] = [];
  if (s) {
    const zahl = /^\d+$/.test(s) ? Number(s) : null;
    b.push(or(ilike(projekt.bezeichnung, `%${s}%`), ilike(projekt.liegenschaftOrt, `%${s}%`), zahl !== null ? eq(projekt.laufnummer, zahl) : undefined));
  }
  if (filter.status && (PROJEKT_STATUS as readonly string[]).includes(filter.status)) b.push(eq(projekt.status, filter.status as ProjektStatus));
  if (filter.jahr) b.push(eq(projekt.jahr, filter.jahr));
  const zeilen = await db
    .select()
    .from(projekt)
    .where(and(...b))
    .orderBy(desc(projekt.jahr), desc(projekt.laufnummer), asc(projekt.index))
    .limit(300);
  return zeilenAufbereiten(db, zeilen);
}

/** Projekte, in denen ein Kontakt eine Rolle hat (für die Kontakt-Detailseite). */
export async function projekteZuKontakt(db: Db, kontaktId: string): Promise<(ProjektZeile & { rollen: ProjektRolle[] })[]> {
  const r = await db.select().from(projektKontakt).where(eq(projektKontakt.kontaktId, kontaktId));
  if (r.length === 0) return [];
  const zeilen = await db
    .select()
    .from(projekt)
    .where(inArray(projekt.id, [...new Set(r.map((x) => x.projektId))]))
    .orderBy(desc(projekt.jahr), desc(projekt.laufnummer));
  return (await zeilenAufbereiten(db, zeilen)).map((z) => ({ ...z, rollen: r.filter((x) => x.projektId === z.id).map((x) => x.rolle) }));
}

export async function projektLesen(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [p] = await db.select().from(projekt).where(eq(projekt.id, id)).limit(1);
  if (!p) return null;
  const rollen = await db.select().from(projektKontakt).where(eq(projektKontakt.projektId, id));
  const namen = await kontaktNamen(db, rollen.map((r) => r.kontaktId));
  const verantwortlich = p.verantwortlichId ? ((await benutzerNamen(db, [p.verantwortlichId])).get(p.verantwortlichId) ?? null) : null;
  const kontakte = Object.fromEntries(
    PROJEKT_ROLLEN.map((r) => {
      const k = rollen.find((x) => x.rolle === r);
      return [r, k ? { id: k.kontaktId, nummer: namen.get(k.kontaktId)?.nummer ?? null, name: namen.get(k.kontaktId)?.name ?? "?" } : null];
    }),
  ) as Record<ProjektRolle, { id: string; nummer: number | null; name: string } | null>;
  // Fachpartner bekommt Offerte, AB und Rechnung (CLAUDE.md Fachbegriffe); ohne eigene Rolle gilt: Rechnung an Besteller,
  // sonst Endkunde; Lieferung an Endkunde (Liegenschaft).
  const rechnungAn = kontakte.rechnung ?? kontakte.besteller ?? kontakte.endkunde;
  const lieferungAn = kontakte.lieferung ?? kontakte.endkunde;
  return { ...p, nummer: projektnummerText(p), kontakte, rechnungAn, lieferungAn, verantwortlich };
}

/** Für die Übersicht: Anzahl Projekte je Status. */
export async function projekteJeStatus(db: Db): Promise<Record<ProjektStatus, number>> {
  const r = await db.select({ status: projekt.status, n: count() }).from(projekt).groupBy(projekt.status);
  const z = Object.fromEntries(PROJEKT_STATUS.map((s) => [s, 0])) as Record<ProjektStatus, number>;
  for (const x of r) z[x.status] = x.n;
  return z;
}

/** Für die Übersicht: laufende Projekte, für die jemand zuständig ist (ohne abgeschlossene und verlorene). */
export async function meineProjekte(db: Db, benutzerId: string, limit = 8): Promise<ProjektZeile[]> {
  const zeilen = await db
    .select()
    .from(projekt)
    .where(and(eq(projekt.verantwortlichId, benutzerId), notInArray(projekt.status, ["abgeschlossen", "verloren"])))
    .orderBy(desc(projekt.geaendertAm))
    .limit(limit);
  return zeilenAufbereiten(db, zeilen);
}

/** Projektnummer und Bezeichnung zu ids (für andere Module, z. B. Auftragszeit). */
export async function projekteKurz(db: Db, ids: string[]): Promise<Map<string, { nummer: string; bezeichnung: string }>> {
  const g = [...new Set(ids)].filter((i) => /^[0-9a-f-]{36}$/i.test(i));
  if (g.length === 0) return new Map();
  const zeilen = await db.select().from(projekt).where(inArray(projekt.id, g));
  return new Map(zeilen.map((z) => [z.id, { nummer: projektnummerText(z), bezeichnung: z.bezeichnung }]));
}
