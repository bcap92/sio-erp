import { arbeitsgang, arbeitsplan, arbeitsplatz, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, count, eq, ne } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { artikelLesen, artikelNachNummer } from "../material/artikel";

/**
 * Stammdaten für Werkauftrag und Planung (Soll-Konzept): Arbeitsplätze/Maschinen mit Wochenkapazität,
 * Arbeitspläne je Produkt mit Arbeitsgängen und Vorgabezeiten. Pflege durch wer «Werkauftrag/Planung» bearbeiten darf
 * (Auftragsabwicklung/AVOR, Administrator). Keine stillen Standardwerte: Kapazität und Zeiten sind Pflichtangaben.
 */

const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung für Werkauftrag/Planung." } as const;
const UUID = /^[0-9a-f-]{36}$/i;

function darfPflegen(wer: Ausfuehrend) {
  return darf(wer.rollen, "werkauftrag_planung", "bearbeiten");
}

// ---------- Arbeitsplätze ----------

export interface ArbeitsplatzZeile {
  id: string;
  kuerzel: string;
  bezeichnung: string;
  maschine: boolean;
  kapazitaetMinutenWoche: number;
  aktiv: boolean;
}

export interface ArbeitsplatzEingabe {
  id?: string;
  kuerzel: string;
  bezeichnung: string;
  maschine: boolean;
  kapazitaetMinutenWoche: number | null;
}

export async function arbeitsplaetzeListe(db: Db, nurAktive = false): Promise<ArbeitsplatzZeile[]> {
  return db
    .select({
      id: arbeitsplatz.id,
      kuerzel: arbeitsplatz.kuerzel,
      bezeichnung: arbeitsplatz.bezeichnung,
      maschine: arbeitsplatz.maschine,
      kapazitaetMinutenWoche: arbeitsplatz.kapazitaetMinutenWoche,
      aktiv: arbeitsplatz.aktiv,
    })
    .from(arbeitsplatz)
    .where(nurAktive ? eq(arbeitsplatz.aktiv, true) : undefined)
    .orderBy(asc(arbeitsplatz.kuerzel));
}

export async function arbeitsplatzSpeichern(db: Db, wer: Ausfuehrend, e: ArbeitsplatzEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfPflegen(wer)) return KEINE_BERECHTIGUNG;
  const kuerzel = e.kuerzel.trim().toUpperCase();
  const bezeichnung = e.bezeichnung.trim();
  if (!kuerzel || kuerzel.length > 10 || /\s/.test(kuerzel)) return { ok: false, fehler: "Kürzel: 1 bis 10 Zeichen ohne Leerzeichen." };
  if (!bezeichnung) return { ok: false, fehler: "Bezeichnung fehlt." };
  const kap = e.kapazitaetMinutenWoche;
  if (kap === null || !Number.isInteger(kap) || kap < 0 || kap > 7 * 24 * 60) return { ok: false, fehler: "Kapazität je Woche: 0 bis 168 Stunden." };
  if (e.id !== undefined && !UUID.test(e.id)) return { ok: false, fehler: "Arbeitsplatz nicht gefunden." };
  return db.transaction(async (tx) => {
    const doppelt = await tx
      .select({ id: arbeitsplatz.id })
      .from(arbeitsplatz)
      .where(e.id ? and(eq(arbeitsplatz.kuerzel, kuerzel), ne(arbeitsplatz.id, e.id)) : eq(arbeitsplatz.kuerzel, kuerzel));
    if (doppelt.length) return { ok: false, fehler: `Kürzel ${kuerzel} gibt es schon.` } as const;
    const werte = { kuerzel, bezeichnung, maschine: e.maschine, kapazitaetMinutenWoche: kap };
    let id: string;
    if (e.id) {
      const r = await tx.update(arbeitsplatz).set(werte).where(eq(arbeitsplatz.id, e.id)).returning({ id: arbeitsplatz.id });
      if (!r[0]) return { ok: false, fehler: "Arbeitsplatz nicht gefunden." } as const;
      id = r[0].id;
    } else {
      const r = await tx.insert(arbeitsplatz).values(werte).returning({ id: arbeitsplatz.id });
      id = r[0]!.id;
    }
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: e.id ? "arbeitsplatz_geaendert" : "arbeitsplatz_angelegt", objektTyp: "arbeitsplatz", objektId: id, details: werte });
    return { ok: true, wert: { id } } as const;
  });
}

export async function arbeitsplatzAktivSetzen(db: Db, wer: Ausfuehrend, id: string, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darfPflegen(wer)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(id)) return { ok: false, fehler: "Arbeitsplatz nicht gefunden." };
  return db.transaction(async (tx) => {
    const r = await tx.update(arbeitsplatz).set({ aktiv }).where(eq(arbeitsplatz.id, id)).returning({ id: arbeitsplatz.id });
    if (!r.length) return { ok: false, fehler: "Arbeitsplatz nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: aktiv ? "arbeitsplatz_aktiviert" : "arbeitsplatz_deaktiviert", objektTyp: "arbeitsplatz", objektId: id });
    return { ok: true, wert: null } as const;
  });
}

// ---------- Arbeitspläne ----------

export interface ArbeitsplanZeile {
  id: string;
  bezeichnung: string;
  artikel: { id: string; nummer: string; bezeichnung: string } | null;
  aktiv: boolean;
  arbeitsgaenge: number;
}

export interface ArbeitsgangZeile {
  id: string;
  position: number;
  bezeichnung: string;
  arbeitsplatzId: string;
  arbeitsplatz: string;
  ruestzeitSekunden: number;
  stueckzeitSekunden: number;
}

async function artikelKurz(db: Db, id: string | null) {
  if (!id) return null;
  const a = await artikelLesen(db, id);
  return a ? { id: a.id, nummer: a.nummer, bezeichnung: a.bezeichnung } : null;
}

export async function arbeitsplaeneListe(db: Db): Promise<ArbeitsplanZeile[]> {
  const plaene = await db.select().from(arbeitsplan).orderBy(asc(arbeitsplan.bezeichnung));
  const anzahl = await db.select({ planId: arbeitsgang.arbeitsplanId, n: count() }).from(arbeitsgang).groupBy(arbeitsgang.arbeitsplanId);
  const jePlan = new Map(anzahl.map((a) => [a.planId, a.n]));
  const zeilen: ArbeitsplanZeile[] = [];
  for (const p of plaene) {
    zeilen.push({ id: p.id, bezeichnung: p.bezeichnung, artikel: await artikelKurz(db, p.artikelId), aktiv: p.aktiv, arbeitsgaenge: jePlan.get(p.id) ?? 0 });
  }
  return zeilen;
}

export async function arbeitsplanLesen(db: Db, id: string): Promise<(Omit<ArbeitsplanZeile, "arbeitsgaenge"> & { gaenge: ArbeitsgangZeile[] }) | null> {
  if (!UUID.test(id)) return null;
  const [p] = await db.select().from(arbeitsplan).where(eq(arbeitsplan.id, id)).limit(1);
  if (!p) return null;
  const gaenge = await db
    .select({
      id: arbeitsgang.id,
      position: arbeitsgang.position,
      bezeichnung: arbeitsgang.bezeichnung,
      arbeitsplatzId: arbeitsgang.arbeitsplatzId,
      arbeitsplatz: arbeitsplatz.kuerzel,
      ruestzeitSekunden: arbeitsgang.ruestzeitSekunden,
      stueckzeitSekunden: arbeitsgang.stueckzeitSekunden,
    })
    .from(arbeitsgang)
    .innerJoin(arbeitsplatz, eq(arbeitsplatz.id, arbeitsgang.arbeitsplatzId))
    .where(eq(arbeitsgang.arbeitsplanId, id))
    .orderBy(asc(arbeitsgang.position));
  return { id: p.id, bezeichnung: p.bezeichnung, artikel: await artikelKurz(db, p.artikelId), aktiv: p.aktiv, gaenge };
}

export interface ArbeitsplanEingabe {
  id?: string;
  bezeichnung: string;
  /** Artikelnummer des Produkts; leer = ohne Artikel */
  artikelnummer: string;
  aktiv?: boolean;
}

export async function arbeitsplanSpeichern(db: Db, wer: Ausfuehrend, e: ArbeitsplanEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfPflegen(wer)) return KEINE_BERECHTIGUNG;
  const bezeichnung = e.bezeichnung.trim();
  if (!bezeichnung) return { ok: false, fehler: "Bezeichnung fehlt." };
  if (e.id !== undefined && !UUID.test(e.id)) return { ok: false, fehler: "Arbeitsplan nicht gefunden." };
  let artikelId: string | null = null;
  if (e.artikelnummer.trim()) {
    const a = await artikelNachNummer(db, e.artikelnummer);
    if (!a) return { ok: false, fehler: `Artikel ${e.artikelnummer.trim()} gibt es nicht.` };
    artikelId = a.id;
  }
  return db.transaction(async (tx) => {
    const gleicherName = await tx
      .select({ id: arbeitsplan.id })
      .from(arbeitsplan)
      .where(e.id ? and(eq(arbeitsplan.bezeichnung, bezeichnung), ne(arbeitsplan.id, e.id)) : eq(arbeitsplan.bezeichnung, bezeichnung));
    if (gleicherName.length) return { ok: false, fehler: `Arbeitsplan «${bezeichnung}» gibt es schon.` } as const;
    if (artikelId) {
      const belegt = await tx
        .select({ b: arbeitsplan.bezeichnung })
        .from(arbeitsplan)
        .where(e.id ? and(eq(arbeitsplan.artikelId, artikelId), ne(arbeitsplan.id, e.id)) : eq(arbeitsplan.artikelId, artikelId));
      if (belegt[0]) return { ok: false, fehler: `Der Artikel hat schon den Arbeitsplan «${belegt[0].b}».` } as const;
    }
    const werte = { bezeichnung, artikelId, ...(e.aktiv === undefined ? {} : { aktiv: e.aktiv }), geaendertAm: new Date() };
    let id: string;
    if (e.id) {
      const r = await tx.update(arbeitsplan).set(werte).where(eq(arbeitsplan.id, e.id)).returning({ id: arbeitsplan.id });
      if (!r[0]) return { ok: false, fehler: "Arbeitsplan nicht gefunden." } as const;
      id = r[0].id;
    } else {
      const r = await tx.insert(arbeitsplan).values(werte).returning({ id: arbeitsplan.id });
      id = r[0]!.id;
    }
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: e.id ? "arbeitsplan_geaendert" : "arbeitsplan_angelegt", objektTyp: "arbeitsplan", objektId: id, details: { bezeichnung, artikelId } });
    return { ok: true, wert: { id } } as const;
  });
}

export interface ArbeitsgangEingabe {
  arbeitsplanId: string;
  id?: string;
  position: number | null;
  bezeichnung: string;
  arbeitsplatzId: string;
  ruestzeitSekunden: number | null;
  stueckzeitSekunden: number | null;
}

export async function arbeitsgangSpeichern(db: Db, wer: Ausfuehrend, e: ArbeitsgangEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfPflegen(wer)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(e.arbeitsplanId) || (e.id !== undefined && !UUID.test(e.id))) return { ok: false, fehler: "Arbeitsplan nicht gefunden." };
  const bezeichnung = e.bezeichnung.trim();
  if (!bezeichnung) return { ok: false, fehler: "Bezeichnung des Arbeitsgangs fehlt." };
  if (e.position === null || !Number.isInteger(e.position) || e.position < 1 || e.position > 9999) return { ok: false, fehler: "Position: ganze Zahl 1 bis 9999." };
  for (const [name, w] of [["Rüstzeit", e.ruestzeitSekunden], ["Stückzeit", e.stueckzeitSekunden]] as const) {
    if (w === null || !Number.isInteger(w) || w < 0) return { ok: false, fehler: `${name} fehlt oder ist ungültig.` };
  }
  if (!UUID.test(e.arbeitsplatzId)) return { ok: false, fehler: "Arbeitsplatz wählen." };
  return db.transaction(async (tx) => {
    const [plan] = await tx.select({ id: arbeitsplan.id }).from(arbeitsplan).where(eq(arbeitsplan.id, e.arbeitsplanId));
    if (!plan) return { ok: false, fehler: "Arbeitsplan nicht gefunden." } as const;
    const [platz] = await tx.select({ aktiv: arbeitsplatz.aktiv }).from(arbeitsplatz).where(eq(arbeitsplatz.id, e.arbeitsplatzId));
    if (!platz) return { ok: false, fehler: "Arbeitsplatz wählen." } as const;
    if (!platz.aktiv) return { ok: false, fehler: "Der Arbeitsplatz ist deaktiviert." } as const;
    const gleichePos = await tx
      .select({ id: arbeitsgang.id })
      .from(arbeitsgang)
      .where(
        e.id
          ? and(eq(arbeitsgang.arbeitsplanId, e.arbeitsplanId), eq(arbeitsgang.position, e.position!), ne(arbeitsgang.id, e.id))
          : and(eq(arbeitsgang.arbeitsplanId, e.arbeitsplanId), eq(arbeitsgang.position, e.position!)),
      );
    if (gleichePos.length) return { ok: false, fehler: `Position ${e.position} ist schon vergeben.` } as const;
    const werte = {
      arbeitsplanId: e.arbeitsplanId,
      position: e.position!,
      bezeichnung,
      arbeitsplatzId: e.arbeitsplatzId,
      ruestzeitSekunden: e.ruestzeitSekunden!,
      stueckzeitSekunden: e.stueckzeitSekunden!,
    };
    let id: string;
    if (e.id) {
      const r = await tx
        .update(arbeitsgang)
        .set(werte)
        .where(and(eq(arbeitsgang.id, e.id), eq(arbeitsgang.arbeitsplanId, e.arbeitsplanId)))
        .returning({ id: arbeitsgang.id });
      if (!r[0]) return { ok: false, fehler: "Arbeitsgang nicht gefunden." } as const;
      id = r[0].id;
    } else {
      const r = await tx.insert(arbeitsgang).values(werte).returning({ id: arbeitsgang.id });
      id = r[0]!.id;
    }
    await tx.update(arbeitsplan).set({ geaendertAm: new Date() }).where(eq(arbeitsplan.id, e.arbeitsplanId));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: e.id ? "arbeitsgang_geaendert" : "arbeitsgang_angelegt", objektTyp: "arbeitsplan", objektId: e.arbeitsplanId, details: werte });
    return { ok: true, wert: { id } } as const;
  });
}

export async function arbeitsgangEntfernen(db: Db, wer: Ausfuehrend, arbeitsplanId: string, id: string): Promise<Ergebnis<null>> {
  if (!darfPflegen(wer)) return KEINE_BERECHTIGUNG;
  if (!UUID.test(arbeitsplanId) || !UUID.test(id)) return { ok: false, fehler: "Arbeitsgang nicht gefunden." };
  return db.transaction(async (tx) => {
    const r = await tx.delete(arbeitsgang).where(and(eq(arbeitsgang.id, id), eq(arbeitsgang.arbeitsplanId, arbeitsplanId))).returning({ p: arbeitsgang.position });
    if (!r[0]) return { ok: false, fehler: "Arbeitsgang nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "arbeitsgang_entfernt", objektTyp: "arbeitsplan", objektId: arbeitsplanId, details: { position: r[0].p } });
    return { ok: true, wert: null } as const;
  });
}

// ---------- Berechnung ----------

/**
 * Vorgabezeit eines Arbeitsgangs für eine Auftragsmenge (in Tausendsteln, wie in Belegpositionen):
 * Rüstzeit + Stückzeit × Menge, auf ganze Sekunden aufgerundet.
 */
export function vorgabezeitSekunden(g: { ruestzeitSekunden: number; stueckzeitSekunden: number }, mengeTausendstel: number): number {
  if (!Number.isInteger(mengeTausendstel) || mengeTausendstel < 0) throw new Error("Menge ungültig");
  return g.ruestzeitSekunden + Math.ceil((g.stueckzeitSekunden * mengeTausendstel) / 1000);
}

/** Minuten mit höchstens einer Nachkommastelle (Eingabe «2,5») in Sekunden; leer = null. */
export function minutenZuSekunden(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  if (!/^\d+(\.\d)?$/.test(t)) return NaN;
  return Math.round(Number(t) * 60);
}

/** Sekunden als Minuten-Text, z. B. 150 -> «2.5». */
export function sekundenAlsMinuten(s: number): string {
  const m = s / 60;
  return Number.isInteger(m) ? String(m) : (Math.round(m * 10) / 10).toFixed(1);
}
