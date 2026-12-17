"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeLesen } from "../belege/berechnung";
import { bestellKopfAendern, bestellStatusSetzen, bestellungAnlegen, lagerwerteSetzen, positionMengeSetzen, wareneingangBuchen } from "./bestellung";

export interface BestellStatusMeldung {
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

function ganzOderNull(t: string): number | null | "fehler" {
  const v = t.trim();
  if (v === "") return null;
  return /^\d{1,9}$/.test(v) ? Number(v) : "fehler";
}

export async function lagerwerteSichern(v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const artikelId = text(form, "artikelId");
  const mindestbestand = ganzOderNull(text(form, "mindestbestand"));
  const zielbestand = ganzOderNull(text(form, "zielbestand"));
  if (mindestbestand === "fehler" || zielbestand === "fehler") return { fehler: "Ganze Zahlen eingeben (Lagereinheiten).", werte: werteAus(form), versuch };
  const e = await lagerwerteSetzen(D(), w, artikelId, { mindestbestand, zielbestand });
  revalidatePath(`/material/artikel/${artikelId}`);
  revalidatePath("/material/bestellvorschlag");
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

/** Aus dem Bestellvorschlag: gewählte Artikel eines Lieferanten mit (geänderter) Menge in Lagereinheiten. */
export async function bestellungAusVorschlag(v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const gewaehlt = form.getAll("artikel").map(String);
  const werte = { ...werteAus(form), gewaehlt: gewaehlt.join(",") };
  const positionen = [];
  for (const id of gewaehlt) {
    const m = mengeLesen(text(form, `menge_${id}`));
    if (m === null || m <= 0) return { fehler: "Bitte bei allen gewählten Artikeln eine Menge eingeben.", werte, versuch };
    positionen.push({ artikelId: id, mengeTausendstel: m });
  }
  const e = await bestellungAnlegen(D(), w, text(form, "lieferantId"), positionen);
  if (!e.ok) return { fehler: e.fehler, werte, versuch };
  revalidatePath("/material/bestellvorschlag");
  redirect(`/material/bestellungen/${e.wert.id}`);
}

export async function positionMengeSichern(v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const m = mengeLesen(text(form, "menge"));
  if (m === null || m < 0) return { fehler: "Menge ungültig.", werte: werteAus(form), versuch };
  const e = await positionMengeSetzen(D(), w, text(form, "positionId"), m);
  revalidatePath(`/material/bestellungen/${text(form, "bestellungId")}`);
  return e.ok ? { meldung: m === 0 ? "Entfernt." : "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function bestellKopfSichern(v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const id = text(form, "bestellungId");
  const e = await bestellKopfAendern(D(), w, id, { liefertermin: text(form, "liefertermin") || null, bemerkung: text(form, "bemerkung") || null });
  revalidatePath(`/material/bestellungen/${id}`);
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function bestellStatusSichern(_v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const id = text(form, "bestellungId");
  const ziel = text(form, "ziel");
  if (ziel !== "bestellt" && ziel !== "storniert") return { fehler: "Unbekannte Aktion." };
  const e = await bestellStatusSetzen(D(), w, id, ziel);
  revalidatePath(`/material/bestellungen/${id}`);
  revalidatePath("/material/bestellungen");
  revalidatePath("/material/bestellvorschlag");
  return e.ok ? { meldung: ziel === "bestellt" ? "Als bestellt markiert." : "Storniert." } : { fehler: e.fehler };
}

export async function wareneingangSichern(v: BestellStatusMeldung, form: FormData): Promise<BestellStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const m = mengeLesen(text(form, "menge"));
  if (m === null || m <= 0) return { fehler: "Menge ungültig.", werte: werteAus(form), versuch };
  const e = await wareneingangBuchen(D(), w, { positionId: text(form, "positionId"), lagerplatzId: text(form, "lagerplatzId"), mengeTausendstel: m, bemerkung: text(form, "bemerkung") });
  const id = text(form, "bestellungId");
  revalidatePath(`/material/bestellungen/${id}`);
  revalidatePath("/material/lager");
  if (!e.ok) return { fehler: e.fehler, werte: werteAus(form), versuch };
  return { meldung: e.wert.erledigt ? "Gebucht, Bestellung erledigt." : "Gebucht.", versuch };
}
