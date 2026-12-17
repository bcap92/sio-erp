"use server";

import type { Db } from "@sio/db";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { aktuellesTerminal, TERMINAL_COOKIE } from "@/lib/terminal-geraet";
import { aktuelleSitzung } from "@/lib/sitzung";
import type { ZeitStatus } from "./aktionen";
import {
  badgeAnmelden,
  badgeEntfernen,
  badgeSetzen,
  pinAendern,
  terminalAktion,
  terminalAktivSetzen,
  terminalAnlegen,
  terminalPerson,
  ticketErstellen,
  ticketPruefen,
  type TerminalPerson,
} from "./terminal";

const text = (f: FormData, n: string) => String(f.get(n) ?? "");
const D = () => db as unknown as Db;

async function wer() {
  const s = await aktuelleSitzung();
  return s ? { id: s.benutzerId, rollen: s.rollen } : null;
}

function geheimnis(): string {
  const g = process.env.BETTER_AUTH_SECRET;
  if (!g) throw new Error("BETTER_AUTH_SECRET fehlt");
  return g;
}

/**
 * Dieses Gerät als Terminal einrichten: Schlüssel als Cookie setzen und den Administrator abmelden,
 * damit auf dem Gerät keine persönliche Sitzung offen bleibt.
 */
export async function terminalEinrichten(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const e = await terminalAnlegen(D(), w, { bezeichnung: text(form, "bezeichnung"), art: text(form, "art") });
  if (!e.ok) return { fehler: e.fehler, werte: { bezeichnung: text(form, "bezeichnung"), art: text(form, "art") }, versuch };
  (await cookies()).set(TERMINAL_COOKIE, e.wert.schluessel, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && !process.env.BETTER_AUTH_URL?.startsWith("http://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 5,
  });
  await auth.api.signOut({ headers: await headers() });
  redirect("/terminal");
}

export async function terminalUmschalten(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const e = await terminalAktivSetzen(D(), w, text(form, "id"), text(form, "aktiv") === "1");
  revalidatePath("/verwaltung/terminals");
  return e.ok ? { meldung: "Gespeichert." } : { fehler: e.fehler };
}

export async function badgeSpeichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const benutzerId = text(form, "benutzerId");
  const e = await badgeSetzen(D(), w, { benutzerId, badge: text(form, "badge"), pin: text(form, "pin") });
  revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
  return e.ok ? { meldung: "Badge und PIN gespeichert.", versuch } : { fehler: e.fehler, versuch };
}

export async function badgeLoeschen(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const benutzerId = text(form, "benutzerId");
  const e = await badgeEntfernen(D(), w, benutzerId);
  revalidatePath(`/zeit/mitarbeitende/${benutzerId}`);
  return e.ok ? { meldung: "Badge entfernt." } : { fehler: e.fehler };
}

export async function pinSpeichern(v: ZeitStatus, form: FormData): Promise<ZeitStatus> {
  const w = await wer();
  if (!w) return { fehler: "Nicht angemeldet." };
  const versuch = (v.versuch ?? 0) + 1;
  const e = await pinAendern(D(), w, text(form, "alt"), text(form, "neu"));
  return e.ok ? { meldung: "PIN geändert.", versuch } : { fehler: e.fehler, versuch };
}

// ---------- am Gerät ----------

export type TerminalAntwort = { ok: true; ticket: string; person: TerminalPerson; meldung?: string } | { ok: false; fehler: string; abmelden?: boolean };

export async function amTerminalAnmelden(badge: string, pin: string): Promise<TerminalAntwort> {
  const t = await aktuellesTerminal();
  if (!t) return { ok: false, fehler: "Dieses Gerät ist nicht (mehr) als Terminal eingerichtet.", abmelden: true };
  const e = await badgeAnmelden(D(), String(badge), String(pin));
  if (!e.ok) return { ok: false, fehler: e.fehler, abmelden: true };
  return { ok: true, ticket: ticketErstellen(geheimnis(), e.wert.benutzerId, t.id), person: await terminalPerson(D(), e.wert.benutzerId, t.art) };
}

export async function amTerminalAusfuehren(ticket: string, aktion: string, gangId: string | null): Promise<TerminalAntwort> {
  const t = await aktuellesTerminal();
  if (!t) return { ok: false, fehler: "Dieses Gerät ist nicht (mehr) als Terminal eingerichtet.", abmelden: true };
  const benutzerId = ticketPruefen(geheimnis(), String(ticket), t.id);
  if (!benutzerId) return { ok: false, fehler: "Zeit abgelaufen. Bitte Badge erneut anhalten.", abmelden: true };
  const e = await terminalAktion(D(), benutzerId, t.art, String(aktion), gangId ? String(gangId) : null);
  const person = await terminalPerson(D(), benutzerId, t.art);
  return e.ok ? { ok: true, ticket, person, meldung: e.wert } : { ok: false, fehler: e.fehler };
}
