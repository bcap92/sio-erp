"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { monatBestaetigen, monatFreigeben, monatOeffnen } from "./abschluss";
import type { ZeitStatus } from "./aktionen";

const text = (f: FormData, n: string) => String(f.get(n) ?? "");

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

function neuLaden(benutzerId: string) {
  revalidatePath("/zeit");
  revalidatePath("/zeit/abschluss");
  revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
}

export async function bestaetigenSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await monatBestaetigen(db as unknown as Db, w, text(form, "monat"));
  neuLaden(w.id);
  return e.ok ? { meldung: "Monat bestätigt." } : { fehler: e.fehler };
}

export async function freigebenSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const id = text(form, "benutzerId");
  const e = await monatFreigeben(db as unknown as Db, w, id, text(form, "monat"));
  neuLaden(id);
  return e.ok ? { meldung: "Freigegeben." } : { fehler: e.fehler };
}

export async function oeffnenSichern(_v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const id = text(form, "benutzerId");
  const e = await monatOeffnen(db as unknown as Db, w, id, text(form, "monat"), text(form, "grund"));
  neuLaden(id);
  return e.ok ? { meldung: "Wieder geöffnet." } : { fehler: e.fehler };
}
