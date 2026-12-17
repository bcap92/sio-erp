import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { artikelAnlegen } from "./artikel";
import { zaehlliste, zaehlungBuchen } from "./inventur";
import { bestandJeLagerplatz, lagerBuchen } from "./lager";
import { artikelLagerplatzSetzen, lagerplatzSpeichern } from "./lagerplaetze";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("Inventur", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  let a1 = "";
  let b1 = "";
  let profil = "";
  let schraube = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    a1 = ok(await lagerplatzSpeichern(db, avor, { code: "A-1", bezeichnung: "" })).id;
    b1 = ok(await lagerplatzSpeichern(db, avor, { code: "B-1", bezeichnung: "" })).id;
    profil = ok(await artikelAnlegen(db, avor, { nummer: "PR-1", bezeichnung: "Profil", einheit: "m", lagerlaengeMm: 6000 })).id;
    schraube = ok(await artikelAnlegen(db, avor, { nummer: "SC-1", bezeichnung: "Schraube", einheit: "Stk" })).id;
    ok(await artikelLagerplatzSetzen(db, avor, profil, b1));
    ok(await lagerBuchen(db, avor, { artikelId: schraube, lagerplatzId: a1, art: "zugang", mengeTausendstel: 50000 }));
    ok(await lagerBuchen(db, avor, { artikelId: schraube, lagerplatzId: b1, art: "zugang", mengeTausendstel: 20000 }));
  });

  it("Zählliste: Standardplatz auch ohne Bestand, sonst Plätze mit Bestand", async () => {
    const alle = await zaehlliste(db, null);
    expect(alle.map((z) => `${z.platz} ${z.nummer} ${z.buchTausendstel}`)).toEqual(["A-1 SC-1 50000", "B-1 PR-1 0", "B-1 SC-1 20000"]);
    expect((await zaehlliste(db, a1)).map((z) => z.nummer)).toEqual(["SC-1"]);
  });

  it("Zählung bucht Differenzen, alles oder nichts, nur mit Materialrecht", async () => {
    expect((await zaehlungBuchen(db, ws, [{ artikelId: schraube, lagerplatzId: a1, istTausendstel: 48000 }], "")).ok).toBe(false);
    const falsch = await zaehlungBuchen(db, avor, [
      { artikelId: schraube, lagerplatzId: a1, istTausendstel: 48000 },
      { artikelId: profil, lagerplatzId: b1, istTausendstel: 2500 },
    ], "Inventur 2026");
    expect(falsch.ok).toBe(false);
    expect((await bestandJeLagerplatz(db, schraube))[0]!.mengeTausendstel).toBe(50000);
    expect(ok(await zaehlungBuchen(db, avor, [
      { artikelId: schraube, lagerplatzId: a1, istTausendstel: 48000 },
      { artikelId: schraube, lagerplatzId: b1, istTausendstel: 20000 },
      { artikelId: profil, lagerplatzId: b1, istTausendstel: 3000 },
    ], "Inventur 2026"))).toEqual({ gezaehlt: 3, differenzen: 2 });
    expect((await zaehlliste(db, null)).map((z) => z.buchTausendstel)).toEqual([48000, 3000, 20000]);
  });
});

describe("Zählliste PDF", () => {
  it("erzeugt ein PDF", async () => {
    const { zaehllistePdf } = await import("./zaehlliste-pdf");
    const pdf = await zaehllistePdf({
      titel: "Inventur-Zählliste A-1",
      datum: "2026-12-17",
      mitBestand: false,
      absender: null,
      kontakt: null,
      zeilen: [{ artikelId: "x", lagerplatzId: "y", platz: "A-1", nummer: "SC-1", bezeichnung: "Schraube", einheit: { stangen: false, text: "Stk" }, buchTausendstel: 50000 }],
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
