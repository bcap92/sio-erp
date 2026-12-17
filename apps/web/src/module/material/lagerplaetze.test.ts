import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { artikelAnlegen, artikelLesen } from "./artikel";
import { artikelLagerplatzSetzen, lagerplaetzeListe, lagerplatzAktivSetzen, lagerplatzSpeichern } from "./lagerplaetze";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const werkstatt = { id: "ws", rollen: ["werkstatt"] as const };

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
});

describe("Lagerplätze", () => {
  it("anlegen, ändern, Dubletten, deaktivieren, Artikel zuordnen", async () => {
    const a1 = ok(await lagerplatzSpeichern(db, avor, { code: "a-01-01", bezeichnung: "Regal A, Fach 1" })).id;
    expect(await lagerplatzSpeichern(db, avor, { code: "A-01-01", bezeichnung: "" })).toEqual({ ok: false, fehler: "Lagerplatz A-01-01 gibt es schon." });
    expect((await lagerplatzSpeichern(db, avor, { code: "A 01", bezeichnung: "" })).ok).toBe(false);
    const b1 = ok(await lagerplatzSpeichern(db, avor, { code: "B-01", bezeichnung: "" })).id;
    ok(await lagerplatzSpeichern(db, avor, { id: b1, code: "B-02", bezeichnung: "Profilregal" }));
    expect(await lagerplaetzeListe(db)).toEqual([
      { id: a1, code: "A-01-01", bezeichnung: "Regal A, Fach 1", aktiv: true },
      { id: b1, code: "B-02", bezeichnung: "Profilregal", aktiv: true },
    ]);
    const art = ok(await artikelAnlegen(db, avor, { nummer: "S-1", bezeichnung: "Schraube", einheit: "Stk" })).id;
    ok(await artikelLagerplatzSetzen(db, avor, art, a1));
    expect((await artikelLesen(db, art))?.lagerplatzId).toBe(a1);
    ok(await lagerplatzAktivSetzen(db, avor, b1, false));
    expect(await artikelLagerplatzSetzen(db, avor, art, b1)).toEqual({ ok: false, fehler: "Der Lagerplatz ist deaktiviert." });
    expect(await lagerplaetzeListe(db, true)).toHaveLength(1);
    ok(await artikelLagerplatzSetzen(db, avor, art, null));
    expect((await artikelLesen(db, art))?.lagerplatzId).toBeNull();
    expect((await lagerplatzSpeichern(db, werkstatt, { code: "X", bezeichnung: "" })).ok).toBe(false);
    expect((await db.select().from(protokoll)).filter((p) => p.objektTyp === "lagerplatz" || p.aktion === "artikel_lagerplatz_gesetzt").length).toBe(6);
  });
});
