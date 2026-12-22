"use server";

import { eigenschaftLesen, teilArt } from "@sio/cover";
import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { anlageKopieren, anlageLoeschen, anlageSpeichern } from "./anlage";
import { vorkalkulationInOfferte } from "./vorkalkulation";
import { auswahlSpeichern, verschlussBearbeitungenSpeichern, verschlussEinkaufSpeichern } from "./auswahl";
import { bearbeitungsartSpeichern, ci40BearbeitungsartenUebernehmen } from "./bearbeitungsarten";
import { ci40TeileUebernehmen, coverTeilSetzen, systemSpeichern } from "./produktstamm";

export interface CoverStatus {
  meldung?: string;
  fehler?: string;
  werte?: Record<string, string>;
  versuch?: number;
  /** Änderungsstand der gespeicherten Anlage */
  stand?: string;
}

const text = (f: FormData, n: string) => String(f.get(n) ?? "");

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

function werteAus(form: FormData): Record<string, string> {
  const w: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) w[k] = v;
  return w;
}

export async function coverTeilSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const artikelId = text(form, "artikelId");
  const art = text(form, "teilart");
  const werte: Record<string, number> = {};
  const def = art ? teilArt(art) : null;
  if (art && !def) return { fehler: "Unbekannte Art.", werte: werteAus(form), versuch };
  for (const e of def?.eigenschaften ?? []) {
    const roh = text(form, `e:${e.schluessel}`);
    if (!roh.trim()) continue;
    const z = eigenschaftLesen(e.einheit, roh);
    if (z === null) return { fehler: `${e.bezeichnung}: ungültiger Wert «${roh}»${e.einheit === "mm" ? " (mm, höchstens eine Nachkommastelle)" : ""}.`, werte: werteAus(form), versuch };
    werte[e.schluessel] = z;
  }
  const r = await coverTeilSetzen(db as unknown as Db, w, artikelId, def ? def.art : null, werte, def?.art === "laufprofil" ? text(form, "kurzname") : null);
  revalidatePath(`/material/artikel/${artikelId}`);
  revalidatePath("/cover/systeme");
  return r.ok ? { meldung: "Gespeichert.", versuch } : { fehler: r.fehler, werte: werteAus(form), versuch };
}

export async function systemSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const id = text(form, "id");
  const r = await systemSpeichern(db as unknown as Db, w, {
    ...(id ? { id } : {}),
    name: text(form, "name"),
    glasleisteId: text(form, "glasleisteId"),
    laufprofilUntenId: text(form, "laufprofilUntenId"),
    laufprofilObenId: text(form, "laufprofilObenId"),
    laufprofilOben2Id: text(form, "laufprofilOben2Id") || null,
    glastypIds: form.getAll("glastyp").map(String),
    aktiv: id ? form.get("aktiv") === "1" : true,
  });
  revalidatePath("/cover/systeme");
  return r.ok ? { meldung: id ? "Gespeichert." : "System angelegt.", versuch } : { fehler: r.fehler, werte: werteAus(form), versuch };
}

/** COVER-Anlage speichern (C2). Seiten und Paneele kommen als JSON im Feld «eingabe». */
export async function anlageSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const id = text(form, "id");
  const projektId = text(form, "projektId");
  let eingabe: unknown = null;
  try {
    eingabe = JSON.parse(text(form, "eingabe"));
  } catch {
    eingabe = null;
  }
  const r = await anlageSpeichern(db as unknown as Db, w, {
    ...(id ? { id } : {}),
    projektId,
    bezeichnung: text(form, "bezeichnung"),
    systemId: text(form, "systemId"),
    glastypId: text(form, "glastypId"),
    oberflaeche: text(form, "oberflaeche"),
    bemerkung: text(form, "bemerkung"),
    eingabe,
    ...(id ? { stand: text(form, "stand") } : {}),
  });
  if (!r.ok) return { fehler: r.fehler, werte: werteAus(form), versuch };
  revalidatePath(`/projekte/${projektId}`);
  if (!id) redirect(`/projekte/${projektId}/cover/${r.wert.id}`);
  revalidatePath(`/projekte/${projektId}/cover/${id}`);
  return { meldung: "Gespeichert.", werte: werteAus(form), versuch, stand: r.wert.stand };
}

export async function anlageKopierenSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const r = await anlageKopieren(db as unknown as Db, w, text(form, "id"), { bezeichnung: text(form, "kopieName") });
  if (!r.ok) return { fehler: r.fehler, versuch: (v.versuch ?? 0) + 1 };
  revalidatePath(`/projekte/${r.wert.projektId}`);
  redirect(`/projekte/${r.wert.projektId}/cover/${r.wert.id}`);
}

export async function anlageEntfernen(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const r = await anlageLoeschen(db as unknown as Db, w, text(form, "id"));
  if (!r.ok) return { fehler: r.fehler };
  revalidatePath(`/projekte/${r.wert.projektId}`);
  redirect(`/projekte/${r.wert.projektId}/cover`);
}

/** Laufprofile, Glasleisten und Glastypen aus den Ci40-Stammdaten übernehmen (fehlende Artikel anlegen). */
export async function ci40TeileEinspielen(v: CoverStatus): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const r = await ci40TeileUebernehmen(db as unknown as Db, w);
  revalidatePath("/cover/systeme");
  revalidatePath("/material/artikel");
  if (!r.ok) return { fehler: r.fehler, versuch };
  const { angelegt, ergaenzt, unveraendert } = r.wert;
  return { meldung: `${angelegt.length} Artikel angelegt, ${ergaenzt.length} ergänzt, ${unveraendert.length} unverändert.`, versuch };
}

/** Eintrag einer COVER-Auswahlliste anlegen oder ändern (Bezeichnung, Reihenfolge, aktiv). */
export async function auswahlSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const id = text(form, "id");
  const reihenfolgeText = text(form, "reihenfolge").trim();
  const reihenfolge = reihenfolgeText === "" ? 0 : /^\d+$/.test(reihenfolgeText) ? Number(reihenfolgeText) : -1;
  const r = await auswahlSpeichern(db as unknown as Db, w, {
    ...(id ? { id } : {}),
    kategorie: text(form, "kategorie"),
    bezeichnung: text(form, "bezeichnung"),
    artikelNummer: text(form, "artikelNummer"),
    reihenfolge,
    aktiv: id ? form.get("aktiv") === "1" : true,
    standard: form.get("standard") === "1",
    wasserschlitze: form.get("wasserschlitze") === "1",
  });
  revalidatePath("/cover/auswahl");
  if (!r.ok) return { fehler: r.fehler, werte: werteAus(form), versuch };
  return { meldung: id ? "Gespeichert." : "Hinzugefügt.", versuch };
}

/** Bearbeitungen eines Verschlusses speichern (Liste als JSON im Feld «liste»). */
export async function verschlussBearbeitungenSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  let roh: unknown;
  try {
    roh = JSON.parse(text(form, "liste"));
  } catch {
    return { fehler: "Liste ungültig.", versuch };
  }
  const id = text(form, "id");
  const r = await verschlussBearbeitungenSpeichern(db as unknown as Db, w, id, roh);
  revalidatePath("/cover/auswahl");
  revalidatePath(`/cover/auswahl/verschluss/${id}`);
  if (!r.ok) return { fehler: r.fehler, versuch };
  return { meldung: `Gespeichert (${r.wert.anzahl} Bohrbilder).`, versuch };
}

export async function verschlussEinkaufSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const mm = (n: string) => {
    const t = text(form, n).trim().replace(",", ".");
    return t === "" ? 0 : /^\d+(\.\d)?$/.test(t) ? Math.round(Number(t) * 10) : Number.NaN;
  };
  const id = text(form, "id");
  const r = await verschlussEinkaufSpeichern(db as unknown as Db, w, id, {
    gruppe: text(form, "gruppe"),
    seil: Number(text(form, "seil") || "0"),
    korrektur: mm("korrektur"),
    korrekturOben: mm("korrekturOben"),
    korrekturUnten: mm("korrekturUnten"),
    korrekturKnopf: mm("korrekturKnopf"),
  });
  revalidatePath("/cover/auswahl");
  revalidatePath(`/cover/auswahl/verschluss/${id}`);
  return r.ok ? { meldung: "Gespeichert.", versuch } : { fehler: r.fehler, versuch };
}

/** Bearbeitungsarten aus Ci40 übernehmen (vorhandene bleiben). */
export async function ci40BearbeitungsartenEinspielen(v: CoverStatus): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const r = await ci40BearbeitungsartenUebernehmen(db as unknown as Db, w);
  revalidatePath("/cover/bearbeitungsarten");
  if (!r.ok) return { fehler: r.fehler, versuch };
  return { meldung: `${r.wert.angelegt} Bearbeitungsarten übernommen, ${r.wert.unveraendert} schon vorhanden.`, versuch };
}

/** Werte einer Bearbeitungsart speichern (Felder «wert_<code>», «aktiv»). */
export async function bearbeitungsartSichern(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const werte: Record<string, string> = {};
  for (const [k, x] of form.entries()) if (k.startsWith("wert_") && typeof x === "string") werte[k.slice(5)] = x;
  const r = await bearbeitungsartSpeichern(db as unknown as Db, w, text(form, "id"), werte, form.get("aktiv") === "1");
  revalidatePath("/cover/bearbeitungsarten");
  if (!r.ok) return { fehler: r.fehler, versuch };
  return { meldung: "Gespeichert.", versuch };
}

export async function vorkalkulationUebernehmen(v: CoverStatus, form: FormData): Promise<CoverStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const r = await vorkalkulationInOfferte(db as unknown as Db, w, text(form, "id"));
  if (!r.ok) return { fehler: r.fehler, versuch: (v.versuch ?? 0) + 1 };
  revalidatePath(`/belege/${r.wert.belegId}`);
  redirect(`/belege/${r.wert.belegId}`);
}
