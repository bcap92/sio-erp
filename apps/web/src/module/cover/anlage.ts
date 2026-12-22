import { ECKNIETE_ABSTAND, ECKWINKEL_ABSTAND, type EckRegeln, OEFFNUNG_ANSCHLAG_ABSTAND, SCHARNIER_BOHRUNG_ABSTAND, SCHARNIER_PANEELE_JE_BOHRUNG, type ScharnierRegeln, AUSSCHNITT_ABSTAND_GLASKANTE, DREHPUNKT_ABSTAND_ENDE, MODUL2_ABSTAND_DREHPUNKT, MODUL2_AB_PANEELE, MODUL3_ABSTAND_AUSSCHNITT, MODUL_ABSTAND_WANDENDE, MODUL_ABSTAND_ENDE, MODUL_ABSTAND_KANTE, MONTAGELOCH_VERSATZ, type ModulRegeln, WASSERSCHLITZ_ABSTAND_STOSS, WASSERSCHLITZ_ABSTAND_MAX, WASSERSCHLITZ_START, type WasserschlitzRegeln, GRP_SCHNITT_TIEFE, OBEN2_ECKWINKEL_ABSTAND, OBEN2_VERSATZ, type ProfilBreiten, GRP_ECKE_RUECKMASS, GRP_FLUEGEL_NACHBAR_UEBERSTAND, GRP_FLUEGEL_UEBERSTAND, GRP_FLUEGEL_WINKEL, ABZUG_ECKE_MASS, ECKE_GLASABSTAND, GLAS_FASE, ABZUG_ELEMENT_HOEHE, ABZUG_GLAS_HOEHE, GLAS_RUNDUNG, type GlasRegeln, GRP_UEBERSTAND, LUFT_WANDENDE, KORREKTUR_JE_STOSS, PANEEL_MAX_BREITE, anlageAusJson, leereAusfuehrung, zusatzArtikelIds, anlageKurztext, anlagePruefen, type AnlageEingabe, type AnlageRegeln } from "@sio/cover";
import { coverAnlage, coverSystem, coverSystemGlas, coverTeil, protokoll, user, type Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { artikelKurz, artikelNachNummer } from "../material/artikel";
import { vorgabeMassLesen, vorgabeWertLesen, vorgabeWinkelLesen } from "../material/vorgaben";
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
  let ueberstand: number | null;
  try {
    ueberstand = await vorgabeMassLesen(db, GRP_UEBERSTAND);
  } catch {
    ueberstand = null;
  }
  if (ueberstand === null || ueberstand < 0) return { ok: false, fehlt: "Überstand GRP" };
  let luft: number | null;
  try {
    luft = await vorgabeMassLesen(db, LUFT_WANDENDE);
  } catch {
    luft = null;
  }
  if (luft === null || luft < 0) return { ok: false, fehlt: "Luft am Wandende" };
  let ecke: number | null;
  try {
    ecke = await vorgabeMassLesen(db, ABZUG_ECKE_MASS);
  } catch {
    ecke = null;
  }
  if (ecke === null || ecke < 0) return { ok: false, fehlt: "Eckmass Glasabzug" };
  let glasabstand: number | null;
  try {
    glasabstand = await vorgabeMassLesen(db, ECKE_GLASABSTAND);
  } catch {
    glasabstand = null;
  }
  if (glasabstand === null || glasabstand < 0) return { ok: false, fehlt: "Glasabstand an der Ecke" };
  let fase: number | null;
  try {
    fase = await vorgabeMassLesen(db, GLAS_FASE);
  } catch {
    fase = null;
  }
  if (fase === null || fase < 0) return { ok: false, fehlt: "Fasenbreite Glas" };
  return { ok: true, regeln: { paneelMaxBreite: max, korrekturJeStoss: korrektur, grpUeberstand: ueberstand, luftWandende: luft, abzugEckeMass: ecke, eckeGlasabstand: glasabstand, glasFase: fase } };
}

/** Regeln für seitliche Wasserschlitze; null, wenn eine Vorgabe fehlt (wird angezeigt, nichts geschätzt). */
export async function wasserschlitzRegeln(db: Db): Promise<WasserschlitzRegeln | null> {
  try {
    const start = await vorgabeMassLesen(db, WASSERSCHLITZ_START);
    const abstandMax = await vorgabeMassLesen(db, WASSERSCHLITZ_ABSTAND_MAX);
    const abstandStoss = await vorgabeMassLesen(db, WASSERSCHLITZ_ABSTAND_STOSS);
    return start === null || abstandMax === null || abstandStoss === null || start < 0 || abstandMax <= 0 || abstandStoss < 0 ? null : { start, abstandMax, abstandStoss };
  } catch {
    return null;
  }
}

/**
 * Regeln für Module und Montagelöcher; null, wenn eine Vorgabe der Schiebepaneele fehlt. Fehlt eine Vorgabe des
 * Öffnungsflügels, rechnet die Seite die Schiebepaneele trotzdem und meldet den Flügel als offen.
 */
export async function modulRegeln(db: Db): Promise<ModulRegeln | null> {
  const mass = async (k: string) => {
    try {
      return await vorgabeMassLesen(db, k);
    } catch {
      return null;
    }
  };
  const abstandKante = await mass(MODUL_ABSTAND_KANTE);
  const abstandEnde = await mass(MODUL_ABSTAND_ENDE);
  const abstandWandende = await mass(MODUL_ABSTAND_WANDENDE);
  const versatzMontageloch = await mass(MONTAGELOCH_VERSATZ);
  if (abstandKante === null || abstandEnde === null || abstandWandende === null || versatzMontageloch === null) return null;
  let modul2AbPaneele: number | null;
  try {
    const t = (await vorgabeWertLesen(db, MODUL2_AB_PANEELE)).trim();
    modul2AbPaneele = /^\d+$/.test(t) ? Number(t) : null;
  } catch {
    modul2AbPaneele = null;
  }
  const drehpunktAbstandEnde = await mass(DREHPUNKT_ABSTAND_ENDE);
  const modul2AbstandDrehpunkt = await mass(MODUL2_ABSTAND_DREHPUNKT);
  const ausschnittAbstandGlaskante = await mass(AUSSCHNITT_ABSTAND_GLASKANTE);
  const modul3AbstandAusschnitt = await mass(MODUL3_ABSTAND_AUSSCHNITT);
  const fluegel =
    drehpunktAbstandEnde === null || modul2AbstandDrehpunkt === null || modul2AbPaneele === null || ausschnittAbstandGlaskante === null || modul3AbstandAusschnitt === null
      ? null
      : { drehpunktAbstandEnde, modul2AbstandDrehpunkt, modul2AbPaneele, ausschnittAbstandGlaskante, modul3AbstandAusschnitt };
  return { abstandKante, abstandEnde, abstandWandende, versatzMontageloch, fluegel };
}

/** Regeln für Scharnierverschluss und Öffnungs-Anschlag; null, wenn eine Vorgabe fehlt. */
export async function scharnierRegeln(db: Db): Promise<ScharnierRegeln | null> {
  try {
    const bohrungAbstand = await vorgabeMassLesen(db, SCHARNIER_BOHRUNG_ABSTAND);
    const anschlagAbstand = await vorgabeMassLesen(db, OEFFNUNG_ANSCHLAG_ABSTAND);
    const t = (await vorgabeWertLesen(db, SCHARNIER_PANEELE_JE_BOHRUNG)).trim();
    const paneeleJeBohrung = /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : null;
    return bohrungAbstand === null || anschlagAbstand === null || paneeleJeBohrung === null ? null : { bohrungAbstand, paneeleJeBohrung, anschlagAbstand };
  } catch {
    return null;
  }
}

/** Regeln für Eckwinkel und Niete an 90°-Ecken; null, wenn eine Vorgabe fehlt. */
export async function eckRegeln(db: Db): Promise<EckRegeln | null> {
  try {
    const eckwinkelAbstand = await vorgabeMassLesen(db, ECKWINKEL_ABSTAND);
    const ecknieteAbstand = await vorgabeMassLesen(db, ECKNIETE_ABSTAND);
    return eckwinkelAbstand === null || ecknieteAbstand === null ? null : { eckwinkelAbstand, ecknieteAbstand };
  } catch {
    return null;
  }
}

/** Regeln für Glas- und GRP-Masse (Aufteilung plus Rundung Glas bestellt); fehlende Vorgabe wird gemeldet. */
export async function glasRegeln(db: Db): Promise<{ ok: true; regeln: GlasRegeln } | { ok: false; fehlt: string }> {
  const r = await anlageRegeln(db);
  if (!r.ok) return r;
  let rundung: number | null;
  try {
    rundung = await vorgabeMassLesen(db, GLAS_RUNDUNG);
  } catch {
    rundung = null;
  }
  if (rundung === null || rundung < 0 || rundung > 10) return { ok: false, fehlt: "Rundungswert Glas bestellt" };
  const lesen = async (k: string) => {
    try {
      const v = await vorgabeMassLesen(db, k);
      return v === null || v < 0 ? null : v;
    } catch {
      return null;
    }
  };
  const element = await lesen(ABZUG_ELEMENT_HOEHE);
  if (element === null) return { ok: false, fehlt: "Abzug Elementhöhe" };
  const glas = await lesen(ABZUG_GLAS_HOEHE);
  if (glas === null) return { ok: false, fehlt: "Abzug Glashöhe" };
  const fluegel = await lesen(GRP_FLUEGEL_UEBERSTAND);
  if (fluegel === null) return { ok: false, fehlt: "Überstand GRP am Flügel" };
  const nachbar = await lesen(GRP_FLUEGEL_NACHBAR_UEBERSTAND);
  if (nachbar === null) return { ok: false, fehlt: "Überstand GRP am Nachbarn des Flügels" };
  const eckeRueck = await lesen(GRP_ECKE_RUECKMASS);
  if (eckeRueck === null) return { ok: false, fehlt: "GRP an der Ecke: Rückmass" };
  let winkel: number | null;
  try {
    winkel = await vorgabeWinkelLesen(db, GRP_FLUEGEL_WINKEL);
  } catch {
    winkel = null;
  }
  if (winkel === null || winkel <= 0 || winkel >= 1800) return { ok: false, fehlt: "GRP-Schnitt am Flügel" };
  const tiefe = await lesen(GRP_SCHNITT_TIEFE);
  if (tiefe === null) return { ok: false, fehlt: "GRP: Tiefe am Gehrungsschnitt" };
  return {
    ok: true,
    regeln: { ...r.regeln, glasRundung: rundung, abzugElementHoehe: element, abzugGlasHoehe: glas, grpFluegelWinkel: winkel, grpFluegelUeberstand: fluegel, grpFluegelNachbarUeberstand: nachbar, grpEckeRueckmass: eckeRueck, grpSchnittTiefe: tiefe },
  };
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
  /**
   * Änderungsstand beim Öffnen (geaendertAm als ISO-Text). Hat inzwischen jemand anderes gespeichert, wird
   * abgewiesen statt überschrieben (ersetzt Ci40 «Sperren/Entsperren»: keine vergessenen Sperren).
   */
  stand?: string;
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
  /** zweites Profil oben (z. B. AMP2): Breite; null = System ohne zweites Profil */
  oben2: { breite: number | null } | null;
}

/** Aktive Systeme (mit inaktiv = auch die inaktiven) mit erlaubten Glastypen und Profilmassen. */
export async function systemeFuerAnlage(db: Db, mitInaktiv = false): Promise<SystemFuerAnlage[]> {
  const liste = (await systeme(db)).filter((s) => mitInaktiv || s.aktiv);
  const ids = [...new Set(liste.flatMap((s) => [s.laufprofilUnten.artikelId, s.laufprofilOben.artikelId, ...(s.laufprofilOben2 ? [s.laufprofilOben2.artikelId] : []), ...s.glastypen.map((g) => g.artikelId)]))];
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
    oben2: s.laufprofilOben2 ? { breite: wert(s.laufprofilOben2.artikelId, "breite") } : null,
  }));
}

/** Profilbreiten für Zuschnitt und Bearbeitungen; beim zweiten Profil oben mit dem Versatz aus dem Vorgabestamm. */
export async function profilBreiten(db: Db, m: SystemFuerAnlage | undefined): Promise<ProfilBreiten> {
  const lesen = async (k: string) => {
    try {
      return await vorgabeMassLesen(db, k);
    } catch {
      return null;
    }
  };
  if (!m?.oben2) return { unten: m?.untenBreite ?? null, oben: m?.obenBreite ?? null, oben2: null };
  const [versatz, eckwinkel] = await Promise.all([lesen(OBEN2_VERSATZ), lesen(OBEN2_ECKWINKEL_ABSTAND)]);
  return { unten: m.untenBreite ?? null, oben: m.obenBreite ?? null, oben2: { breite: m.oben2.breite, versatz, eckwinkel } };
}

export async function anlageSpeichern(db: Db, wer: Ausfuehrend, e: AnlageSpeichernEingabe): Promise<Ergebnis<{ id: string; stand: string }>> {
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

  const aufgeloest = await zusatzNummernAufloesen(db, e.eingabe);
  if (aufgeloest.length) return { ok: false, fehler: aufgeloest.join(" ") };
  const eingabe = anlageAusJson(e.eingabe);
  if (!eingabe) return { ok: false, fehler: "Eingabe der Seiten ist unvollständig." };
  const r = await anlageRegeln(db);
  if (!r.ok) return { ok: false, fehler: `Vorgabewert «${r.fehlt}» fehlt. Der Administrator spielt ihn unter Vorgabewerte ein.` };
  const fehler = anlagePruefen(eingabe, r.regeln);
  if (fehler.length) return { ok: false, fehler: fehler.join(" ") };
  const auswahlFehler = await ausfuehrungAuswahlPruefen(db, eingabe, bisher ? anlageAusJson(bisher.eingabe) : null);
  if (auswahlFehler.length) return { ok: false, fehler: auswahlFehler.join(" ") };
  const zusatz = zusatzArtikelIds(eingabe.seiten);
  if (zusatz.length) {
    const da = await artikelKurz(db, zusatz);
    if (zusatz.some((id) => !da.has(id))) return { ok: false, fehler: "Ein Zusatzbauteil verweist auf einen Artikel, den es nicht gibt." };
  }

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
    if (id && e.stand !== undefined) {
      const [jetzt] = await tx.select({ am: coverAnlage.geaendertAm, von: coverAnlage.geaendertVon }).from(coverAnlage).where(eq(coverAnlage.id, id)).for("update");
      if (jetzt && jetzt.am.toISOString() !== e.stand) {
        const [u] = jetzt.von ? await tx.select({ name: user.name }).from(user).where(eq(user.id, jetzt.von)) : [];
        return { ok: false, fehler: `Die Anlage wurde inzwischen von ${u?.name ?? "jemand anderem"} geändert (${zeitText(jetzt.am)}). Seite neu laden und die Änderung nochmals eingeben.` } as const;
      }
    }
    if (id) await tx.update(coverAnlage).set(werte).where(eq(coverAnlage.id, id));
    else id = (await tx.insert(coverAnlage).values(werte).returning({ id: coverAnlage.id }))[0]!.id;
    await tx.insert(protokoll).values({
      benutzerId: wer.id,
      aktion: e.id ? "cover_anlage_geaendert" : "cover_anlage_angelegt",
      objektTyp: "cover_anlage",
      objektId: id,
      details: { projektId: e.projektId, bezeichnung, systemId: sys.id, glastypId: e.glastypId, eingabe },
    });
    return { ok: true, wert: { id: id!, stand: werte.geaendertAm.toISOString() } } as const;
  });
}

const zeitText = (d: Date) =>
  new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);

/**
 * Kopiert eine Anlage (Ci40 «Auftragsposition kopieren») ins selbe oder ein anderes Projekt. Bestellungen und
 * Änderungsstand werden nicht mitkopiert; die Kopie heisst «… (Kopie)», wenn keine Bezeichnung angegeben ist.
 */
export async function anlageKopieren(db: Db, wer: Ausfuehrend, id: string, ziel?: { projektId?: string; bezeichnung?: string }): Promise<Ergebnis<{ id: string; projektId: string }>> {
  if (!darfAnlageBearbeiten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für COVER-Anlagen." };
  const a = UUID.test(id) ? await anlageZeile(db, id) : null;
  if (!a) return { ok: false, fehler: "Anlage nicht gefunden." };
  const projektId = ziel?.projektId || a.projektId;
  if (!UUID.test(projektId) || !(await projektLesen(db, projektId))) return { ok: false, fehler: "Projekt nicht gefunden." };
  const bezeichnung = (ziel?.bezeichnung?.trim() || `${a.bezeichnung} (Kopie)`).slice(0, 120);
  return db.transaction(async (tx) => {
    const [neu] = await tx
      .insert(coverAnlage)
      .values({ projektId, bezeichnung, systemId: a.systemId, glastypId: a.glastypId, hoehe: a.hoehe, oberflaeche: a.oberflaeche, bemerkung: a.bemerkung, eingabe: a.eingabe, geaendertVon: wer.id, geaendertAm: new Date() })
      .returning({ id: coverAnlage.id });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_anlage_kopiert", objektTyp: "cover_anlage", objektId: neu!.id, details: { von: id, projektId, bezeichnung } });
    return { ok: true, wert: { id: neu!.id, projektId } } as const;
  });
}

/**
 * Zusatzbauteile aus dem Formular tragen die Artikelnummer (artikelNummer); hier wird sie in die Artikel-Id
 * übersetzt (in der Eingabe, vor dem Lesen). Gibt Fehlermeldungen für unbekannte Nummern zurück.
 */
async function zusatzNummernAufloesen(db: Db, roh: unknown): Promise<string[]> {
  if (!roh || typeof roh !== "object" || !Array.isArray((roh as { seiten?: unknown }).seiten)) return [];
  const f: string[] = [];
  const aufloesen = async (z: unknown, n: string) => {
    if (!Array.isArray(z)) return;
    for (const [j, b] of z.entries()) {
      const o = b as Record<string, unknown>;
      if (!o || typeof o.artikelNummer !== "string") continue;
      const nummer = o.artikelNummer.trim();
      delete o.artikelNummer;
      if (!nummer) {
        f.push(`${n}, Zusatzbauteil ${j + 1}: Artikelnummer fehlt.`);
        continue;
      }
      const a = await artikelNachNummer(db, nummer);
      if (!a) f.push(`${n}, Zusatzbauteil ${j + 1}: Artikel «${nummer}» gibt es nicht.`);
      else o.artikelId = a.id;
    }
  };
  for (const [i, s] of (roh as { seiten: unknown[] }).seiten.entries()) {
    const x = s as { zusatzbauteile?: unknown; paneele?: unknown } | null;
    await aufloesen(x?.zusatzbauteile, `Seite ${i + 1}`);
    if (Array.isArray(x?.paneele)) for (const [k, p] of x.paneele.entries()) await aufloesen((p as { zusatzbauteile?: unknown } | null)?.zusatzbauteile, `Seite ${i + 1}, Paneel ${k + 1}`);
  }
  return f;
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
  geaendertVon: string | null;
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
    geaendertVon: a.geaendertVon,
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

/** Artikelnummer und Bezeichnung der Zusatzbauteile einer Anlage (für Formular und Ansicht). */
export async function zusatzArtikelTexte(db: Db, eingabe: AnlageEingabe | null): Promise<Record<string, { nummer: string; bezeichnung: string }>> {
  if (!eingabe) return {};
  const m = await artikelKurz(db, zusatzArtikelIds(eingabe.seiten));
  return Object.fromEntries([...m].map(([id, a]) => [id, { nummer: a.nummer, bezeichnung: a.bezeichnung }]));
}
