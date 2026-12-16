"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { PROJEKT_ROLLEN, projektAendern, projektAnlegen, projektStatusSetzen, type ProjektEingabe } from "./projekte";

export interface ProjektStatusMeldung {
  meldung?: string;
  fehler?: string;
  werte?: Record<string, string>;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };
const FELDER = ["bezeichnung", "liegenschaftStrasse", "liegenschaftPlz", "liegenschaftOrt", "verantwortlichId", "notiz", ...PROJEKT_ROLLEN.map((r) => `rolle_${r}`)];

function lesen(form: FormData): { eingabe: ProjektEingabe; werte: Record<string, string> } {
  const werte = Object.fromEntries(FELDER.map((f) => [f, String(form.get(f) ?? "")]));
  return {
    werte,
    eingabe: {
      bezeichnung: werte.bezeichnung ?? "",
      kontakte: Object.fromEntries(PROJEKT_ROLLEN.map((r) => [r, werte[`rolle_${r}`] ?? ""])),
      liegenschaftStrasse: werte.liegenschaftStrasse ?? null,
      liegenschaftPlz: werte.liegenschaftPlz ?? null,
      liegenschaftOrt: werte.liegenschaftOrt ?? null,
      verantwortlichId: werte.verantwortlichId ?? null,
      notiz: werte.notiz ?? null,
    },
  };
}

export async function projektNeu(v: ProjektStatusMeldung, form: FormData): Promise<ProjektStatusMeldung> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const { eingabe, werte } = lesen(form);
  const e = await projektAnlegen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, eingabe);
  if (!e.ok) return { fehler: e.fehler, werte, versuch: (v.versuch ?? 0) + 1 };
  revalidatePath("/projekte");
  redirect(`/projekte/${e.wert.id}`);
}

export async function projektSpeichern(v: ProjektStatusMeldung, form: FormData): Promise<ProjektStatusMeldung> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const id = String(form.get("id") ?? "");
  const { eingabe, werte } = lesen(form);
  const e = await projektAendern(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, id, eingabe);
  revalidatePath(`/projekte/${id}`);
  revalidatePath("/projekte");
  const versuch = (v.versuch ?? 0) + 1;
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte, versuch };
}

export async function statusSpeichern(_v: ProjektStatusMeldung, form: FormData): Promise<ProjektStatusMeldung> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const id = String(form.get("id") ?? "");
  const e = await projektStatusSetzen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, id, String(form.get("status") ?? ""));
  revalidatePath(`/projekte/${id}`);
  revalidatePath("/projekte");
  return e.ok ? { meldung: "Status gesetzt." } : { fehler: e.fehler };
}
