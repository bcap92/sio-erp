"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import {
  arbeitsgangEntfernen,
  arbeitsgangSpeichern,
  arbeitsplanSpeichern,
  arbeitsplatzAktivSetzen,
  arbeitsplatzSpeichern,
  minutenZuSekunden,
} from "./stammdaten";
import { gangWocheSetzen, werkauftragAnlegen } from "./werkauftrag";
import { abDaten } from "../belege/belege";

/** Status eines Formulars; werte und versuch halten die Eingaben nach einem Fehler (Formular wird neu aufgebaut). */
export interface FormStatus {
  meldung?: string;
  fehler?: string;
  werte?: Record<string, string>;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };

function werteAus(form: FormData): Record<string, string> {
  const w: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) w[k] = v;
  return w;
}

function text(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

/** Stunden mit höchstens 2 Nachkommastellen in Minuten; leer/ungültig = null. */
function stundenZuMinuten(t: string): number | null {
  const s = t.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 60);
}

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

export async function arbeitsplatzSichern(v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const id = text(form, "id");
  const e = await arbeitsplatzSpeichern(db as unknown as Db, w, {
    ...(id ? { id } : {}),
    kuerzel: text(form, "kuerzel"),
    bezeichnung: text(form, "bezeichnung"),
    maschine: form.get("maschine") === "ja",
    kapazitaetMinutenWoche: stundenZuMinuten(text(form, "stunden")),
  });
  revalidatePath("/planung/arbeitsplaetze");
  const versuch = (v.versuch ?? 0) + 1;
  return e.ok ? { meldung: id ? "Gespeichert." : "Arbeitsplatz angelegt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function arbeitsplatzUmschalten(_v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await arbeitsplatzAktivSetzen(db as unknown as Db, w, text(form, "id"), form.get("aktiv") === "ja");
  revalidatePath("/planung/arbeitsplaetze");
  return e.ok ? {} : { fehler: e.fehler };
}

export async function arbeitsplanAnlegen(v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await arbeitsplanSpeichern(db as unknown as Db, w, { bezeichnung: text(form, "bezeichnung"), artikelnummer: text(form, "artikelnummer") });
  if (!e.ok) return { fehler: e.fehler, werte: werteAus(form), versuch: (v.versuch ?? 0) + 1 };
  revalidatePath("/planung/arbeitsplaene");
  redirect(`/planung/arbeitsplaene/${e.wert.id}`);
}

export async function arbeitsplanKopfSichern(v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const id = text(form, "id");
  const e = await arbeitsplanSpeichern(db as unknown as Db, w, {
    id,
    bezeichnung: text(form, "bezeichnung"),
    artikelnummer: text(form, "artikelnummer"),
    aktiv: form.get("aktiv") === "ja",
  });
  revalidatePath(`/planung/arbeitsplaene/${id}`);
  revalidatePath("/planung/arbeitsplaene");
  const versuch = (v.versuch ?? 0) + 1;
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function arbeitsgangSichern(v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const planId = text(form, "arbeitsplanId");
  const id = text(form, "id");
  const pos = text(form, "position").trim();
  const e = await arbeitsgangSpeichern(db as unknown as Db, w, {
    arbeitsplanId: planId,
    ...(id ? { id } : {}),
    position: /^\d+$/.test(pos) ? Number(pos) : null,
    bezeichnung: text(form, "bezeichnung"),
    arbeitsplatzId: text(form, "arbeitsplatzId"),
    ruestzeitSekunden: minutenZuSekunden(text(form, "ruestzeit")),
    stueckzeitSekunden: minutenZuSekunden(text(form, "stueckzeit")),
  });
  revalidatePath(`/planung/arbeitsplaene/${planId}`);
  const versuch = (v.versuch ?? 0) + 1;
  return e.ok ? { meldung: id ? "Gespeichert." : "Arbeitsgang hinzugefügt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function arbeitsgangLoeschen(_v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const planId = text(form, "arbeitsplanId");
  const e = await arbeitsgangEntfernen(db as unknown as Db, w, planId, text(form, "id"));
  revalidatePath(`/planung/arbeitsplaene/${planId}`);
  return e.ok ? {} : { fehler: e.fehler };
}

export async function werkauftragAusAb(_v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const abId = text(form, "abId");
  const daten = await abDaten(db as unknown as Db, abId);
  if (!daten) return { fehler: "Nur aus einer abgeschlossenen Auftragsbestätigung." };
  const e = await werkauftragAnlegen(db as unknown as Db, w, daten);
  if (!e.ok) return { fehler: e.fehler };
  revalidatePath(`/belege/${abId}`);
  redirect(`/planung/werkauftraege/${e.wert.id}`);
}

export async function gangWoche(_v: FormStatus, form: FormData): Promise<FormStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const waId = text(form, "werkauftragId");
  const woche = text(form, "woche");
  const e = await gangWocheSetzen(db as unknown as Db, w, waId, text(form, "gangId"), woche || null);
  revalidatePath(`/planung/werkauftraege/${waId}`);
  revalidatePath("/planung/belastung");
  return e.ok ? {} : { fehler: e.fehler };
}
