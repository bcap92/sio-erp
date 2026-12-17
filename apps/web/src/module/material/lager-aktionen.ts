"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeLesen } from "../belege/berechnung";
import { zaehlungBuchen, type Zaehlung } from "./inventur";
import { inventurBuchen, lagerBuchen } from "./lager";
import { artikelLagerplatzSetzen, lagerplatzAktivSetzen, lagerplatzSpeichern } from "./lagerplaetze";

export interface LagerStatus {
  meldung?: string;
  fehler?: string;
  werte?: Record<string, string>;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };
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

export async function buchungSichern(v: LagerStatus, form: FormData): Promise<LagerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const artikelId = text(form, "artikelId");
  const versuch = (v.versuch ?? 0) + 1;
  const art = text(form, "art");
  const menge = mengeLesen(text(form, "menge"));
  if (menge === null) return { fehler: "Menge ungültig.", werte: werteAus(form), versuch };
  let e;
  if (art === "inventur") {
    e = await inventurBuchen(db as unknown as Db, w, { artikelId, lagerplatzId: text(form, "lagerplatzId"), istTausendstel: menge, bemerkung: text(form, "bemerkung") });
  } else if (art === "zugang" || art === "entnahme") {
    e = await lagerBuchen(db as unknown as Db, w, { artikelId, lagerplatzId: text(form, "lagerplatzId"), art, mengeTausendstel: menge, bemerkung: text(form, "bemerkung") });
  } else return { fehler: "Buchungsart wählen.", werte: werteAus(form), versuch };
  revalidatePath(`/material/artikel/${artikelId}`);
  revalidatePath("/material/lager");
  if (!e.ok) return { fehler: e.fehler, werte: werteAus(form), versuch };
  return { meldung: art === "inventur" ? "Inventur gebucht." : art === "zugang" ? "Zugang gebucht." : "Entnahme gebucht.", versuch };
}

export async function standardplatzSichern(_v: LagerStatus, form: FormData): Promise<LagerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const artikelId = text(form, "artikelId");
  const e = await artikelLagerplatzSetzen(db as unknown as Db, w, artikelId, text(form, "lagerplatzId") || null);
  revalidatePath(`/material/artikel/${artikelId}`);
  return e.ok ? { meldung: "Gespeichert." } : { fehler: e.fehler };
}

export async function lagerplatzSichern(v: LagerStatus, form: FormData): Promise<LagerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const id = text(form, "id");
  const e = await lagerplatzSpeichern(db as unknown as Db, w, { ...(id ? { id } : {}), code: text(form, "code"), bezeichnung: text(form, "bezeichnung") });
  revalidatePath("/material/lagerplaetze");
  const versuch = (v.versuch ?? 0) + 1;
  return e.ok ? { meldung: id ? "Gespeichert." : "Lagerplatz angelegt.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function lagerplatzUmschalten(_v: LagerStatus, form: FormData): Promise<LagerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const e = await lagerplatzAktivSetzen(db as unknown as Db, w, text(form, "id"), form.get("aktiv") === "ja");
  revalidatePath("/material/lagerplaetze");
  return e.ok ? {} : { fehler: e.fehler };
}

/** Inventur: alle gezählten Zeilen der Zählliste auf einmal buchen (Felder «z:<lagerplatzId>:<artikelId>»). */
export async function zaehlungSichern(v: LagerStatus, form: FormData): Promise<LagerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const versuch = (v.versuch ?? 0) + 1;
  const zaehlungen: Zaehlung[] = [];
  for (const [k, roh] of form.entries()) {
    if (!k.startsWith("z:") || typeof roh !== "string" || roh.trim() === "") continue;
    const [, lagerplatzId, artikelId] = k.split(":");
    const menge = mengeLesen(roh);
    if (menge === null || menge < 0) return { fehler: `Ungültige Menge «${roh}». Es wurde nichts gebucht.`, werte: werteAus(form), versuch };
    zaehlungen.push({ lagerplatzId: lagerplatzId ?? "", artikelId: artikelId ?? "", istTausendstel: menge });
  }
  const e = await zaehlungBuchen(db as unknown as Db, w, zaehlungen, text(form, "bemerkung"));
  revalidatePath("/material/lager");
  revalidatePath("/material/inventur");
  if (!e.ok) return { fehler: e.fehler, werte: werteAus(form), versuch };
  return { meldung: `${e.wert.gezaehlt} Zeilen gezählt, ${e.wert.differenzen} Differenzen als Korrektur gebucht.`, versuch };
}
