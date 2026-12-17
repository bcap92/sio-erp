import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, artikelLesen } from "./artikel";
import {
  bestellKopfAendern,
  bestellMenge,
  bestellStatusSetzen,
  bestellungAnlegen,
  bestellungLesen,
  bestellungenListe,
  bestellvorschlag,
  lagerwerteSetzen,
  positionMengeSetzen,
  preisJeLagereinheit,
  wareneingangBuchen,
} from "./bestellung";
import { bestandJeLagerplatz, lagerBuchen } from "./lager";
import { lagerplatzSpeichern } from "./lagerplaetze";
import { lieferantZuordnen } from "./lieferanten";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("bestellMenge (Zielbestand, Mindestmenge, VE)", () => {
  const basis = { bestandTausendstel: 0, offenTausendstel: 0, mindestbestand: 10, zielbestand: 30, mindestmenge: null, verpackungseinheit: null };
  it("genug, solange verfügbar >= Mindestbestand", () => {
    expect(bestellMenge({ ...basis, bestandTausendstel: 10000 })).toEqual({ art: "genug" });
    expect(bestellMenge({ ...basis, bestandTausendstel: 6000, offenTausendstel: 4000 })).toEqual({ art: "genug" });
    expect(bestellMenge({ ...basis, mindestbestand: null })).toEqual({ art: "genug" });
  });
  it("füllt bis Zielbestand auf", () => {
    expect(bestellMenge({ ...basis, bestandTausendstel: 9000 })).toEqual({ art: "bestellen", menge: 21 });
    expect(bestellMenge({ ...basis, bestandTausendstel: 4000, offenTausendstel: 5000 })).toEqual({ art: "bestellen", menge: 21 });
    // Bruchteile (z. B. Meterware) werden auf ganze Einheiten aufgerundet
    expect(bestellMenge({ ...basis, bestandTausendstel: 9500 })).toEqual({ art: "bestellen", menge: 21 });
  });
  it("mindestens Mindestmenge, als Vielfaches der VE", () => {
    expect(bestellMenge({ ...basis, bestandTausendstel: 9000, mindestmenge: 25 })).toEqual({ art: "bestellen", menge: 25 });
    expect(bestellMenge({ ...basis, bestandTausendstel: 9000, verpackungseinheit: 10 })).toEqual({ art: "bestellen", menge: 30 });
    expect(bestellMenge({ ...basis, bestandTausendstel: 9000, mindestmenge: 25, verpackungseinheit: 10 })).toEqual({ art: "bestellen", menge: 30 });
  });
  it("ohne Zielbestand kein Mengenvorschlag", () => {
    expect(bestellMenge({ ...basis, zielbestand: null })).toEqual({ art: "ohne_ziel" });
  });
});

describe("preisJeLagereinheit", () => {
  it("Stange in m: Preis/m × Länge; andere Einheiten unverändert", () => {
    expect(preisJeLagereinheit({ einheit: "m", lagerlaengeMm: 6000 }, 1250)).toBe(7500);
    expect(preisJeLagereinheit({ einheit: "m", lagerlaengeMm: 6500 }, 333)).toBe(2165);
    expect(preisJeLagereinheit({ einheit: "Stk", lagerlaengeMm: null }, 13)).toBe(13);
    expect(preisJeLagereinheit({ einheit: "kg", lagerlaengeMm: 6000 }, 500)).toBeNull();
    expect(preisJeLagereinheit({ einheit: "m", lagerlaengeMm: 6000 }, null)).toBeNull();
  });
});

describe("Bestellvorschlag und Bestellung", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const werkstatt = { id: "ws", rollen: ["werkstatt"] as const };
  let platz = "";
  let profil = "";
  let schraube = "";
  let ohneZiel = "";
  let lieferA = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    platz = ok(await lagerplatzSpeichern(db, avor, { code: "A-1", bezeichnung: "" })).id;
    profil = ok(await artikelAnlegen(db, avor, { nummer: "PR-1", bezeichnung: "Profil Test", einheit: "m", lagerlaengeMm: 6000, mindestbestand: 10, zielbestand: 30 })).id;
    schraube = ok(await artikelAnlegen(db, avor, { nummer: "SC-1", bezeichnung: "Schraube", einheit: "Stk", mindestbestand: 100, zielbestand: 500 })).id;
    ohneZiel = ok(await artikelAnlegen(db, avor, { nummer: "ZZ-1", bezeichnung: "Dichtung", einheit: "Stk", mindestbestand: 5 })).id;
    const genug = ok(await artikelAnlegen(db, avor, { nummer: "OK-1", bezeichnung: "Genug da", einheit: "Stk", mindestbestand: 1, zielbestand: 2 })).id;
    const k = await kontaktAnlegen(db, avor, { art: "firma", name: "Profil Muster AG", rollen: ["lieferant"] });
    if (!k.ok) throw new Error(k.fehler);
    lieferA = k.wert.id;
    ok(await lieferantZuordnen(db, avor, { artikelId: profil, lieferantId: lieferA, bestellnummer: "P-157", preisRappen: 1250, mindestmenge: 12, verpackungseinheit: 6, bevorzugt: true }));
    ok(await lieferantZuordnen(db, avor, { artikelId: schraube, lieferantId: lieferA, preisRappen: 13, verpackungseinheit: 100 }));
    ok(await lagerBuchen(db, avor, { artikelId: profil, lagerplatzId: platz, art: "zugang", mengeTausendstel: 4000 }));
    ok(await lagerBuchen(db, avor, { artikelId: genug, lagerplatzId: platz, art: "zugang", mengeTausendstel: 1000 }));
  });

  it("Lagerwerte: Zielbestand nicht unter Mindestbestand; nur mit Materialrecht", async () => {
    expect(await lagerwerteSetzen(db, avor, profil, { mindestbestand: 10, zielbestand: 5 })).toEqual({ ok: false, fehler: "Der Zielbestand darf nicht kleiner als der Mindestbestand sein." });
    expect((await lagerwerteSetzen(db, werkstatt, profil, { mindestbestand: 10, zielbestand: 20 })).ok).toBe(false);
    ok(await lagerwerteSetzen(db, avor, profil, { mindestbestand: 8, zielbestand: 24 }));
    expect(await artikelLesen(db, profil)).toMatchObject({ mindestbestand: 8, zielbestand: 24 });
    expect((await artikelAnlegen(db, avor, { nummer: "X", bezeichnung: "X", einheit: "Stk", mindestbestand: 5, zielbestand: 2 })).ok).toBe(false);
  });

  it("Vorschlag, Entwurf zählt als offen, bestellen, Wareneingang bis erledigt", async () => {
    const v = await bestellvorschlag(db);
    expect(v.map((z) => [z.nummer, z.einheit.text, z.bestandTausendstel, z.menge, z.lieferant?.name ?? null])).toEqual([
      ["PR-1", "Stg", 4000, 30, "Profil Muster AG"], // fehlt 26, Mindestmenge 12, VE 6 -> 30
      ["SC-1", "Stk", 0, 500, "Profil Muster AG"],
      ["ZZ-1", "Stk", 0, null, null], // ohne Zielbestand
    ]);

    // Werkstatt darf nicht bestellen; Stangen nur ganz
    expect((await bestellungAnlegen(db, werkstatt, lieferA, [{ artikelId: profil, mengeTausendstel: 30000 }])).ok).toBe(false);
    expect(await bestellungAnlegen(db, avor, lieferA, [{ artikelId: profil, mengeTausendstel: 1500 }])).toEqual({ ok: false, fehler: "PR-1: Stangenware nur in ganzen Stangen bestellen." });
    expect((await bestellungAnlegen(db, avor, ohneZiel, [{ artikelId: profil, mengeTausendstel: 1000 }])).ok).toBe(false);

    const b = ok(await bestellungAnlegen(db, avor, lieferA, [
      { artikelId: profil, mengeTausendstel: 30000 },
      { artikelId: schraube, mengeTausendstel: 500000 },
    ]));
    expect(b.nummer).toBeGreaterThanOrEqual(200000);
    const gelesen = await bestellungLesen(db, b.id);
    expect(gelesen?.positionen.map((p) => [p.pos, p.nummer, p.bestellnummer, p.mengeTausendstel, p.preisRappen])).toEqual([
      [10, "PR-1", "P-157", 30000, 7500],
      [20, "SC-1", null, 500000, 13],
    ]);
    // Der Entwurf deckt den Bedarf: kein Vorschlag mehr für PR-1 und SC-1
    expect((await bestellvorschlag(db)).map((z) => z.nummer)).toEqual(["ZZ-1"]);

    // Entwurf ändern, Menge 0 entfernt die Position
    const pSchraube = gelesen!.positionen[1]!.id;
    ok(await positionMengeSetzen(db, avor, pSchraube, 200000));
    ok(await bestellKopfAendern(db, avor, b.id, { liefertermin: "2027-01-15", bemerkung: "Bitte avisieren" }));
    expect(await wareneingangBuchen(db, avor, { positionId: pSchraube, lagerplatzId: platz, mengeTausendstel: 1000 })).toEqual({ ok: false, fehler: "Wareneingang nur für bestellte, offene Bestellungen." });

    ok(await bestellStatusSetzen(db, avor, b.id, "bestellt"));
    expect(await positionMengeSetzen(db, avor, pSchraube, 100000)).toEqual({ ok: false, fehler: "Nur Entwürfe können geändert werden." });
    expect(await bestellStatusSetzen(db, avor, b.id, "bestellt")).toEqual({ ok: false, fehler: "Die Bestellung ist kein Entwurf mehr." });

    // Teillieferung Profil, dann Rest; Schrauben komplett -> erledigt
    const pProfil = gelesen!.positionen[0]!.id;
    expect(ok(await wareneingangBuchen(db, avor, { positionId: pProfil, lagerplatzId: platz, mengeTausendstel: 18000, bemerkung: "LS 4711" }))).toEqual({ erledigt: false });
    expect(await bestellStatusSetzen(db, avor, b.id, "storniert")).toEqual({ ok: false, fehler: "Es ist schon Ware eingegangen; Stornieren nicht möglich." });
    ok(await wareneingangBuchen(db, avor, { positionId: pProfil, lagerplatzId: platz, mengeTausendstel: 12000 }));
    expect(ok(await wareneingangBuchen(db, avor, { positionId: pSchraube, lagerplatzId: platz, mengeTausendstel: 200000 }))).toEqual({ erledigt: true });
    expect((await bestandJeLagerplatz(db, profil))[0]?.mengeTausendstel).toBe(34000);
    const liste = await bestellungenListe(db);
    expect(liste.map((x) => [x.nummer, x.status, x.lieferant, x.positionen])).toEqual([[b.nummer, "erledigt", "Profil Muster AG", 2]]);
  });

  it("Stornieren eines Entwurfs gibt den Bedarf wieder frei", async () => {
    const b = ok(await bestellungAnlegen(db, avor, lieferA, [{ artikelId: profil, mengeTausendstel: 30000 }]));
    expect((await bestellvorschlag(db)).map((z) => z.nummer)).toEqual(["SC-1", "ZZ-1"]);
    ok(await bestellStatusSetzen(db, avor, b.id, "storniert"));
    expect((await bestellvorschlag(db)).map((z) => z.nummer)).toEqual(["PR-1", "SC-1", "ZZ-1"]);
  });
});
