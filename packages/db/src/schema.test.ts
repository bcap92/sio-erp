import { ROLLEN } from "@sio/rechte";
import { describe, expect, it } from "vitest";
import { rolleEnum } from "./schema";
import { testDatenbank } from "./test-datenbank";

describe("Datenbankschema", () => {
  it("Rollen in der Datenbank entsprechen packages/rechte", () => {
    expect([...rolleEnum.enumValues]).toEqual([...ROLLEN]);
  });

  it("alle Migrationen laufen auf einer leeren Datenbank durch", async () => {
    const db = await testDatenbank();
    expect(db).toBeDefined();
  });
});
