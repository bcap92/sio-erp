"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import type { ZeitStatus } from "./aktionen";
import { auszahlungBeantragen, auszahlungEntscheiden, saldobuchungErfassen, saldobuchungStornieren, saldobuchungZurueckziehen } from "./ueberstunden";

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

function neuLaden(benutzerId?: string) {
  revalidatePath("/zeit");
  revalidatePath("/zeit/antraege");
  revalidatePath("/zeit/abschluss");
  if (benutzerId) revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
}

/** «10», «2:30», «-1:15» oder «2,5» Stunden in Minuten (mit Vorzeichen). */
function stundenLesen(t: string): number | null {
  const v = t.trim().replace(",", ".").replace("−", "-");
  let m = /^(-?)(\d{1,3}):([0-5]\d)$/.exec(v);
  if (m) return (m[1] ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
  m = /^-?\d{1,3}(\.\d{1,2})?$/.exec(v);
  if (m) return Math.round(Number(v) * 60);
  return null;
}

export async function auszahlungSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const min = stundenLesen(text(form, "stunden"));
  if (min === null || min <= 0) return { fehler: "Stunden eingeben, z. B. 10 oder 7:30.", werte: werteAus(form), versuch };
  const e = await auszahlungBeantragen(D(), w, min, text(form, "grund"));
  neuLaden();
  return e.ok ? { meldung: "Antrag gestellt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function saldobuchungSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const min = stundenLesen(text(form, "stunden"));
  if (min === null) return { fehler: "Stunden eingeben, z. B. 12:30 oder -2.", werte: werteAus(form), versuch };
  const e = await saldobuchungErfassen(D(), w, { benutzerId, art: text(form, "art"), tag: text(form, "tag"), minuten: min, grund: text(form, "grund") });
  neuLaden(benutzerId);
  return e.ok ? { meldung: "Gebucht.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function auszahlungEntscheidSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const bewilligen = text(form, "entscheid") === "bewilligen";
  const e = await auszahlungEntscheiden(D(), w, text(form, "id"), bewilligen, text(form, "grund"));
  neuLaden(text(form, "benutzerId"));
  return e.ok ? { meldung: bewilligen ? "Bewilligt." : "Abgelehnt." } : { fehler: e.fehler };
}

export async function saldobuchungZurueckSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await saldobuchungZurueckziehen(D(), w, text(form, "id"));
  neuLaden();
  return e.ok ? { meldung: "Zurückgezogen." } : { fehler: e.fehler };
}

export async function saldobuchungStornoSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await saldobuchungStornieren(D(), w, text(form, "id"), text(form, "grund"));
  neuLaden(text(form, "benutzerId"));
  return e.ok ? { meldung: "Storniert." } : { fehler: e.fehler };
}
