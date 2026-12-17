import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { belegAbschliessen, folgebelegAnlegen, MWST_SCHLUESSEL, offerteAnlegen, positionHinzufuegen, ZAHLUNGSFRIST_SCHLUESSEL } from "./belege";
import { qrReferenz } from "./qr";
import { belegZuReferenz, zahlteilLesen, zahlungsempfaengerSpeichern } from "./zahlteil";

// Öffentliches Beispiel aus den SIX Implementation Guidelines, kein echtes Konto
const QR_IBAN = "CH44 3199 9123 0008 8901 2";
let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };
const empfaenger = { name: "Beispiel Metallbau AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", qrIban: QR_IBAN };

async function rechnung() {
  const ek = await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"], plz: "3000", ort: "Bern" });
  const fp = await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"], strasse: "Hauptgasse 7", plz: "3600", ort: "Thun" });
  if (!ek.ok || !fp.ok) throw new Error();
  const p = await projektAnlegen(db, avor, { bezeichnung: "Fassade", kontakte: { endkunde: ek.wert.id, besteller: fp.wert.id } });
  if (!p.ok) throw new Error(p.fehler);
  await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01");
  await vorgabeSetzen(db, admin, ZAHLUNGSFRIST_SCHLUESSEL, "30", "2020-01-01");
  const o = await offerteAnlegen(db, avor, p.wert.id);
  if (!o.ok) throw new Error(o.fehler);
  await positionHinzufuegen(db, avor, o.wert.id, { text: "System", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 100000 });
  await belegAbschliessen(db, avor, o.wert.id);
  const ab = await folgebelegAnlegen(db, avor, o.wert.id, "auftragsbestaetigung");
  if (!ab.ok) throw new Error(ab.fehler);
  await belegAbschliessen(db, avor, ab.wert.id);
  const r = await folgebelegAnlegen(db, avor, ab.wert.id, "rechnung");
  if (!r.ok) throw new Error(r.fehler);
  return { rechnung: r.wert, ab: ab.wert };
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "admin"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
});

describe("Zahlungsempfänger", () => {
  it("nur Administrator, nur QR-IBAN, Protokoll ohne volle IBAN", async () => {
    expect(await zahlungsempfaengerSpeichern(db, avor, empfaenger)).toMatchObject({ ok: false });
    expect(await zahlungsempfaengerSpeichern(db, admin, { ...empfaenger, qrIban: "CH93 0076 2011 6238 5295 7" })).toMatchObject({ ok: false });
    expect(await zahlungsempfaengerSpeichern(db, admin, empfaenger)).toEqual({ ok: true, wert: null });
    expect(await zahlungsempfaengerSpeichern(db, admin, { ...empfaenger, ort: "Thun" })).toEqual({ ok: true, wert: null });
    const p = await db.select().from(protokoll).where(eq(protokoll.aktion, "zahlungsempfaenger_gespeichert"));
    expect(p).toHaveLength(2);
    expect(JSON.stringify(p)).not.toContain("CH4431999");
  });
});

describe("QR-Zahlteil", () => {
  it("erst für abgeschlossene Rechnung und mit Kontodaten", async () => {
    const { rechnung: r, ab } = await rechnung();
    expect(await zahlteilLesen(db, ab.id)).toBeNull();
    expect(await zahlteilLesen(db, r.id)).toBeNull();
    await belegAbschliessen(db, avor, r.id);
    expect(await zahlteilLesen(db, r.id)).toMatchObject({ fehler: expect.stringContaining("Kontodaten") });
    await zahlungsempfaengerSpeichern(db, admin, empfaenger);
    const z = await zahlteilLesen(db, r.id);
    if (!z || "fehler" in z) throw new Error(JSON.stringify(z));
    // 1000.00 + 8.1 % MWST = 1081.00
    expect(z).toMatchObject({ betragRappen: 108100, referenz: qrReferenz(r.nummer), mitteilung: `Rechnung ${r.nummer}, Projekt ${new Date().getFullYear()}-0001-00` });
    expect(z.zahler).toEqual({ name: "Partner AG", strasse: "Hauptgasse", hausnummer: "7", plz: "3600", ort: "Thun", land: "CH" });
    expect(z.inhalt.split("\n")[18]).toBe("1081.00");
    expect(await belegZuReferenz(db, z.referenz)).toEqual({ id: r.id, nummer: r.nummer });
    expect(await belegZuReferenz(db, "000000000000000000000000001")).toBeNull();
  });
});
