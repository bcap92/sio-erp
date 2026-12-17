import { beleg, belegPosition, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, desc, eq, max, ne } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { basispunkteAnzeigen, kontaktNamen, kontaktRabatt, kontaktZahlungsfrist } from "../kontakte/kontakte";
import { aktuellerPreis, artikelLesen, heute } from "../material/artikel";
import { vorgabeWertLesen } from "../material/vorgaben";
import { projektLesen, projektStatusSetzen } from "../projekte/projekte";
import { werkauftragAnlegen, type AbDaten } from "../planung/werkauftrag";
import { belegtotal, positionsbetrag, teileGerundet, type Belegtotal } from "./berechnung";

/**
 * Belege: Offerte (diese Etappe), danach AB, Rechnung usw. Ein Beleg ist «Entwurf», solange er bearbeitet wird;
 * abgeschlossene Belege sind unveränderlich (Soll-Konzept: Varianten und Revisionen bleiben nachvollziehbar).
 * Rechte: Bereich «Belege».
 */

export const BELEG_ART_NAMEN = {
  offerte: "Offerte",
  auftragsbestaetigung: "Auftragsbestätigung",
  vorauszahlung: "Anzahlungsrechnung",
  akonto: "Akontorechnung",
  lieferschein: "Lieferschein",
  rechnung: "Rechnung",
  gutschrift: "Gutschrift",
} as const;
export const BELEG_STATUS_NAMEN = { entwurf: "Entwurf", abgeschlossen: "Abgeschlossen", storniert: "Storniert" } as const;

export const MWST_SCHLUESSEL = "kalkulation.mwst_normalsatz";
export const ZAHLUNGSFRIST_SCHLUESSEL = "kalkulation.zahlungsfrist_tage";
/** Belegarten mit Zahlungsfrist */
const RECHNUNGEN = new Set<string>(["vorauszahlung", "akonto", "rechnung"]);
const KEINE_BERECHTIGUNG = { ok: false, fehler: "Keine Berechtigung, Belege zu bearbeiten." } as const;

/** Prozentwert aus den Vorgaben («8.1») in Hundertstelprozent (810); Fehler, wenn er fehlt. */
export async function mwstSatzBp(db: Db, stichtag: string): Promise<number | { fehler: string }> {
  let wert: string;
  try {
    wert = await vorgabeWertLesen(db, MWST_SCHLUESSEL, stichtag);
  } catch {
    return { fehler: "MWST-Satz fehlt: bitte unter Verwaltung › Vorgabewerte erfassen (Administrator)." };
  }
  const m = /^(\d{1,3})(?:\.(\d+))?$/.exec(wert);
  const nach = (m?.[2] ?? "").replace(/0+$/, "");
  if (!m || nach.length > 2) return { fehler: `MWST-Satz ${wert} ist ungültig.` };
  const bp = Number(m[1]) * 100 + Number(nach.padEnd(2, "0"));
  return bp > 10000 ? { fehler: `MWST-Satz ${wert} ist ungültig.` } : bp;
}

/**
 * Zahlungsfrist in Tagen: eigene Frist des Fachpartners, sonst die allgemeine Frist aus den Vorgaben
 * (Entscheid Burak 16.12.2026). Fehlt beides, gibt es keine Rechnung (keine stillen Standardwerte).
 */
export async function zahlungsfrist(db: Db, empfaengerId: string, stichtag: string): Promise<number | { fehler: string }> {
  const eigen = await kontaktZahlungsfrist(db, empfaengerId);
  if (eigen !== null) return eigen;
  let wert: string;
  try {
    wert = await vorgabeWertLesen(db, ZAHLUNGSFRIST_SCHLUESSEL, stichtag);
  } catch {
    return { fehler: "Allgemeine Zahlungsfrist fehlt: bitte unter Verwaltung › Vorgabewerte erfassen (Administrator)." };
  }
  if (!/^\d{1,3}$/.test(wert.trim()) || Number(wert) > 365) return { fehler: `Allgemeine Zahlungsfrist ${wert} ist ungültig (ganze Tage).` };
  return Number(wert);
}

/** Fälligkeitsdatum (ISO) = Belegdatum + Frist */
export function faelligAm(datum: string, tage: number): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}

export async function offerteAnlegen(db: Db, wer: Ausfuehrend, projektId: string): Promise<Ergebnis<{ id: string; nummer: number }>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const p = await projektLesen(db, projektId);
  if (!p) return { ok: false, fehler: "Projekt nicht gefunden." };
  const empfaenger = p.rechnungAn;
  if (!empfaenger) return { ok: false, fehler: "Projekt hat keinen Empfänger." };
  const datum = heute();
  const satz = await mwstSatzBp(db, datum);
  if (typeof satz === "object") return { ok: false, fehler: satz.fehler };
  const rabattBp = p.kontakte.besteller?.id === empfaenger.id ? await kontaktRabatt(db, empfaenger.id) : 0;
  const neu = await db.transaction(async (tx) => {
    const [b] = await tx
      .insert(beleg)
      .values({ art: "offerte", projektId, empfaengerId: empfaenger.id, datum, titel: p.bezeichnung, rabattBp, mwstSatzBp: satz, erstelltVon: wer.id })
      .returning({ id: beleg.id, nummer: beleg.nummer });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "beleg_angelegt", objektTyp: "beleg", objektId: b!.id, details: { art: "offerte", nummer: b!.nummer, projektId } });
    return b!;
  });
  // Prozess statt Häkchen: die erste Offerte setzt eine Anfrage auf «Offerte»
  if (p.status === "anfrage" && darf(wer.rollen, "kontakte_projekte", "bearbeiten")) await projektStatusSetzen(db, wer, projektId, "offerte");
  return { ok: true, wert: neu };
}

async function entwurf(db: Db, belegId: string) {
  const [b] = await db.select().from(beleg).where(eq(beleg.id, belegId)).limit(1);
  if (!b) return { fehler: "Beleg nicht gefunden." } as const;
  if (b.status !== "entwurf") return { fehler: "Beleg ist abgeschlossen und kann nicht mehr geändert werden." } as const;
  return { beleg: b } as const;
}

export interface PositionEingabe {
  artikelId?: string | null;
  text?: string | null;
  mengeTausendstel: number;
  einheit?: string | null;
  /** leer = Kalkulationspreis des Artikels am Belegdatum */
  einzelpreisRappen?: number | null;
  rabattBp?: number;
}

export async function positionHinzufuegen(db: Db, wer: Ausfuehrend, belegId: string, e: PositionEingabe): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const g = await entwurf(db, belegId);
  if ("fehler" in g) return { ok: false, fehler: g.fehler! };
  if (!Number.isSafeInteger(e.mengeTausendstel) || e.mengeTausendstel === 0) return { ok: false, fehler: "Menge fehlt." };
  const rabattBp = e.rabattBp ?? 0;
  if (!Number.isSafeInteger(rabattBp) || rabattBp < 0 || rabattBp > 10000) return { ok: false, fehler: "Rabatt zwischen 0 und 100 %." };
  let text = (e.text ?? "").trim();
  let einheit = (e.einheit ?? "").trim();
  let preis = e.einzelpreisRappen ?? null;
  if (e.artikelId) {
    const a = await artikelLesen(db, e.artikelId);
    if (!a) return { ok: false, fehler: "Artikel nicht gefunden." };
    text ||= a.bezeichnung;
    einheit ||= a.einheit;
    if (preis === null) {
      preis = await aktuellerPreis(db, a.id, "kalkulation", g.beleg.datum);
      if (preis === null) return { ok: false, fehler: `Artikel ${a.nummer} hat keinen Kalkulationspreis am ${g.beleg.datum}.` };
    }
  }
  if (!text) return { ok: false, fehler: "Text fehlt." };
  if (!einheit) return { ok: false, fehler: "Einheit fehlt." };
  if (preis === null || !Number.isSafeInteger(preis)) return { ok: false, fehler: "Preis fehlt." };
  const werte = { artikelId: e.artikelId || null, text, einheit, mengeTausendstel: e.mengeTausendstel, einzelpreisRappen: preis, rabattBp };
  return db.transaction(async (tx) => {
    const [m] = await tx.select({ m: max(belegPosition.pos) }).from(belegPosition).where(eq(belegPosition.belegId, belegId));
    const pos = (m?.m ?? 0) + 10;
    await tx.insert(belegPosition).values({ belegId, pos, ...werte });
    await tx.update(beleg).set({ geaendertAm: new Date() }).where(eq(beleg.id, belegId));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "beleg_position_neu", objektTyp: "beleg", objektId: belegId, details: { pos, ...werte } });
    return { ok: true, wert: null } as const;
  });
}

export async function positionEntfernen(db: Db, wer: Ausfuehrend, belegId: string, positionId: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const g = await entwurf(db, belegId);
  if ("fehler" in g) return { ok: false, fehler: g.fehler! };
  return db.transaction(async (tx) => {
    const r = await tx.delete(belegPosition).where(and(eq(belegPosition.id, positionId), eq(belegPosition.belegId, belegId))).returning();
    if (r.length === 0) return { ok: false, fehler: "Position nicht gefunden." } as const;
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "beleg_position_entfernt", objektTyp: "beleg", objektId: belegId, details: { ...r[0]!, id: undefined } });
    return { ok: true, wert: null } as const;
  });
}

export async function belegKopfAendern(
  db: Db,
  wer: Ausfuehrend,
  belegId: string,
  e: { titel: string; einleitung?: string | null; schluss?: string | null; rabattBp: number; liefertermin?: string | null },
): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const g = await entwurf(db, belegId);
  if ("fehler" in g) return { ok: false, fehler: g.fehler! };
  const titel = e.titel.trim();
  if (!titel) return { ok: false, fehler: "Titel fehlt." };
  if (!Number.isSafeInteger(e.rabattBp) || e.rabattBp < 0 || e.rabattBp > 10000) return { ok: false, fehler: "Rabatt zwischen 0 und 100 %." };
  const liefertermin = e.liefertermin?.trim() || null;
  if (liefertermin !== null) {
    if (g.beleg.art !== "auftragsbestaetigung") return { ok: false, fehler: "Ein Liefertermin gehört nur auf die Auftragsbestätigung." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(liefertermin) || Number.isNaN(Date.parse(`${liefertermin}T00:00:00Z`))) return { ok: false, fehler: "Liefertermin ungültig." };
  }
  const neu = { titel, einleitung: e.einleitung?.trim() || null, schluss: e.schluss?.trim() || null, rabattBp: e.rabattBp, ...(e.liefertermin === undefined ? {} : { liefertermin }) };
  await db.transaction(async (tx) => {
    await tx.update(beleg).set({ ...neu, geaendertAm: new Date() }).where(eq(beleg.id, belegId));
    const alt = g.beleg;
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "beleg_kopf_geaendert",
      objektTyp: "beleg",
      objektId: belegId,
      details: { vorher: { titel: alt.titel, einleitung: alt.einleitung, schluss: alt.schluss, rabattBp: alt.rabattBp, liefertermin: alt.liefertermin }, nachher: neu },
    });
  });
  return { ok: true, wert: null };
}

/** Welche Belege aus einem abgeschlossenen Beleg entstehen dürfen (Soll-Konzept: Offerte → AB → …). */
export const FOLGEBELEGE: Partial<Record<keyof typeof BELEG_ART_NAMEN, readonly (keyof typeof BELEG_ART_NAMEN)[]>> = {
  offerte: ["offerte", "auftragsbestaetigung"],
  // Entscheid Burak 16.12.2026: situationsabhängig Anzahlung + Schlussrechnung oder nur Schlussrechnung;
  // die Rechnung hängt nicht an einer Montage (Hauptgeschäft Systemhersteller)
  auftragsbestaetigung: ["vorauszahlung", "rechnung"],
};

/** Von diesen Arten darf es je Quelle mehrere geben (mehrere Anzahlungen). */
const MEHRFACH = new Set<string>(["vorauszahlung"]);

/**
 * Neuer Beleg aus einem abgeschlossenen: Kopf, Rabatt und Positionen (mit den vereinbarten Preisen) werden übernommen,
 * Datum und MWST-Satz gelten neu ab heute. Offerte → Offerte ergibt eine neue Variante, Offerte → AB die Auftragsbestätigung.
 */
export async function folgebelegAnlegen(
  db: Db,
  wer: Ausfuehrend,
  quelleId: string,
  art: keyof typeof BELEG_ART_NAMEN,
  optionen: { anzahlungBp?: number } = {},
): Promise<Ergebnis<{ id: string; nummer: number }>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const [q] = await db.select().from(beleg).where(eq(beleg.id, quelleId)).limit(1);
  if (!q) return { ok: false, fehler: "Beleg nicht gefunden." };
  if (q.status !== "abgeschlossen") return { ok: false, fehler: "Nur aus einem abgeschlossenen Beleg kann ein Folgebeleg entstehen." };
  if (!FOLGEBELEGE[q.art]?.includes(art)) return { ok: false, fehler: `Aus einer ${BELEG_ART_NAMEN[q.art]} kann keine ${BELEG_ART_NAMEN[art]} entstehen.` };
  // Doppelklick und Doppelerfassung verhindern: je Quelle höchstens ein gültiger Folgebeleg derselben Art
  const [schon] = MEHRFACH.has(art)
    ? []
    : await db
        .select({ nummer: beleg.nummer })
        .from(beleg)
        .where(and(eq(beleg.vorgaengerId, q.id), eq(beleg.art, art), ne(beleg.status, "storniert")))
        .limit(1);
  if (schon) return { ok: false, fehler: `Aus diesem Beleg gibt es bereits die ${BELEG_ART_NAMEN[art]} ${schon.nummer}.` };
  const datum = heute();
  const satz = await mwstSatzBp(db, datum);
  if (typeof satz === "object") return { ok: false, fehler: satz.fehler };
  let zahlungsfristTage: number | null = null;
  if (RECHNUNGEN.has(art)) {
    const f = await zahlungsfrist(db, q.empfaengerId, datum);
    if (typeof f === "object") return { ok: false, fehler: f.fehler };
    zahlungsfristTage = f;
  }
  const quellPositionen = await db.select().from(belegPosition).where(eq(belegPosition.belegId, q.id)).orderBy(asc(belegPosition.pos));
  type Neu = Omit<typeof belegPosition.$inferInsert, "belegId" | "pos"> & { pos?: number };
  let positionen: Neu[] = quellPositionen.map((p) => ({
    pos: p.pos,
    artikelId: p.artikelId,
    text: p.text,
    mengeTausendstel: p.mengeTausendstel,
    einheit: p.einheit,
    einzelpreisRappen: p.einzelpreisRappen,
    rabattBp: p.rabattBp,
    anzahlungBelegId: p.anzahlungBelegId,
  }));
  let rabattBp = q.rabattBp;

  if (art === "vorauszahlung") {
    // Anzahlung: Prozent vom Netto der AB (nach Rabatt), MWST kommt auf der Anzahlungsrechnung dazu
    const bp = optionen.anzahlungBp;
    if (bp === undefined || !Number.isSafeInteger(bp) || bp <= 0 || bp > 10000) return { ok: false, fehler: "Anzahlung in % (grösser 0, höchstens 100) angeben." };
    const netto = belegtotal(quellPositionen, q.rabattBp, q.mwstSatzBp).netto;
    positionen = [
      {
        pos: 10,
        text: `Anzahlung ${basispunkteAnzeigen(bp)} gemäss ${BELEG_ART_NAMEN[q.art]} ${q.nummer}`,
        mengeTausendstel: 1000,
        einheit: "pauschal",
        einzelpreisRappen: teileGerundet(netto * bp, 10000),
        rabattBp: 0,
      },
    ];
    rabattBp = 0;
  }

  if (art === "rechnung") {
    // Schlussrechnung: abgeschlossene Anzahlungen zu dieser AB netto abziehen
    const anz = await db
      .select()
      .from(beleg)
      .where(and(eq(beleg.vorgaengerId, q.id), eq(beleg.art, "vorauszahlung"), ne(beleg.status, "storniert")))
      .orderBy(asc(beleg.nummer));
    const offen = anz.find((a) => a.status !== "abgeschlossen");
    if (offen) return { ok: false, fehler: `Anzahlungsrechnung ${offen.nummer} ist noch nicht abgeschlossen.` };
    let pos = Math.max(0, ...positionen.map((p) => p.pos ?? 0));
    for (const a of anz) {
      const ap = await db.select().from(belegPosition).where(eq(belegPosition.belegId, a.id));
      pos += 10;
      positionen.push({
        pos,
        text: `abzüglich Anzahlungsrechnung ${a.nummer} vom ${a.datum}`,
        mengeTausendstel: 1000,
        einheit: "pauschal",
        einzelpreisRappen: -belegtotal(ap, a.rabattBp, a.mwstSatzBp).netto,
        rabattBp: 0,
        anzahlungBelegId: a.id,
      });
    }
  }

  return db.transaction(async (tx) => {
    const [b] = await tx
      .insert(beleg)
      .values({
        art,
        projektId: q.projektId,
        empfaengerId: q.empfaengerId,
        vorgaengerId: q.id,
        datum,
        titel: q.titel,
        einleitung: q.einleitung,
        schluss: q.schluss,
        rabattBp,
        mwstSatzBp: satz,
        zahlungsfristTage,
        erstelltVon: wer.id,
      })
      .returning({ id: beleg.id, nummer: beleg.nummer });
    if (positionen.length > 0) {
      await tx.insert(belegPosition).values(positionen.map((p, i) => ({ ...p, belegId: b!.id, pos: p.pos ?? (i + 1) * 10 })));
    }
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: "beleg_angelegt",
      objektTyp: "beleg",
      objektId: b!.id,
      details: { art, nummer: b!.nummer, projektId: q.projektId, aus: { id: q.id, nummer: q.nummer, art: q.art } },
    });
    return { ok: true, wert: b! } as const;
  });
}

/** Abschliessen: danach unveränderlich (für Änderungen wird eine neue Variante angelegt). */
export async function belegAbschliessen(db: Db, wer: Ausfuehrend, belegId: string): Promise<Ergebnis<null>> {
  if (!darf(wer.rollen, "belege", "bearbeiten")) return KEINE_BERECHTIGUNG;
  const g = await entwurf(db, belegId);
  if ("fehler" in g) return { ok: false, fehler: g.fehler! };
  const pos = await db.select({ id: belegPosition.id }).from(belegPosition).where(eq(belegPosition.belegId, belegId)).limit(1);
  if (pos.length === 0) return { ok: false, fehler: "Ein Beleg ohne Positionen kann nicht abgeschlossen werden." };
  await db.transaction(async (tx) => {
    await tx.update(beleg).set({ status: "abgeschlossen", geaendertAm: new Date() }).where(eq(beleg.id, belegId));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "beleg_abgeschlossen", objektTyp: "beleg", objektId: belegId, details: { nummer: g.beleg.nummer } });
  });
  // Die abgeschlossene AB bestätigt den Auftrag: Projekt von Anfrage/Offerte auf «Auftrag»
  if (g.beleg.art === "auftragsbestaetigung" && darf(wer.rollen, "kontakte_projekte", "bearbeiten")) {
    const p = await projektLesen(db, g.beleg.projektId);
    if (p && (p.status === "anfrage" || p.status === "offerte")) await projektStatusSetzen(db, wer, p.id, "auftrag");
  }
  // Mit der AB entsteht automatisch der Werkauftrag (Soll-Konzept; ein Werkauftrag je AB, Entscheid Burak 17.12.2026)
  if (g.beleg.art === "auftragsbestaetigung" && darf(wer.rollen, "werkauftrag_planung", "bearbeiten")) {
    const daten = await abDaten(db, belegId);
    if (daten) await werkauftragAnlegen(db, wer, daten);
  }
  // Die abgeschlossene Schlussrechnung: Projekt auf «Abgerechnet» (Montage ist nicht zwingend)
  if (g.beleg.art === "rechnung" && darf(wer.rollen, "kontakte_projekte", "bearbeiten")) {
    const p = await projektLesen(db, g.beleg.projektId);
    if (p && ["anfrage", "offerte", "auftrag", "produktion", "montage"].includes(p.status)) await projektStatusSetzen(db, wer, p.id, "abgerechnet");
  }
  return { ok: true, wert: null };
}

/** Daten einer abgeschlossenen AB für den Werkauftrag (Modul Planung). */
export async function abDaten(db: Db, abId: string): Promise<AbDaten | null> {
  if (!/^[0-9a-f-]{36}$/i.test(abId)) return null;
  const [b] = await db.select().from(beleg).where(eq(beleg.id, abId)).limit(1);
  if (!b || b.art !== "auftragsbestaetigung" || b.status !== "abgeschlossen") return null;
  const positionen = await db
    .select({ pos: belegPosition.pos, artikelId: belegPosition.artikelId, text: belegPosition.text, mengeTausendstel: belegPosition.mengeTausendstel })
    .from(belegPosition)
    .where(eq(belegPosition.belegId, abId))
    .orderBy(asc(belegPosition.pos));
  return { id: b.id, nummer: b.nummer, projektId: b.projektId, liefertermin: b.liefertermin, positionen };
}

/** Beleg mit Positionen und Total. Ohne mitPreisen (darfPreiseSehen) keine Beträge. */
export async function belegLesen(db: Db, id: string, mitPreisen = false) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [b] = await db.select().from(beleg).where(eq(beleg.id, id)).limit(1);
  if (!b) return null;
  const positionen = await db.select().from(belegPosition).where(eq(belegPosition.belegId, id)).orderBy(asc(belegPosition.pos));
  const empfaenger = (await kontaktNamen(db, [b.empfaengerId])).get(b.empfaengerId) ?? null;
  const projekt = await projektLesen(db, b.projektId);
  const verwandt = await db
    .select({ id: beleg.id, nummer: beleg.nummer, art: beleg.art, status: beleg.status, vorgaengerId: beleg.vorgaengerId })
    .from(beleg)
    .where(eq(beleg.projektId, b.projektId));
  const vorgaenger = verwandt.find((v) => v.id === b.vorgaengerId) ?? null;
  const nachfolger = verwandt.filter((v) => v.vorgaengerId === b.id).sort((x, y) => x.nummer - y.nummer);
  const total: Belegtotal | null = mitPreisen ? belegtotal(positionen, b.rabattBp, b.mwstSatzBp) : null;
  return {
    ...b,
    rabattBp: mitPreisen ? b.rabattBp : null,
    empfaenger,
    vorgaenger: vorgaenger ? { id: vorgaenger.id, nummer: vorgaenger.nummer, art: vorgaenger.art } : null,
    nachfolger: nachfolger.map((v) => ({ id: v.id, nummer: v.nummer, art: v.art, status: v.status })),
    faellig: b.zahlungsfristTage === null ? null : faelligAm(b.datum, b.zahlungsfristTage),
    folgearten: b.status === "abgeschlossen" ? [...(FOLGEBELEGE[b.art] ?? [])] : [],
    projekt: projekt ? { id: projekt.id, nummer: projekt.nummer, bezeichnung: projekt.bezeichnung } : null,
    positionen: positionen.map((p) => ({
      id: p.id,
      pos: p.pos,
      artikelId: p.artikelId,
      text: p.text,
      mengeTausendstel: p.mengeTausendstel,
      einheit: p.einheit,
      einzelpreisRappen: mitPreisen ? p.einzelpreisRappen : null,
      rabattBp: mitPreisen ? p.rabattBp : null,
      betragRappen: mitPreisen ? positionsbetrag(p) : null,
      anzahlungBelegId: p.anzahlungBelegId,
    })),
    total,
  };
}

export async function belegeZuProjekt(db: Db, projektId: string, mitPreisen = false) {
  const liste = await db.select().from(beleg).where(eq(beleg.projektId, projektId)).orderBy(desc(beleg.nummer));
  const result = [];
  for (const b of liste) {
    const pos = mitPreisen ? await db.select().from(belegPosition).where(eq(belegPosition.belegId, b.id)) : [];
    result.push({
      id: b.id,
      nummer: b.nummer,
      art: b.art,
      status: b.status,
      datum: b.datum,
      titel: b.titel,
      totalRappen: mitPreisen ? belegtotal(pos, b.rabattBp, b.mwstSatzBp).totalGerundet : null,
    });
  }
  return result;
}

/**
 * Für die Übersicht (nur mit Preisrecht): Entwürfe, offene Offerten (abgeschlossen, Projekt noch im Status Offerte),
 * im laufenden Monat fakturiert (abgeschlossene Anzahlungs- und Schlussrechnungen) und die zuletzt geänderten Belege.
 * Zahlungseingänge gibt es noch nicht; «offen» heisst hier nicht «unbezahlt».
 */
export async function belegKennzahlen(db: Db, stichtag: string) {
  const alle = await db.select().from(beleg).where(ne(beleg.status, "storniert"));
  const monat = stichtag.slice(0, 7);
  const totalVon = async (b: typeof beleg.$inferSelect) => {
    const pos = await db.select().from(belegPosition).where(eq(belegPosition.belegId, b.id));
    return belegtotal(pos, b.rabattBp, b.mwstSatzBp).totalGerundet;
  };
  const entwuerfe = alle.filter((b) => b.status === "entwurf").length;
  const offerten: (typeof beleg.$inferSelect)[] = [];
  let offertenSumme = 0;
  for (const b of alle) {
    if (b.art !== "offerte" || b.status !== "abgeschlossen" || alle.some((n) => n.vorgaengerId === b.id)) continue;
    if ((await projektLesen(db, b.projektId))?.status !== "offerte") continue;
    offerten.push(b);
    offertenSumme += await totalVon(b);
  }
  const fakturiert = alle.filter((b) => RECHNUNGEN.has(b.art) && b.status === "abgeschlossen" && b.datum.startsWith(monat));
  let fakturiertSumme = 0;
  for (const b of fakturiert) fakturiertSumme += await totalVon(b);
  const zuletzt = [...alle].sort((a, b) => b.geaendertAm.getTime() - a.geaendertAm.getTime()).slice(0, 6);
  const namen = await kontaktNamen(db, zuletzt.map((b) => b.empfaengerId));
  const letzte = [];
  for (const b of zuletzt) {
    letzte.push({ id: b.id, nummer: b.nummer, art: b.art, status: b.status, titel: b.titel, empfaenger: namen.get(b.empfaengerId)?.name ?? "", totalRappen: await totalVon(b) });
  }
  return { entwuerfe, offeneOfferten: { anzahl: offerten.length, summeRappen: offertenSumme }, fakturiertMonat: { anzahl: fakturiert.length, summeRappen: fakturiertSumme }, letzte };
}
