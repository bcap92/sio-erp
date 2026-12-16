"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { kontaktAendern, kontaktAktivSetzen, kontaktAnlegen, type DubletteKandidat, type KontaktEingabe } from "./kontakte";

export interface KontaktStatus {
  meldung?: string;
  fehler?: string;
  dubletten?: DubletteKandidat[];
  /** Eingaben nach einem Fehler, damit das Formular sie wieder anzeigt (React setzt Formulare nach dem Absenden zurück) */
  werte?: KontaktEingabe;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };
const FELDER = ["name", "vorname", "anrede", "zusatz", "firmaId", "funktion", "strasse", "plz", "ort", "land", "telefon", "mobile", "email", "web", "notiz", "rabatt", "zahlungsfrist"] as const;

function eingabe(form: FormData): KontaktEingabe {
  const e: KontaktEingabe = { art: String(form.get("art") ?? ""), name: "", rollen: form.getAll("rollen").map(String) };
  for (const f of FELDER) (e as unknown as Record<string, string>)[f] = String(form.get(f) ?? "");
  return e;
}

export async function kontaktNeu(_v: KontaktStatus, form: FormData): Promise<KontaktStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const werte = eingabe(form);
  const e = await kontaktAnlegen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, werte, {
    trotzDublette: form.get("trotzDublette") === "ja",
  });
  const versuch = (_v.versuch ?? 0) + 1;
  if (!e.ok) return e.dubletten ? { fehler: e.fehler, dubletten: e.dubletten, werte, versuch } : { fehler: e.fehler, werte, versuch };
  revalidatePath("/kontakte");
  redirect(`/kontakte/${e.wert.id}`);
}

export async function kontaktSpeichern(_v: KontaktStatus, form: FormData): Promise<KontaktStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const id = String(form.get("id") ?? "");
  const werte = eingabe(form);
  const e = await kontaktAendern(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, id, werte);
  revalidatePath(`/kontakte/${id}`);
  revalidatePath("/kontakte");
  const versuch = (_v.versuch ?? 0) + 1;
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte, versuch };
}

export async function kontaktUmschalten(_v: KontaktStatus, form: FormData): Promise<KontaktStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const id = String(form.get("id") ?? "");
  const e = await kontaktAktivSetzen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, id, form.get("aktiv") === "ja");
  revalidatePath(`/kontakte/${id}`);
  revalidatePath("/kontakte");
  return e.ok ? {} : { fehler: e.fehler };
}
