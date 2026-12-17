"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { absenzBeantragen, absenzEntscheiden, absenzErfassen, absenzStornieren, absenzZurueckziehen, ferienanspruchSetzen } from "./absenzen";
import type { ZeitStatus } from "./aktionen";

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

function eingabe(form: FormData) {
  const von = text(form, "von");
  const bis = text(form, "bis") || von;
  return { art: text(form, "art"), von, bis, halbtag: form.get("halbtag") === "1", bemerkung: text(form, "bemerkung") };
}

function neuLaden(benutzerId?: string) {
  revalidatePath("/zeit");
  revalidatePath("/zeit/absenzen");
  revalidatePath("/zeit/antraege");
  if (benutzerId) revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
}

export async function antragSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const e = await absenzBeantragen(D(), w, eingabe(form));
  neuLaden();
  return e.ok ? { meldung: "Antrag gestellt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function absenzErfassenSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const e = await absenzErfassen(D(), w, benutzerId, eingabe(form));
  neuLaden(benutzerId);
  return e.ok ? { meldung: "Erfasst und bewilligt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function entscheidSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const bewilligen = text(form, "entscheid") === "bewilligen";
  const e = await absenzEntscheiden(D(), w, text(form, "id"), bewilligen, text(form, "grund"));
  neuLaden(text(form, "benutzerId"));
  return e.ok ? { meldung: bewilligen ? "Bewilligt." : "Abgelehnt." } : { fehler: e.fehler };
}

export async function zurueckziehenSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await absenzZurueckziehen(D(), w, text(form, "id"));
  neuLaden();
  return e.ok ? { meldung: "Zurückgezogen." } : { fehler: e.fehler };
}

export async function absenzStornoSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await absenzStornieren(D(), w, text(form, "id"), text(form, "grund"));
  neuLaden(text(form, "benutzerId"));
  return e.ok ? { meldung: "Storniert." } : { fehler: e.fehler };
}

/** Tage «25» oder «22,5» in Zehnteltagen. */
function tageLesen(t: string): number | null {
  const v = t.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d)?$/.test(v)) return null;
  return Math.round(Number(v) * 10);
}

export async function anspruchSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const tage = tageLesen(text(form, "tage"));
  if (tage === null) return { fehler: "Ferientage als Zahl eingeben, z. B. 25 oder 22,5.", werte: werteAus(form), versuch };
  const e = await ferienanspruchSetzen(D(), w, benutzerId, Number(text(form, "jahr")), tage);
  neuLaden(benutzerId);
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}
