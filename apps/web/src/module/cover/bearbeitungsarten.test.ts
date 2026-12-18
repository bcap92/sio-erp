import { CI40_BEARBEITUNGSARTEN, CI40_VERSCHLUSS_VORLAGEN } from "@sio/cover";
import { coverAuswahl, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { auswahlListe, verschlussBearbeitungenSpeichern } from "./auswahl";
import { bearbeitungsartSpeichern, bearbeitungsarten, ci40BearbeitungsartenUebernehmen } from "./bearbeitungsarten";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("COVER-Bearbeitungsarten", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
  });

  it("übernimmt Ci40 einmal, nur mit Materialrecht", async () => {
    expect((await ci40BearbeitungsartenUebernehmen(db, ws)).ok).toBe(false);
    expect(ok(await ci40BearbeitungsartenUebernehmen(db, avor))).toEqual({ angelegt: CI40_BEARBEITUNGSARTEN.length, unveraendert: 0 });
    expect(ok(await ci40BearbeitungsartenUebernehmen(db, avor))).toEqual({ angelegt: 0, unveraendert: CI40_BEARBEITUNGSARTEN.length });
    const l = await bearbeitungsarten(db);
    const ws14 = l.find((b) => b.nummer === "14")!;
    expect(ws14).toMatchObject({ name: "Wasserschlitz seitlich", ziel: "laufprofil", lage: 1, aktiv: true });
    expect(ws14.eigenschaften.find((e) => e.code === "distanceBetween")?.wert).toBe("800");
    expect(ws14.nc.map((n) => n.maschine).sort()).toEqual(["EMMEGI", "MECAL"]);
  });

  it("Werte ändern und deaktivieren; unbekannte Eigenschaft abgelehnt", async () => {
    ok(await ci40BearbeitungsartenUebernehmen(db, avor));
    const b = (await bearbeitungsarten(db)).find((x) => x.nummer === "14")!;
    expect((await bearbeitungsartSpeichern(db, ws, b.id, { distanceBetween: "750" }, true)).ok).toBe(false);
    expect(await bearbeitungsartSpeichern(db, avor, b.id, { gibtsnicht: "1" }, true)).toEqual({ ok: false, fehler: "Eigenschaft «gibtsnicht» gibt es nicht." });
    ok(await bearbeitungsartSpeichern(db, avor, b.id, { distanceBetween: " 750 " }, false));
    const neu = (await bearbeitungsarten(db)).find((x) => x.nummer === "14")!;
    expect(neu.aktiv).toBe(false);
    expect(neu.eigenschaften.find((e) => e.code === "distanceBetween")?.wert).toBe("750");
  });
});

describe("Bearbeitungen je Verschluss", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
  });

  it("Ci40-Vorlage speichern, nur mit Materialrecht, nur Verschluss, nur Bearbeitungsarten am Glas", async () => {
    const [v] = await db.insert(coverAuswahl).values({ kategorie: "verschluss", bezeichnung: "Drehgriff" }).returning();
    const [o] = await db.insert(coverAuswahl).values({ kategorie: "oberflaeche", bezeichnung: "RAL 9016" }).returning();
    const arcos = CI40_VERSCHLUSS_VORLAGEN.find((x) => x.ci40Id === 2)!.bearbeitungen;
    expect(await verschlussBearbeitungenSpeichern(db, avor, v!.id, arcos)).toMatchObject({ ok: false, fehler: expect.stringMatching(/keine Bearbeitungsart am Glas/) });
    ok(await ci40BearbeitungsartenUebernehmen(db, avor));
    expect((await verschlussBearbeitungenSpeichern(db, ws, v!.id, arcos)).ok).toBe(false);
    expect((await verschlussBearbeitungenSpeichern(db, avor, o!.id, arcos)).ok).toBe(false);
    expect((await verschlussBearbeitungenSpeichern(db, avor, v!.id, [{ nummer: "3", x: "griff", z: "griff" }])).ok).toBe(false);
    expect(ok(await verschlussBearbeitungenSpeichern(db, avor, v!.id, arcos))).toEqual({ anzahl: arcos.length });
    const e = (await auswahlListe(db)).find((x) => x.id === v!.id)!;
    expect(e.bearbeitungen).toEqual(arcos);
    expect((await auswahlListe(db)).find((x) => x.id === o!.id)!.bearbeitungen).toEqual([]);
  });
});
