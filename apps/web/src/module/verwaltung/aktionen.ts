"use server";

import type { Db } from "@sio/db";
import { darfRollenZuteilen, ROLLEN } from "@sio/rechte";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { rollenSetzen } from "./benutzer";
import { passwortKontoAnlegen } from "./konten";

export interface AktionsStatus {
  meldung?: string;
  fehler?: string;
}

const GRUENDE = {
  keine_berechtigung: "Nur der Administrator darf Rollen zuteilen.",
  unbekannte_rolle: "Unbekannte Rolle.",
  letzter_administrator: "Der letzte Administrator kann seine Rolle nicht abgeben.",
} as const;

export async function rollenSpeichern(_vorher: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const sitzung = await aktuelleSitzung();
  if (!sitzung || !darfRollenZuteilen(sitzung.rollen)) return { fehler: GRUENDE.keine_berechtigung };
  const zielId = String(form.get("benutzerId") ?? "");
  const rollen = ROLLEN.filter((r) => form.get(`rolle_${r}`) === "on");
  const e = await rollenSetzen(db as unknown as Db, sitzung.benutzerId, zielId, rollen);
  revalidatePath("/verwaltung/benutzer");
  return e.ok ? { meldung: "Rollen gespeichert." } : { fehler: GRUENDE[e.grund] };
}

export async function kontoAnlegen(_vorher: AktionsStatus, form: FormData): Promise<AktionsStatus> {
  const sitzung = await aktuelleSitzung();
  if (!sitzung || !darfRollenZuteilen(sitzung.rollen)) return { fehler: "Nur der Administrator darf Konten anlegen." };
  const e = await passwortKontoAnlegen(db as unknown as Db, sitzung.benutzerId, {
    name: String(form.get("name") ?? ""),
    benutzername: String(form.get("benutzername") ?? ""),
    passwort: String(form.get("passwort") ?? ""),
  });
  revalidatePath("/verwaltung/benutzer");
  return e.ok ? { meldung: "Konto angelegt. Jetzt Rollen zuteilen." } : { fehler: e.meldung };
}
