"use server";

import { chfZuRappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { prozentZuBasispunkte } from "../kontakte/kontakte";
import { BELEG_ART_NAMEN, belegAbschliessen, belegKopfAendern, folgebelegAnlegen, offerteAnlegen, positionEntfernen, positionHinzufuegen } from "./belege";
import { mengeLesen } from "./berechnung";
import { zahlungsempfaengerSpeichern } from "./zahlteil";

export interface BelegStatusMeldung {
  meldung?: string;
  fehler?: string;
  versuch?: number;
}

const NICHT_ANGEMELDET = { fehler: "Nicht angemeldet." };

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

function prozent(form: FormData, name: string): number | { fehler: string } {
  const r = prozentZuBasispunkte(String(form.get(name) ?? ""));
  return r === null ? 0 : r;
}

export async function offerteNeu(_v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const projektId = String(form.get("projektId") ?? "");
  const e = await offerteAnlegen(db as unknown as Db, w, projektId);
  if (!e.ok) return { fehler: e.fehler };
  revalidatePath(`/projekte/${projektId}`);
  redirect(`/belege/${e.wert.id}`);
}

export async function positionNeu(v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const belegId = String(form.get("belegId") ?? "");
  const versuch = (v.versuch ?? 0) + 1;
  const menge = mengeLesen(String(form.get("menge") ?? ""));
  if (menge === null) return { fehler: "Menge als Zahl eingeben, z. B. 2.5.", versuch };
  const rabatt = prozent(form, "rabatt");
  if (typeof rabatt === "object") return { fehler: rabatt.fehler, versuch };
  let preis: number | null = null;
  const preisText = String(form.get("preis") ?? "").trim();
  if (preisText) {
    try {
      preis = chfZuRappen(preisText);
    } catch {
      return { fehler: "Preis in CHF eingeben, z. B. 18.50.", versuch };
    }
  }
  const e = await positionHinzufuegen(db as unknown as Db, w, belegId, {
    artikelId: String(form.get("artikelId") ?? "") || null,
    text: String(form.get("text") ?? ""),
    einheit: String(form.get("einheit") ?? ""),
    mengeTausendstel: menge,
    einzelpreisRappen: preis,
    rabattBp: rabatt,
  });
  revalidatePath(`/belege/${belegId}`);
  return e.ok ? { meldung: "Position hinzugefügt.", versuch } : { fehler: e.fehler, versuch };
}

export async function positionWeg(_v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const belegId = String(form.get("belegId") ?? "");
  const e = await positionEntfernen(db as unknown as Db, w, belegId, String(form.get("positionId") ?? ""));
  revalidatePath(`/belege/${belegId}`);
  return e.ok ? {} : { fehler: e.fehler };
}

export async function kopfSpeichern(v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const belegId = String(form.get("belegId") ?? "");
  const versuch = (v.versuch ?? 0) + 1;
  const rabatt = prozent(form, "rabatt");
  if (typeof rabatt === "object") return { fehler: rabatt.fehler, versuch };
  const e = await belegKopfAendern(db as unknown as Db, w, belegId, {
    titel: String(form.get("titel") ?? ""),
    einleitung: String(form.get("einleitung") ?? ""),
    schluss: String(form.get("schluss") ?? ""),
    rabattBp: rabatt,
    ...(form.has("liefertermin") ? { liefertermin: String(form.get("liefertermin") ?? "") } : {}),
  });
  revalidatePath(`/belege/${belegId}`);
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, versuch };
}

export async function abschliessen(_v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const belegId = String(form.get("belegId") ?? "");
  const e = await belegAbschliessen(db as unknown as Db, w, belegId);
  revalidatePath(`/belege/${belegId}`);
  return e.ok ? { meldung: "Abgeschlossen." } : { fehler: e.fehler };
}

export async function folgebelegNeu(_v: BelegStatusMeldung, form: FormData): Promise<BelegStatusMeldung> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const quelleId = String(form.get("quelleId") ?? "");
  const art = String(form.get("art") ?? "");
  if (!(art in BELEG_ART_NAMEN)) return { fehler: "Unbekannte Belegart." };
  const optionen: { anzahlungBp?: number } = {};
  if (art === "vorauszahlung") {
    const bp = prozentZuBasispunkte(String(form.get("anzahlung") ?? ""));
    if (bp === null || typeof bp !== "number") return { fehler: "Anzahlung in % angeben, z. B. 30." };
    optionen.anzahlungBp = bp;
  }
  const e = await folgebelegAnlegen(db as unknown as Db, w, quelleId, art as keyof typeof BELEG_ART_NAMEN, optionen);
  if (!e.ok) return { fehler: e.fehler };
  revalidatePath(`/belege/${quelleId}`);
  redirect(`/belege/${e.wert.id}`);
}

export interface ZahlungsempfaengerStatus extends BelegStatusMeldung {
  /** Eingaben nach einem Fehler, damit das Formular sie behält (React setzt Formulare nach der Aktion zurück) */
  werte?: Record<"name" | "strasse" | "hausnummer" | "plz" | "ort" | "land" | "qrIban" | "telefon" | "email" | "webseite", string>;
}

export async function zahlungsempfaengerSichern(v: ZahlungsempfaengerStatus, form: FormData): Promise<ZahlungsempfaengerStatus> {
  const w = await wer();
  if (!w) return NICHT_ANGEMELDET;
  const t = (n: string) => String(form.get(n) ?? "");
  const werte = { name: t("name"), strasse: t("strasse"), hausnummer: t("hausnummer"), plz: t("plz"), ort: t("ort"), land: t("land"), qrIban: t("qrIban"), telefon: t("telefon"), email: t("email"), webseite: t("webseite") };
  const e = await zahlungsempfaengerSpeichern(db as unknown as Db, w, werte);
  const versuch = (v.versuch ?? 0) + 1;
  revalidatePath("/verwaltung/zahlungsempfaenger");
  return e.ok ? { meldung: "Gespeichert.", versuch } : { fehler: e.fehler, werte, versuch };
}
