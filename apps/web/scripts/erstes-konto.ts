/**
 * Legt beim allerersten Start ein Konto mit Benutzername und Passwort an, bevor Microsoft 365 eingerichtet ist.
 * Die E-Mail muss SIO_ERST_ADMIN_EMAIL entsprechen; bei der ersten Anmeldung wird das Konto Administrator.
 *
 *   pnpm --filter @sio/web konto:erstes -- <benutzername> "<Vorname Nachname>"
 * Das Passwort wird aus der Umgebungsvariable SIO_ERST_PASSWORT gelesen (nicht als Argument, damit es nicht im Verlauf landet).
 */
import type { Db } from "@sio/db";
import { db } from "../src/lib/db";
import { passwortKontoAnlegen } from "../src/module/verwaltung/konten";

const [benutzername, name] = process.argv.slice(2).filter((a) => a !== "--");
const passwort = process.env.SIO_ERST_PASSWORT ?? "";
const email = process.env.SIO_ERST_ADMIN_EMAIL ?? "";

if (!benutzername || !name || !email) {
  console.error("Aufruf: konto:erstes -- <benutzername> \"<Name>\"; SIO_ERST_ADMIN_EMAIL und SIO_ERST_PASSWORT setzen.");
  process.exit(1);
}

const e = await passwortKontoAnlegen(db as unknown as Db, null, { name, benutzername, passwort, email });
if (!e.ok) {
  console.error(e.meldung);
  process.exit(1);
}
console.log(`Konto ${benutzername} angelegt. Bei der ersten Anmeldung wird es Administrator.`);
process.exit(0);
