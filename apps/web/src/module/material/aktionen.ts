"use server";

import { CI40_VORGABEWERTE, COVER_VORGABEN, chfZuRappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { artikelAnlegen, heute, preisSetzen } from "./artikel";
import { einheitAktivSetzen, einheitAnlegen } from "./einheiten";
import { lieferantEntfernen, lieferantZuordnen } from "./lieferanten";
import { vorgabeSetzen, vorgabenEinspielen } from "./vorgaben";

export interface AktionsStatus {
  meldung?: string;
  fehler?: string;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };

function zahlOderNull(form: FormData, name: string): number | null {
  const v = String(form.get(name) ?? "").trim();
  return v === "" ? null : Number(v);
}

export async function artikelSpeichern(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const e = await artikelAnlegen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, {
    nummer: String(form.get("nummer") ?? ""),
    bezeichnung: String(form.get("bezeichnung") ?? ""),
    einheit: String(form.get("einheit") ?? ""),
    beschaffung: String(form.get("beschaffung") ?? "lagergefuehrt"),
    lagerlaengeMm: zahlOderNull(form, "lagerlaengeMm"),
    abwicklungMm: zahlOderNull(form, "abwicklungMm"),
    abwicklungEloxiertMm: zahlOderNull(form, "abwicklungEloxiertMm"),
    mindestbestand: zahlOderNull(form, "mindestbestand"),
    zielbestand: zahlOderNull(form, "zielbestand"),
  });
  revalidatePath("/material/artikel");
  return e.ok ? { meldung: "Artikel angelegt." } : { fehler: e.fehler };
}

export async function preisSpeichern(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  let betrag: number;
  try {
    betrag = chfZuRappen(String(form.get("betrag") ?? ""));
  } catch {
    return { fehler: "Preis in CHF eingeben, z. B. 18.50." };
  }
  const e = await preisSetzen(
    db as unknown as Db,
    { id: s.benutzerId, rollen: s.rollen },
    String(form.get("artikelId") ?? ""),
    String(form.get("preisart") ?? ""),
    betrag,
    String(form.get("gueltigAb") || heute()),
  );
  revalidatePath("/material/artikel");
  return e.ok ? { meldung: "Preis gespeichert." } : { fehler: e.fehler };
}

export async function vorgabeSpeichern(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const e = await vorgabeSetzen(
    db as unknown as Db,
    { id: s.benutzerId, rollen: s.rollen },
    String(form.get("schluessel") ?? ""),
    String(form.get("wert") ?? ""),
    String(form.get("gueltigAb") || heute()),
  );
  revalidatePath("/verwaltung/vorgaben");
  return e.ok ? { meldung: "Gespeichert." } : { fehler: e.fehler };
}

export async function ci40VorgabenEinspielen(_v: AktionsStatus): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const e = await vorgabenEinspielen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, [...CI40_VORGABEWERTE, ...COVER_VORGABEN], heute());
  revalidatePath("/verwaltung/vorgaben");
  return e.ok ? { meldung: `${e.wert} Vorgabewerte eingespielt.` } : { fehler: e.fehler };
}

export async function einheitSpeichern(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const e = await einheitAnlegen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, String(form.get("kuerzel") ?? ""), String(form.get("bezeichnung") ?? ""));
  revalidatePath("/verwaltung/einheiten");
  return e.ok ? { meldung: "Einheit angelegt." } : { fehler: e.fehler };
}

export async function einheitUmschalten(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const e = await einheitAktivSetzen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, String(form.get("kuerzel") ?? ""), form.get("aktiv") === "ja");
  revalidatePath("/verwaltung/einheiten");
  return e.ok ? {} : { fehler: e.fehler };
}

function ganzOderNull(form: FormData, name: string): number | null {
  const v = String(form.get(name) ?? "").trim();
  return v === "" ? null : Number(v);
}

export async function lieferantSpeichern(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const artikelId = String(form.get("artikelId") ?? "");
  let preisRappen: number | null = null;
  const preis = String(form.get("preis") ?? "").trim();
  if (preis) {
    try {
      preisRappen = chfZuRappen(preis);
    } catch {
      return { fehler: "Preis in CHF eingeben, z. B. 0.12." };
    }
  }
  const e = await lieferantZuordnen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, {
    artikelId,
    lieferantId: String(form.get("lieferantId") ?? ""),
    bestellnummer: String(form.get("bestellnummer") ?? ""),
    preisRappen,
    mindestmenge: ganzOderNull(form, "mindestmenge"),
    verpackungseinheit: ganzOderNull(form, "verpackungseinheit"),
    lieferzeitTage: ganzOderNull(form, "lieferzeitTage"),
    bevorzugt: form.get("bevorzugt") === "ja",
  });
  revalidatePath(`/material/artikel/${artikelId}`);
  return e.ok ? { meldung: "Lieferant gespeichert." } : { fehler: e.fehler };
}

export async function lieferantLoeschen(_v: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const s = await aktuelleSitzung();
  if (!s) return NICHT_ANGEMELDET;
  const artikelId = String(form.get("artikelId") ?? "");
  const e = await lieferantEntfernen(db as unknown as Db, { id: s.benutzerId, rollen: s.rollen }, artikelId, String(form.get("lieferantId") ?? ""));
  revalidatePath(`/material/artikel/${artikelId}`);
  return e.ok ? {} : { fehler: e.fehler };
}
