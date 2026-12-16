import { CI40_VORGABEWERTE } from "@sio/cover";
import { artikelPreis, protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { aktuellerPreis, artikelAnlegen, artikelListe, preisSetzen, preisVerlauf } from "./artikel";
import { vorgabeSetzen, vorgabenEinspielen, vorgabenListe, vorgabeWertLesen } from "./vorgaben";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const werkstatt = { id: "ws", rollen: ["werkstatt"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
});

async function profil() {
  const e = await artikelAnlegen(db, avor, { nummer: "P-100", bezeichnung: "Testprofil unten", einheit: "m", lagerlaengeMm: 6000, abwicklungMm: 312 });
  if (!e.ok) throw new Error(e.fehler);
  return e.wert.id;
}

describe("Artikelstamm", () => {
  it("Auftragsabwicklung legt Artikel an, mit Protokoll", async () => {
    const id = await profil();
    const [a] = await artikelListe(db);
    expect(a).toMatchObject({ id, nummer: "P-100", einheit: "m", beschaffung: "lagergefuehrt", lagerlaengeMm: 6000, abwicklungMm: 312 });
    expect((await db.select().from(protokoll)).some((p) => p.aktion === "artikel_angelegt" && p.objektId === id)).toBe(true);
  });

  it("Werkstatt darf lesen, aber nicht anlegen oder Preise ändern", async () => {
    const id = await profil();
    expect((await artikelAnlegen(db, werkstatt, { nummer: "X", bezeichnung: "X", einheit: "stk" })).ok).toBe(false);
    expect((await preisSetzen(db, werkstatt, id, "kalkulation", 100, "2027-01-01")).ok).toBe(false);
    expect(await artikelListe(db)).toHaveLength(1);
  });

  it("Artikelnummer ist eindeutig, Eingaben werden geprüft", async () => {
    await profil();
    expect(await artikelAnlegen(db, avor, { nummer: " P-100 ", bezeichnung: "Doppelt", einheit: "m" })).toEqual({ ok: false, fehler: "Artikelnummer P-100 gibt es schon." });
    expect((await artikelAnlegen(db, avor, { nummer: "A", bezeichnung: "A", einheit: "liter" })).ok).toBe(false);
    expect((await artikelAnlegen(db, avor, { nummer: "B", bezeichnung: "B", einheit: "m", lagerlaengeMm: 6000.5 })).ok).toBe(false);
    expect((await artikelAnlegen(db, avor, { nummer: "C", bezeichnung: "", einheit: "m" })).ok).toBe(false);
  });

  it("Preise mit Gültigkeit: der jüngste gültige gilt, alte bleiben nachvollziehbar", async () => {
    const id = await profil();
    expect((await preisSetzen(db, avor, id, "kalkulation", 1850, "2027-01-01")).ok).toBe(true);
    expect((await preisSetzen(db, avor, id, "kalkulation", 1990, "2027-07-01")).ok).toBe(true);
    expect((await preisSetzen(db, avor, id, "einstand", 1420, "2027-01-01")).ok).toBe(true);
    expect(await aktuellerPreis(db, id, "kalkulation", "2026-12-31")).toBeNull();
    expect(await aktuellerPreis(db, id, "kalkulation", "2027-03-15")).toBe(1850);
    expect(await aktuellerPreis(db, id, "kalkulation", "2027-07-01")).toBe(1990);
    expect((await artikelListe(db, "", "2027-03-15"))[0]!.preise).toEqual({ einstand: 1420, kalkulation: 1850 });
    expect(await preisVerlauf(db, id)).toHaveLength(3);
  });

  it("gleiches Datum überschreibt den Preis und protokolliert vorher/nachher", async () => {
    const id = await profil();
    await preisSetzen(db, avor, id, "kalkulation", 1850, "2027-01-01");
    await preisSetzen(db, avor, id, "kalkulation", 1875, "2027-01-01");
    expect(await db.select().from(artikelPreis)).toHaveLength(1);
    const p = (await db.select().from(protokoll)).filter((x) => x.aktion === "preis_gesetzt");
    expect(p.at(-1)!.details).toMatchObject({ vorher: 1850, nachher: 1875 });
  });

  it("Preise nur als ganze Rappen und mit gültigem Datum", async () => {
    const id = await profil();
    expect((await preisSetzen(db, avor, id, "kalkulation", 18.5, "2027-01-01")).ok).toBe(false);
    expect((await preisSetzen(db, avor, id, "kalkulation", -1, "2027-01-01")).ok).toBe(false);
    expect((await preisSetzen(db, avor, id, "kalkulation", 100, "1.1.2027")).ok).toBe(false);
    expect((await preisSetzen(db, avor, id, "rabatt", 100, "2027-01-01")).ok).toBe(false);
  });

  it("Suche in Nummer und Bezeichnung", async () => {
    await profil();
    await artikelAnlegen(db, avor, { nummer: "S-1", bezeichnung: "Senkkopfschraube", einheit: "stk" });
    expect((await artikelListe(db, "schraube")).map((a) => a.nummer)).toEqual(["S-1"]);
    expect((await artikelListe(db, "p-1")).map((a) => a.nummer)).toEqual(["P-100"]);
  });
});

describe("Vorgabewerte", () => {
  it("Ci40-Startwerte einspielen: nur Administrator, nur fehlende, exakt", async () => {
    expect((await vorgabenEinspielen(db, avor, CI40_VORGABEWERTE, "2027-01-01")).ok).toBe(false);
    expect(await vorgabenEinspielen(db, admin, CI40_VORGABEWERTE, "2027-01-01")).toEqual({ ok: true, wert: CI40_VORGABEWERTE.length });
    expect(await vorgabenEinspielen(db, admin, CI40_VORGABEWERTE, "2027-01-01")).toEqual({ ok: true, wert: 0 });
    expect(await vorgabeWertLesen(db, "cover.ci40_07", "2027-01-01")).toBe("25.9");
    expect((await vorgabenListe(db, "cover_technik", "2027-01-01")).length).toBe(CI40_VORGABEWERTE.length);
  });

  it("neuer Wert ab Datum, alter bleibt für frühere Stichtage", async () => {
    await vorgabenEinspielen(db, admin, CI40_VORGABEWERTE, "2027-01-01");
    expect((await vorgabeSetzen(db, admin, "cover.ci40_01", "1600", "2027-06-01")).ok).toBe(true);
    expect(await vorgabeWertLesen(db, "cover.ci40_01", "2027-05-31")).toBe("1500");
    expect(await vorgabeWertLesen(db, "cover.ci40_01", "2027-06-01")).toBe("1600");
    expect((await vorgabeSetzen(db, admin, "cover.ci40_01", "abc", "2027-06-01")).ok).toBe(false);
    expect((await vorgabeSetzen(db, avor, "cover.ci40_01", "1700", "2027-06-01")).ok).toBe(false);
  });

  it("fehlende Vorgabe ist ein Fehler, kein stiller Standardwert", async () => {
    await expect(vorgabeWertLesen(db, "gibt.es.nicht")).rejects.toThrow("fehlt");
  });
});
