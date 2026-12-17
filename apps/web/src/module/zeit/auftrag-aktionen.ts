"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import type { ZeitStatus } from "./aktionen";
import { auftragszeitStornieren, gangStarten, gangStoppen, stundenErfassen } from "./auftragszeit";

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

function neuLaden() {
  revalidatePath("/zeit/auftrag");
  revalidatePath("/planung/werkauftraege", "layout");
}

export async function startSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  // Scanner-Code hat Vorrang vor der Auswahl
  const code = text(form, "code").trim() || text(form, "gang");
  const e = await gangStarten(D(), w, code);
  neuLaden();
  return e.ok ? { meldung: `Gestartet: ${e.wert.bezeichnung}`, versuch } : { fehler: e.fehler, versuch };
}

export async function stoppSichern(_v: ZeitStatus): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await gangStoppen(D(), w);
  neuLaden();
  return e.ok ? { meldung: "Gestoppt." } : { fehler: e.fehler };
}

/** «2:30», «2.5» oder «2,5» Stunden in Minuten. */
function dauerLesen(t: string): number | null {
  const v = t.trim().replace(",", ".");
  let m = /^(\d{1,2}):([0-5]\d)$/.exec(v);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^\d{1,2}(\.\d{1,2})?$/.exec(v);
  if (m) return Math.round(Number(v) * 60);
  return null;
}

export async function stundenSichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const minuten = dauerLesen(text(form, "dauer"));
  if (minuten === null) return { fehler: "Dauer in Stunden eingeben, z. B. 2:30 oder 2,5.", werte: werteAus(form), versuch };
  const e = await stundenErfassen(D(), w, { benutzerId: w.id, projektId: text(form, "projektId"), tag: text(form, "tag"), minuten, bemerkung: text(form, "bemerkung") });
  neuLaden();
  return e.ok ? { meldung: "Erfasst.", versuch } : { fehler: e.fehler, werte: werteAus(form), versuch };
}

export async function auftragStornoSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await auftragszeitStornieren(D(), w, text(form, "id"), text(form, "grund"));
  neuLaden();
  return e.ok ? { meldung: "Storniert." } : { fehler: e.fehler };
}
