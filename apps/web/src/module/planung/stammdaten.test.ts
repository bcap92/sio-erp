import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { artikelAnlegen } from "../material/artikel";
import {
  arbeitsgangEntfernen,
  arbeitsgangSpeichern,
  arbeitsplaeneListe,
  arbeitsplaetzeListe,
  arbeitsplanLesen,
  arbeitsplanSpeichern,
  arbeitsplatzAktivSetzen,
  arbeitsplatzSpeichern,
  minutenZuSekunden,
  sekundenAlsMinuten,
  vorgabezeitSekunden,
} from "./stammdaten";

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

describe("Arbeitsplätze", () => {
  it("legt an, ändert, prüft Kürzel und Kapazität", async () => {
    const { id } = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "zus", bezeichnung: "Zuschnitt", maschine: true, kapazitaetMinutenWoche: 2400 }));
    expect(await arbeitsplaetzeListe(db)).toEqual([{ id, kuerzel: "ZUS", bezeichnung: "Zuschnitt", maschine: true, kapazitaetMinutenWoche: 2400, aktiv: true }]);
    expect(await arbeitsplatzSpeichern(db, avor, { kuerzel: "ZUS", bezeichnung: "Doppelt", maschine: false, kapazitaetMinutenWoche: 60 })).toEqual({ ok: false, fehler: "Kürzel ZUS gibt es schon." });
    expect((await arbeitsplatzSpeichern(db, avor, { kuerzel: "MON", bezeichnung: "Montage", maschine: false, kapazitaetMinutenWoche: null })).ok).toBe(false);
    expect((await arbeitsplatzSpeichern(db, avor, { kuerzel: "MON", bezeichnung: "Montage", maschine: false, kapazitaetMinutenWoche: 20000 })).ok).toBe(false);
    ok(await arbeitsplatzSpeichern(db, avor, { id, kuerzel: "ZUS", bezeichnung: "Zuschnitt Emmegi", maschine: true, kapazitaetMinutenWoche: 2100 }));
    expect((await arbeitsplaetzeListe(db))[0]).toMatchObject({ bezeichnung: "Zuschnitt Emmegi", kapazitaetMinutenWoche: 2100 });
    ok(await arbeitsplatzAktivSetzen(db, avor, id, false));
    expect(await arbeitsplaetzeListe(db, true)).toEqual([]);
    const p = await db.select().from(protokoll);
    expect(p.map((x) => x.aktion)).toEqual(["arbeitsplatz_angelegt", "arbeitsplatz_geaendert", "arbeitsplatz_deaktiviert"]);
  });

  it("Werkstatt darf nicht pflegen", async () => {
    expect((await arbeitsplatzSpeichern(db, werkstatt, { kuerzel: "X", bezeichnung: "X", maschine: false, kapazitaetMinutenWoche: 60 })).ok).toBe(false);
  });
});

describe("Arbeitspläne", () => {
  it("Plan je Produkt mit Arbeitsgängen", async () => {
    const zus = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "ZUS", bezeichnung: "Zuschnitt", maschine: true, kapazitaetMinutenWoche: 2400 })).id;
    const mon = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "MON", bezeichnung: "Montage Werkstatt", maschine: false, kapazitaetMinutenWoche: 4800 })).id;
    ok(await artikelAnlegen(db, avor, { nummer: "P-COVER", bezeichnung: "Produkt Test", einheit: "Stk" }));
    expect(await arbeitsplanSpeichern(db, avor, { bezeichnung: "Test", artikelnummer: "GIBTSNICHT" })).toEqual({ ok: false, fehler: "Artikel GIBTSNICHT gibt es nicht." });
    const plan = ok(await arbeitsplanSpeichern(db, avor, { bezeichnung: "Testanlage", artikelnummer: "P-COVER" })).id;
    expect(await arbeitsplanSpeichern(db, avor, { bezeichnung: "Zweiter", artikelnummer: "P-COVER" })).toEqual({ ok: false, fehler: "Der Artikel hat schon den Arbeitsplan «Testanlage»." });

    ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 20, bezeichnung: "Zusammenbau", arbeitsplatzId: mon, ruestzeitSekunden: 600, stueckzeitSekunden: 1800 }));
    const g10 = ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 10, bezeichnung: "Profile sägen", arbeitsplatzId: zus, ruestzeitSekunden: 900, stueckzeitSekunden: 120 })).id;
    expect((await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 10, bezeichnung: "Doppelt", arbeitsplatzId: zus, ruestzeitSekunden: 0, stueckzeitSekunden: 0 })).ok).toBe(false);
    expect((await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 30, bezeichnung: "Ohne Zeit", arbeitsplatzId: zus, ruestzeitSekunden: null, stueckzeitSekunden: 0 })).ok).toBe(false);

    const gelesen = await arbeitsplanLesen(db, plan);
    expect(gelesen?.artikel?.nummer).toBe("P-COVER");
    expect(gelesen?.gaenge.map((g) => [g.position, g.arbeitsplatz, g.bezeichnung])).toEqual([
      [10, "ZUS", "Profile sägen"],
      [20, "MON", "Zusammenbau"],
    ]);
    expect((await arbeitsplaeneListe(db))[0]).toMatchObject({ bezeichnung: "Testanlage", arbeitsgaenge: 2 });

    ok(await arbeitsplatzAktivSetzen(db, avor, zus, false));
    expect(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 30, bezeichnung: "X", arbeitsplatzId: zus, ruestzeitSekunden: 0, stueckzeitSekunden: 0 })).toEqual({ ok: false, fehler: "Der Arbeitsplatz ist deaktiviert." });

    ok(await arbeitsgangEntfernen(db, avor, plan, g10));
    expect((await arbeitsplanLesen(db, plan))?.gaenge).toHaveLength(1);
  });
});

describe("Vorgabezeit", () => {
  it("Rüstzeit plus Stückzeit mal Menge, aufgerundet", () => {
    expect(vorgabezeitSekunden({ ruestzeitSekunden: 900, stueckzeitSekunden: 120 }, 3000)).toBe(1260);
    expect(vorgabezeitSekunden({ ruestzeitSekunden: 0, stueckzeitSekunden: 7 }, 1500)).toBe(11);
    expect(() => vorgabezeitSekunden({ ruestzeitSekunden: 0, stueckzeitSekunden: 1 }, -1)).toThrow();
  });
  it("Minuten-Eingabe", () => {
    expect(minutenZuSekunden("2,5")).toBe(150);
    expect(minutenZuSekunden("")).toBeNull();
    expect(minutenZuSekunden("1.25")).toBeNaN();
    expect(sekundenAlsMinuten(150)).toBe("2.5");
    expect(sekundenAlsMinuten(900)).toBe("15");
  });
});
