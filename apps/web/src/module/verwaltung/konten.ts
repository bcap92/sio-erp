import { protokoll, type Db } from "@sio/db";
import { auth } from "@/lib/auth";

export type KontoErgebnis = { ok: true; benutzerId: string } | { ok: false; meldung: string };

const BENUTZERNAME = /^[a-z0-9._-]{3,30}$/;

/**
 * Legt ein Konto mit Benutzername und Passwort an (z. B. für die Montage, ohne M365).
 * Aufrufer muss vorher prüfen, dass die ausführende Person Administrator ist.
 * Ohne E-Mail wird eine nicht zustellbare Adresse unter der reservierten Endung .invalid verwendet.
 */
export async function passwortKontoAnlegen(
  db: Db,
  ausfuehrendId: string | null,
  eingabe: { name: string; benutzername: string; passwort: string; email?: string },
): Promise<KontoErgebnis> {
  const benutzername = eingabe.benutzername.trim().toLowerCase();
  if (!BENUTZERNAME.test(benutzername)) {
    return { ok: false, meldung: "Benutzername: 3–30 Zeichen, nur a–z, 0–9, Punkt, Bindestrich, Unterstrich." };
  }
  if (eingabe.passwort.length < 12) return { ok: false, meldung: "Passwort: mindestens 12 Zeichen." };
  if (eingabe.name.trim().length === 0) return { ok: false, meldung: "Name fehlt." };

  const ctx = await auth.$context;
  const email = (eingabe.email?.trim() || `${benutzername}@benutzer.sio-erp.invalid`).toLowerCase();
  if (await ctx.internalAdapter.findUserByEmail(email)) return { ok: false, meldung: "Diese E-Mail ist schon vergeben." };

  const person = await ctx.internalAdapter.createUser({
    name: eingabe.name.trim(),
    email,
    emailVerified: true,
    username: benutzername,
    displayUsername: benutzername,
  }, { method: "admin" });
  await ctx.internalAdapter.linkAccount({
    userId: person.id,
    providerId: "credential",
    accountId: person.id,
    password: await ctx.password.hash(eingabe.passwort),
  });
  await db.insert(protokoll).values({
    benutzerId: ausfuehrendId,
    aktion: "konto_angelegt",
    objektTyp: "benutzer",
    objektId: person.id,
    details: { benutzername },
  });
  return { ok: true, benutzerId: person.id };
}
