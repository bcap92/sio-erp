"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { zeitpunktLokal } from "./berechnung";
import { feiertagEntfernen, feiertagSetzen, modellSetzen, stempeln, stempelNachtragen, stempelStornieren } from "./zeit";

export interface ZeitStatus {
  meldung?: string;
  fehler?: string;
  werte?: Record<string, string>;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };
const text = (f: FormData, n: string) => String(f.get(n) ?? "");
const D = () => db as unknown as Db;

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

function werteAus(form: FormData): Record<string, string> {
  const w: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) w[k] = v;
  return w;
}

const MELDUNG: Record<string, string> = { kommen: "Willkommen, Kommen gestempelt.", gehen: "Gehen gestempelt. Schönen Feierabend!", pause_beginn: "Pause gestempelt.", pause_ende: "Pause beendet." };

export async function stempelnSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const art = text(form, "art");
  const e = await stempeln(D(), w, art, "browser");
  revalidatePath("/zeit");
  return e.ok ? { meldung: MELDUNG[art] ?? "Gestempelt." } : { fehler: e.fehler };
}

/** Stunden «40» oder «42:30» bzw. «42.5» in Minuten. */
function stundenLesen(t: string): number | null {
  const v = t.trim().replace(",", ".");
  let m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(v);
  if (m) return Math.round(Number(v) * 60);
  return null;
}

/** Prozent «100» oder «80,5» in Hundertstelprozent. */
function prozentLesen(t: string): number | null {
  const v = t.trim().replace(",", ".").replace("%", "");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return null;
  return Math.round(Number(v) * 100);
}

export async function modellSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const wochen = stundenLesen(text(form, "wochenstunden"));
  const pensum = prozentLesen(text(form, "pensum"));
  if (wochen === null || pensum === null) return { fehler: "Wochenstunden (z. B. 40) und Pensum in % (z. B. 100) eingeben.", werte: werteAus(form), versuch };
  const e = await modellSetzen(D(), w, benutzerId, { gueltigAb: text(form, "gueltigAb"), wochenMinuten100: wochen, pensumBp: pensum });
  revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function nachtragSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const zp = zeitpunktLokal(text(form, "tag"), text(form, "zeit"));
  if (!zp) return { fehler: "Datum und Uhrzeit (HH:MM) eingeben.", werte: werteAus(form), versuch };
  const e = await stempelNachtragen(D(), w, { benutzerId, zeitpunkt: zp, art: text(form, "art"), grund: text(form, "grund") });
  revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
  return e.ok ? { meldung: "Nachgetragen.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function stornoSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await stempelStornieren(D(), w, text(form, "id"), text(form, "grund"));
  revalidatePath(`/zeit/mitarbeitende/${text(form, "benutzerId")}`);
  return e.ok ? { meldung: "Storniert." } : { fehler: e.fehler };
}

export async function feiertagSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const e = await feiertagSetzen(D(), w, { datum: text(form, "datum"), bezeichnung: text(form, "bezeichnung"), anteilProzent: Number(text(form, "anteil")) });
  revalidatePath("/zeit/feiertage");
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function feiertagLoeschen(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await feiertagEntfernen(D(), w, text(form, "datum"));
  revalidatePath("/zeit/feiertage");
  return e.ok ? { meldung: "Entfernt." } : { fehler: e.fehler };
}
