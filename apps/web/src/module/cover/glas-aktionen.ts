"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { glasbestellungAnlegen, glasbestellungStatusSetzen } from "./glasbestellung";
import { verschlussbestellungAnlegen, verschlussbestellungStatusSetzen } from "./verschlussbestellung";

export interface GlasMeldung {
  meldung?: string;
  fehler?: string;
  versuch?: number;
}

const text = (f: FormData, n: string) => String(f.get(n) ?? "");

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

/** Rücksprung in die COVER-Maske (Bereich Einkauf), sonst zur Bestellung. */
function zurueck(form: FormData): string | null {
  const z = text(form, "zurueck");
  return /^\/projekte\/[0-9a-f-]{36}\/cover\/[0-9a-f-]{36}\?bereich=einkauf$/.test(z) ? z : null;
}

export async function glasbestellungSichern(v: GlasMeldung, form: FormData): Promise<GlasMeldung> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const r = await glasbestellungAnlegen(db as unknown as Db, w, {
    lieferantId: text(form, "lieferantId"),
    anlageIds: form.getAll("anlage").map(String),
    liefertermin: text(form, "liefertermin") || null,
    bemerkung: text(form, "bemerkung") || null,
  });
  if (!r.ok) return { fehler: r.fehler, versuch };
  revalidatePath("/cover/glasbestellungen");
  redirect(zurueck(form) ?? `/cover/glasbestellungen/${r.wert.id}`);
}

export async function glasStatusSichern(v: GlasMeldung, form: FormData): Promise<GlasMeldung> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const id = text(form, "id");
  const ziel = text(form, "ziel");
  if (ziel !== "bestellt" && ziel !== "erledigt" && ziel !== "storniert") return { fehler: "Ungültig." };
  const r = await glasbestellungStatusSetzen(db as unknown as Db, w, id, ziel);
  revalidatePath(`/cover/glasbestellungen/${id}`);
  revalidatePath("/cover/glasbestellungen");
  return r.ok ? { meldung: "Gespeichert.", versuch: (v.versuch ?? 0) + 1 } : { fehler: r.fehler, versuch: (v.versuch ?? 0) + 1 };
}

export async function verschlussbestellungSichern(v: GlasMeldung, form: FormData): Promise<GlasMeldung> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const gruppe = text(form, "gruppe");
  const r = await verschlussbestellungAnlegen(db as unknown as Db, w, {
    lieferantId: text(form, "lieferantId"),
    gruppe: gruppe === "drehgriff" ? "drehgriff" : "seil",
    anlageIds: form.getAll("anlage").map(String),
    liefertermin: text(form, "liefertermin") || null,
    bemerkung: text(form, "bemerkung") || null,
  });
  if (!r.ok) return { fehler: r.fehler, versuch };
  revalidatePath("/cover/verschlussbestellungen");
  redirect(zurueck(form) ?? `/cover/verschlussbestellungen/${r.wert.id}`);
}

export async function verschlussStatusSichern(v: GlasMeldung, form: FormData): Promise<GlasMeldung> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const id = text(form, "id");
  const ziel = text(form, "ziel");
  if (ziel !== "bestellt" && ziel !== "erledigt" && ziel !== "storniert") return { fehler: "Ungültig." };
  const r = await verschlussbestellungStatusSetzen(db as unknown as Db, w, id, ziel);
  revalidatePath(`/cover/verschlussbestellungen/${id}`);
  revalidatePath("/cover/verschlussbestellungen");
  return r.ok ? { meldung: "Gespeichert.", versuch: (v.versuch ?? 0) + 1 } : { fehler: r.fehler, versuch: (v.versuch ?? 0) + 1 };
}
