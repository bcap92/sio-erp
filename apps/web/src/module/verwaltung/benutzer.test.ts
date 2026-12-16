import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { alleBenutzer, erstenAdministratorEinrichten, rollenSetzen, rollenVon } from "./benutzer";

let db: Db;

async function person(id: string, email: string) {
  await db.insert(user).values({ id, name: `Person ${id}`, email });
}

beforeEach(async () => {
  db = await testDatenbank();
  await person("admin", "admin@beispiel.ch");
  await person("ma", "ma@beispiel.ch");
});

describe("Benutzerverwaltung", () => {
  it("erster Administrator nur für die konfigurierte E-Mail und nur einmal", async () => {
    expect(await erstenAdministratorEinrichten(db, "ma", "ma@beispiel.ch", "admin@beispiel.ch")).toBe(false);
    expect(await erstenAdministratorEinrichten(db, "admin", "Admin@Beispiel.ch", "admin@beispiel.ch")).toBe(true);
    expect(await erstenAdministratorEinrichten(db, "admin", "admin@beispiel.ch", "admin@beispiel.ch")).toBe(false);
    expect(await rollenVon(db, "admin")).toEqual(["administrator"]);
  });

  it("Administrator teilt mehrere Rollen zu, mit Protokoll", async () => {
    await erstenAdministratorEinrichten(db, "admin", "admin@beispiel.ch", "admin@beispiel.ch");
    const e = await rollenSetzen(db, "admin", "ma", ["montage", "werkstatt"]);
    expect(e).toEqual({ ok: true, rollen: ["werkstatt", "montage"] });
    expect(await rollenVon(db, "ma")).toEqual(["werkstatt", "montage"]);
    const eintraege = await db.select().from(protokoll);
    expect(eintraege.some((p) => p.aktion === "rollen_gesetzt" && p.objektId === "ma")).toBe(true);
  });

  it("ohne Administratorrolle keine Zuteilung", async () => {
    const e = await rollenSetzen(db, "ma", "ma", ["administrator"]);
    expect(e).toEqual({ ok: false, grund: "keine_berechtigung" });
    expect(await rollenVon(db, "ma")).toEqual([]);
  });

  it("letzter Administrator bleibt geschützt", async () => {
    await erstenAdministratorEinrichten(db, "admin", "admin@beispiel.ch", "admin@beispiel.ch");
    const e = await rollenSetzen(db, "admin", "admin", ["geschaeftsleitung"]);
    expect(e).toEqual({ ok: false, grund: "letzter_administrator" });
    expect(await rollenVon(db, "admin")).toEqual(["administrator"]);
  });

  it("Liste zeigt alle Personen mit ihren Rollen", async () => {
    await erstenAdministratorEinrichten(db, "admin", "admin@beispiel.ch", "admin@beispiel.ch");
    const liste = await alleBenutzer(db);
    expect(liste.map((b) => [b.id, b.rollen])).toEqual([
      ["admin", ["administrator"]],
      ["ma", []],
    ]);
  });
});
