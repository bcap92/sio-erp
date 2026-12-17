import { KORREKTUR_JE_STOSS, PANEEL_MAX_BREITE, anlageAusJson, leereAusfuehrung, anlageKurztext, anlagePruefen, type AnlageEingabe, type AnlageRegeln } from "@sio/cover";
import { coverAnlage, coverSystem, coverSystemGlas, coverTeil, protokoll, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { artikelKurz } from "../material/artikel";
import { vorgabeMassLesen } from "../material/vorgaben";
import { projektLesen } from "../projekte/projekte";
import { ausfuehrungAuswahlPruefen } from "./auswahl";
import { systeme } from "./produktstamm";

/**
 * COVER-Anlagen am Projekt (Etappe C2): Eingabe von System, Glas, Höhe, Seiten und Paneelen.
 * Erfassen darf, wer Belege bearbeiten darf (Auftragsabwicklung, AVOR); lesen, wer Belege lesen darf.
 * Berechnet wird hier nichts; die Übernahme in die Offerte kommt mit dem Preis (C5).
 */

const UUID = /^[0-9a-f-]{36}$/i;

export function darfAnlageBearbeiten(rollen: Ausfuehrend["rollen"]): boolean {
  return darf(rollen, "belege", "bearbeiten");
}
export function darfAnlageLesen(rollen: Ausfuehrend["rollen"]): boolean {
  return darf(rollen, "belege", "lesen");
}

/** Höchste Paneelbreite (Zehntelmillimeter) aus dem Vorgabestamm; null, wenn die Vorgabe fehlt. */
export async function paneelMaxBreite(db: Db): Promise<number | null> {
  try {
    return await vorgabeMassLesen(db, PANEEL_MAX_BREITE);
  } catch {
    return null;
  }
}

/**
 * Regeln für Aufteilung und Prüfung aus dem Vorgabestamm; bei fehlender Vorgabe der Name für die Meldung
 * (keine stillen Standardwerte, CLAUDE.md Regel 9).
 */
export async function anlageRegeln(db: Db): Promise<{ ok: true; regeln: AnlageRegeln } | { ok: false; fehlt: string }> {
  const max = await paneelMaxBreite(db);
  if (max === null || max <= 0) return { ok: false, fehlt: "Paneelbreite höchstens" };
  let korrektur: number | null;
  try {
    korrektur = await vorgabeMassLesen(db, KORREKTUR_JE_STOSS);
  } catch {
    korrektur = null;
  }
  if (korrektur === null || korrektur < 0) return { ok: false, fehlt: "Korrektur Länge je Elementstoss" };
  return { ok: true, regeln: { paneelMaxBreite: max, korrekturJeStoss: korrektur } };
}

export interface AnlageSpeichernEingabe {
  id?: string;
  projektId: string;
  bezeichnung: string;
  systemId: string;
  glastypId: string;
  oberflaeche: string;
  bemerkung: string;
  eingabe: unknown;
}

export interface SystemFuerAnlage {
  id: string;
  name: string;
  aktiv: boolean;
  glastypen: { id: string; text: string; glasstaerke: number | null }[];
  /** Profilmasse aus dem Produktstamm (Zehntelmillimeter) für die 3D-Darstellung */
  untenBreite: number | null;
  untenHoehe: number | null;
  obenBreite: number | null;
  obenHoehe: number | null;
}

/** Aktive Systeme (mit inaktiv = auch die inaktiven) mit erlaubten Glastypen und Profilmassen. */
export async function systemeFuerAnlage(db: Db, mitInaktiv = false): Promise<SystemFuerAnlage[]> {
  const liste = (await systeme(db)).filter((s) => mitInaktiv || s.aktiv);
  const ids = [...new Set(liste.flatMap((s) => [s.laufprofilUnten.artikelId, s.laufprofilOben.artikelId, ...s.glastypen.map((g) => g.artikelId)]))];
  const teile = ids.length ? await db.select({ id: coverTeil.artikelId, e: coverTeil.eigenschaften }).from(coverTeil).where(inArray(coverTeil.artikelId, ids)) : [];
  const e = new Map(teile.map((t) => [t.id, t.e]));
  const wert = (id: string, k: string) => e.get(id)?.[k] ?? null;
  return liste.map((s) => ({
    id: s.id,
    name: s.aktiv ? s.name : `${s.name} (inaktiv)`,
    aktiv: s.aktiv,
    glastypen: s.glastypen.map((g) => ({ id: g.artikelId, text: `${g.nummer} ${g.bezeichnung}`, glasstaerke: wert(g.artikelId, "glasstaerke") })),
    untenBreite: wert(s.laufprofilUnten.artikelId, "breite"),
    untenHoehe: wert(s.laufprofilUnten.artikelId, "hoehe"),
    obenBreite: wert(s.laufprofilOben.artikelId, "breite"),
    obenHoehe: wert(s.laufprofilOben.artikelId, "hoehe"),
  }));
}

export async function anlageSpeichern(db: Db, wer: Ausfuehrend, e: AnlageSpeichernEingabe): Promise<Ergebnis<{ id: string }>> {
  if (!darfAnlageBearbeiten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für COVER-Anlagen." };
  const bezeichnung = e.bezeichnung.trim();
  if (!bezeichnung || bezeichnung.length > 120) return { ok: false, fehler: "Bezeichnung angeben (z. B. «Wintergarten Süd»)." };
  if (!(await projektLesen(db, e.projektId))) return { ok: false, fehler: "Projekt nicht gefunden." };
  if (e.id && !UUID.test(e.id)) return { ok: false, fehler: "Anlage nicht gefunden." };
  const bisher = e.id ? await anlageZeile(db, e.id) : null;
  if (e.id && (!bisher || bisher.projektId !== e.projektId)) return { ok: false, fehler: "Anlage nicht gefunden." };

  if (!UUID.test(e.systemId)) return { ok: false, fehler: "System wählen." };
  const [sys] = await db.select({ id: coverSystem.id, aktiv: coverSystem.aktiv }).from(coverSystem).where(eq(coverSystem.id, e.systemId));
  if (!sys) return { ok: false, fehler: "System wählen." };
  // Ein inaktives System darf eine bestehende Anlage behalten, neu gewählt werden darf es nicht.
  if (!sys.aktiv && bisher?.systemId !== sys.id) return { ok: false, fehler: "Das System ist nicht mehr aktiv." };
  if (!UUID.test(e.glastypId)) return { ok: false, fehler: "Glastyp wählen." };
  const [glas] = await db
    .select({ g: coverSystemGlas.glastypId })
    .from(coverSystemGlas)
    .where(and(eq(coverSystemGlas.systemId, sys.id), eq(coverSystemGlas.glastypId, e.glastypId)));
  if (!glas) return { ok: false, fehler: "Dieser Glastyp ist im gewählten System nicht erlaubt." };

  const eingabe = anlageAusJson(e.eingabe);
  if (!eingabe) return { ok: false, fehler: "Eingabe der Seiten ist unvollständig." };
  const r = await anlageRegeln(db);
  if (!r.ok) return { ok: false, fehler: `Vorgabewert «${r.fehlt}» fehlt. Der Administrator spielt ihn unter Vorgabewerte ein.` };
  const fehler = anlagePruefen(eingabe, r.regeln);
  if (fehler.length) return { ok: false, fehler: fehler.join(" ") };
  const auswahlFehler = await ausfuehrungAuswahlPruefen(db, eingabe.ausfuehrung, bisher ? (anlageAusJson(bisher.eingabe)?.ausfuehrung ?? null) : null);
  if (auswahlFehler.length) return { ok: false, fehler: auswahlFehler.join(" ") };

  const werte = {
    projektId: e.projektId,
    bezeichnung,
    systemId: sys.id,
    glastypId: e.glastypId,
    hoehe: eingabe.hoehe,
    oberflaeche: e.oberflaeche.trim() || null,
    bemerkung: e.bemerkung.trim() || null,
    eingabe,
    geaendertVon: wer.id,
    geaendertAm: new Date(),
  };
  return db.transaction(async (tx) => {
    let id = e.id;
    if (id) await tx.update(coverAnlage).set(werte).where(eq(coverAnlage.id, id));
    else id = (await tx.insert(coverAnlage).values(werte).returning({ id: coverAnlage.id }))[0]!.id;
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: e.id ? "cover_anlage_geaendert" : "cover_anlage_angelegt",
      objektTyp: "cover_anlage",
      objektId: id,
      details: { projektId: e.projektId, bezeichnung, systemId: sys.id, glastypId: e.glastypId, eingabe },
    });
    return { ok: true, wert: { id: id! } } as const;
  });
}

async function anlageZeile(db: Db, id: string) {
  const [a] = await db.select().from(coverAnlage).where(eq(coverAnlage.id, id));
  return a ?? null;
}

export interface AnlageDaten {
  id: string;
  projektId: string;
  bezeichnung: string;
  systemId: string;
  systemName: string;
  glastypId: string;
  glastyp: string;
  oberflaeche: string | null;
  bemerkung: string | null;
  eingabe: AnlageEingabe;
  kurztext: string;
  geaendertAm: Date;
}

function daten(a: typeof coverAnlage.$inferSelect, systemName: string, glastyp: string): AnlageDaten {
  const eingabe = anlageAusJson(a.eingabe) ?? { hoehe: a.hoehe, seiten: [], ausfuehrung: leereAusfuehrung() };
  return {
    id: a.id,
    projektId: a.projektId,
    bezeichnung: a.bezeichnung,
    systemId: a.systemId,
    systemName,
    glastypId: a.glastypId,
    glastyp,
    oberflaeche: a.oberflaeche,
    bemerkung: a.bemerkung,
    eingabe,
    kurztext: anlageKurztext(eingabe),
    geaendertAm: a.geaendertAm,
  };
}

export async function anlageLesen(db: Db, id: string): Promise<AnlageDaten | null> {
  if (!UUID.test(id)) return null;
  const [r] = await db.select({ a: coverAnlage, s: coverSystem.name }).from(coverAnlage).innerJoin(coverSystem, eq(coverSystem.id, coverAnlage.systemId)).where(eq(coverAnlage.id, id));
  if (!r) return null;
  const g = (await artikelKurz(db, [r.a.glastypId])).get(r.a.glastypId);
  return daten(r.a, r.s, g ? `${g.nummer} ${g.bezeichnung}` : "?");
}

export async function anlagenZuProjekt(db: Db, projektId: string): Promise<AnlageDaten[]> {
  if (!UUID.test(projektId)) return [];
  const r = await db
    .select({ a: coverAnlage, s: coverSystem.name })
    .from(coverAnlage)
    .innerJoin(coverSystem, eq(coverSystem.id, coverAnlage.systemId))
    .where(eq(coverAnlage.projektId, projektId))
    .orderBy(asc(coverAnlage.erstelltAm));
  const kurz = await artikelKurz(db, [...new Set(r.map((x) => x.a.glastypId))]);
  return r.map((x) => {
    const g = kurz.get(x.a.glastypId);
    return daten(x.a, x.s, g ? `${g.nummer} ${g.bezeichnung}` : "?");
  });
}

export async function anlageLoeschen(db: Db, wer: Ausfuehrend, id: string): Promise<Ergebnis<{ projektId: string }>> {
  if (!darfAnlageBearbeiten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für COVER-Anlagen." };
  const a = UUID.test(id) ? await anlageZeile(db, id) : null;
  if (!a) return { ok: false, fehler: "Anlage nicht gefunden." };
  await db.transaction(async (tx) => {
    await tx.delete(coverAnlage).where(eq(coverAnlage.id, id));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_anlage_geloescht", objektTyp: "cover_anlage", objektId: id, details: { projektId: a.projektId, bezeichnung: a.bezeichnung, eingabe: a.eingabe } });
  });
  return { ok: true, wert: { projektId: a.projektId } };
}
