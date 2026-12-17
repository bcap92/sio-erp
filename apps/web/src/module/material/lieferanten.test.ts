import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "./artikel";
import { lieferantEntfernen, lieferantenZuArtikel, lieferantZuordnen } from "./lieferanten";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const werkstatt = { id: "ws", rollen: ["werkstatt"] as const };
let artikelId = "";
let lieferA = "";
let lieferB = "";
let endkunde = "";

async function kontakt(name: string, rollen: string[]) {
  const e = await kontaktAnlegen(db, avor, { art: "firma", name, rollen });
  if (!e.ok) throw new Error(e.fehler);
  return e.wert.id;
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
  const a = await artikelAnlegen(db, avor, { nummer: "S-1", bezeichnung: "Schraube", einheit: "Stk" });
  if (!a.ok) throw new Error(a.fehler);
  artikelId = a.wert.id;
  lieferA = await kontakt("Schrauben Muster AG", ["lieferant"]);
  lieferB = await kontakt("Beschlag Beispiel GmbH", ["lieferant"]);
  endkunde = await kontakt("Kunde Test AG", ["endkunde"]);
});

describe("Lieferanten je Artikel", () => {
  it("ordnet zu, aktualisiert und protokolliert", async () => {
    expect(await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, bestellnummer: "A-77", preisRappen: 12, mindestmenge: 100, verpackungseinheit: 50, lieferzeitTage: 5 })).toEqual({ ok: true, wert: null });
    expect(await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, bestellnummer: "A-78", preisRappen: 13 })).toEqual({ ok: true, wert: null });
    const l = await lieferantenZuArtikel(db, artikelId, true);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ lieferant: "Schrauben Muster AG", bestellnummer: "A-78", preisRappen: 13, mindestmenge: null });
    const p = await db.select().from(protokoll).where(eq(protokoll.objektId, artikelId));
    expect(p.map((x) => x.aktion).filter((a) => a.startsWith("artikel_lieferant"))).toEqual(["artikel_lieferant_zugeordnet", "artikel_lieferant_geaendert"]);
  });

  it("höchstens ein bevorzugter Lieferant, der zuerst kommt", async () => {
    await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, bevorzugt: true, lieferzeitTage: 10 });
    await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferB, bevorzugt: true, lieferzeitTage: 2 });
    const l = await lieferantenZuArtikel(db, artikelId);
    expect(l.map((x) => [x.lieferant, x.bevorzugt])).toEqual([["Beschlag Beispiel GmbH", true], ["Schrauben Muster AG", false]]);
  });

  it("Preise nur mit Preisrecht", async () => {
    await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, preisRappen: 12 });
    expect((await lieferantenZuArtikel(db, artikelId))[0]?.preisRappen).toBeNull();
  });

  it("nur aktive Lieferanten, gültige Zahlen und mit Recht", async () => {
    expect(await lieferantZuordnen(db, avor, { artikelId, lieferantId: endkunde })).toEqual({ ok: false, fehler: "Kontakt ist kein aktiver Lieferant." });
    expect((await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, mindestmenge: 0 })).ok).toBe(false);
    expect((await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA, preisRappen: 1.5 })).ok).toBe(false);
    expect((await lieferantZuordnen(db, werkstatt, { artikelId, lieferantId: lieferA })).ok).toBe(false);
  });

  it("entfernt eine Zuordnung", async () => {
    await lieferantZuordnen(db, avor, { artikelId, lieferantId: lieferA });
    expect(await lieferantEntfernen(db, avor, artikelId, lieferA)).toEqual({ ok: true, wert: null });
    expect(await lieferantenZuArtikel(db, artikelId)).toEqual([]);
    expect((await lieferantEntfernen(db, avor, artikelId, lieferA)).ok).toBe(false);
  });
});
