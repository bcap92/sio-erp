import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { artikelAnlegen } from "./artikel";
import { bestandJeLagerplatz, bestandsliste, inventurBuchen, lagerBuchen, lagerbewegungen } from "./lager";
import { artikelLagerplatzSetzen, lagerplatzSpeichern } from "./lagerplaetze";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const werkstatt = { id: "ws", rollen: ["werkstatt"] as const };
const bh = { id: "bh", rollen: ["buchhaltung_personal"] as const };
let a1 = "";
let b1 = "";
let profil = "";
let schraube = "";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "ws", "bh"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
  a1 = ok(await lagerplatzSpeichern(db, avor, { code: "A-1", bezeichnung: "" })).id;
  b1 = ok(await lagerplatzSpeichern(db, avor, { code: "B-1", bezeichnung: "" })).id;
  profil = ok(await artikelAnlegen(db, avor, { nummer: "PR-1", bezeichnung: "Profil Test", einheit: "m", lagerlaengeMm: 6000, mindestbestand: 10 })).id;
  schraube = ok(await artikelAnlegen(db, avor, { nummer: "SC-1", bezeichnung: "Schraube", einheit: "Stk", mindestbestand: 100 })).id;
  ok(await artikelLagerplatzSetzen(db, avor, profil, b1));
});

describe("Lagerbuchungen", () => {
  it("Zugang, Entnahme, Bestand je Platz; Stangen nur ganz; nicht unter null", async () => {
    expect(ok(await lagerBuchen(db, avor, { artikelId: profil, lagerplatzId: b1, art: "zugang", mengeTausendstel: 12000, bemerkung: "Lieferung" }))).toEqual({ bestandTausendstel: 12000 });
    expect(await lagerBuchen(db, avor, { artikelId: profil, lagerplatzId: b1, art: "zugang", mengeTausendstel: 1500 })).toEqual({ ok: false, fehler: "Stangenware nur in ganzen Stangen buchen." });
    expect(await lagerBuchen(db, avor, { artikelId: profil, lagerplatzId: b1, art: "zugang", mengeTausendstel: 0 })).toEqual({ ok: false, fehler: "Menge muss grösser als 0 sein." });
    // Werkstatt darf entnehmen, aber nicht zubuchen
    expect(ok(await lagerBuchen(db, werkstatt, { artikelId: profil, lagerplatzId: b1, art: "entnahme", mengeTausendstel: 3000 }))).toEqual({ bestandTausendstel: 9000 });
    expect((await lagerBuchen(db, werkstatt, { artikelId: profil, lagerplatzId: b1, art: "zugang", mengeTausendstel: 1000 })).ok).toBe(false);
    expect((await lagerBuchen(db, bh, { artikelId: profil, lagerplatzId: b1, art: "entnahme", mengeTausendstel: 1000 })).ok).toBe(false);
    expect(await lagerBuchen(db, werkstatt, { artikelId: profil, lagerplatzId: b1, art: "entnahme", mengeTausendstel: 10000 })).toEqual({ ok: false, fehler: "Am Lagerplatz B-1 sind nur 9 Stg an Lager." });
    // Schrauben an zwei Plätzen, Bruchteile erlaubt
    ok(await lagerBuchen(db, avor, { artikelId: schraube, lagerplatzId: a1, art: "zugang", mengeTausendstel: 80000 }));
    ok(await lagerBuchen(db, avor, { artikelId: schraube, lagerplatzId: b1, art: "zugang", mengeTausendstel: 30000 }));
    expect(await bestandJeLagerplatz(db, schraube)).toEqual([
      { lagerplatzId: a1, code: "A-1", mengeTausendstel: 80000 },
      { lagerplatzId: b1, code: "B-1", mengeTausendstel: 30000 },
    ]);
    const liste = await bestandsliste(db);
    expect(liste.map((z) => [z.nummer, z.einheit.text, z.lagerplatz, z.bestandTausendstel, z.mindestTausendstel, z.unterMindest])).toEqual([
      ["PR-1", "Stg", "B-1", 9000, 10000, true],
      ["SC-1", "Stk", null, 110000, 100000, false],
    ]);
    expect((await bestandsliste(db, "", true)).map((z) => z.nummer)).toEqual(["PR-1"]);
    expect((await bestandsliste(db, "schraub")).map((z) => z.nummer)).toEqual(["SC-1"]);
    const bew = await lagerbewegungen(db, profil);
    expect(bew.map((b) => [b.art, b.mengeTausendstel, b.wer])).toEqual([
      ["entnahme", -3000, "Person ws"],
      ["zugang", 12000, "Person avor"],
    ]);
  });

  it("Inventur bucht die Differenz als Korrektur", async () => {
    ok(await lagerBuchen(db, avor, { artikelId: schraube, lagerplatzId: a1, art: "zugang", mengeTausendstel: 80000 }));
    expect(ok(await inventurBuchen(db, avor, { artikelId: schraube, lagerplatzId: a1, istTausendstel: 75000 }))).toEqual({ differenzTausendstel: -5000 });
    expect(ok(await inventurBuchen(db, avor, { artikelId: schraube, lagerplatzId: a1, istTausendstel: 75000 }))).toEqual({ differenzTausendstel: 0 });
    expect(ok(await inventurBuchen(db, avor, { artikelId: schraube, lagerplatzId: b1, istTausendstel: 0 }))).toEqual({ differenzTausendstel: 0 });
    expect((await inventurBuchen(db, werkstatt, { artikelId: schraube, lagerplatzId: a1, istTausendstel: 1 })).ok).toBe(false);
    const bew = await lagerbewegungen(db, schraube);
    expect(bew.map((b) => [b.art, b.mengeTausendstel, b.bemerkung])).toEqual([
      ["korrektur", -5000, "Inventur"],
      ["zugang", 80000, null],
    ]);
  });
});
