import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { monatWerte } from "./abschluss";
import { auszahlbar, auszahlungBeantragen, auszahlungEntscheiden, offeneAuszahlungen, saldobuchungErfassen, saldobuchungStornieren, saldobuchungZurueckziehen } from "./ueberstunden";
import { modellSetzen, saldoBis } from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("Überstunden und Saldobuchungen", () => {
  let db: Db;
  const ma = { id: "ma", rollen: ["werkstatt" as const] };
  const bh = { id: "bh", rollen: ["buchhaltung_personal" as const] };
  const gl = { id: "gl", rollen: ["geschaeftsleitung" as const] };
  // Sonntag: kein Soll, Saldo = nur Buchungen
  const jetzt = new Date("2026-12-06T10:00:00+01:00");

  beforeEach(async () => {
    db = await testDatenbank();
    for (const [id, rolle] of [["ma", "werkstatt"], ["bh", "buchhaltung_personal"], ["gl", "geschaeftsleitung"]] as const) {
      await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
      await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
    }
    ok(await modellSetzen(db, bh, "ma", { gueltigAb: "2026-12-05", wochenMinuten100: 2400, pensumBp: 10000 }));
  });

  it("Startsaldo, Auszahlung mit Freigabe, Guthaben-Grenze, Monatswerte", async () => {
    expect((await saldobuchungErfassen(db, ma, { benutzerId: "ma", art: "korrektur", tag: "2026-12-05", minuten: 600, grund: "x" }, jetzt)).ok).toBe(false);
    expect((await saldobuchungErfassen(db, bh, { benutzerId: "ma", art: "korrektur", tag: "2026-12-01", minuten: 600, grund: "Start" }, jetzt)).ok).toBe(false); // vor Modell
    ok(await saldobuchungErfassen(db, bh, { benutzerId: "ma", art: "korrektur", tag: "2026-12-05", minuten: 1200, grund: "Startsaldo alte Zeiterfassung" }, jetzt));
    expect(await saldoBis(db, "ma", "2026-12-06", jetzt)).toBe(1200);

    expect((await auszahlungBeantragen(db, ma, 1260, "zu viel", jetzt)).ok).toBe(false);
    const { id } = ok(await auszahlungBeantragen(db, ma, 600, "Auszahlung Dezember", jetzt));
    expect(await auszahlbar(db, "ma", jetzt)).toBe(600);
    expect((await auszahlungBeantragen(db, ma, 700, "noch mehr", jetzt)).ok).toBe(false);
    expect(await saldoBis(db, "ma", "2026-12-06", jetzt)).toBe(1200); // beantragt wirkt noch nicht
    expect((await offeneAuszahlungen(db, gl)).map((k) => k.name)).toEqual(["Person ma"]);
    expect((await auszahlungEntscheiden(db, ma, id, true, "", jetzt)).ok).toBe(false);
    ok(await auszahlungEntscheiden(db, gl, id, true, "", jetzt));
    expect(await saldoBis(db, "ma", "2026-12-06", jetzt)).toBe(600);
    const w = await monatWerte(db, "ma", "2026-12", jetzt);
    expect(w.auszahlungMinuten).toBe(600);

    const { id: id2 } = ok(await auszahlungBeantragen(db, ma, 60, "Test", jetzt));
    ok(await saldobuchungZurueckziehen(db, ma, id2));
    expect((await saldobuchungStornieren(db, bh, id, "")).ok).toBe(false);
    ok(await saldobuchungStornieren(db, bh, id, "falscher Monat"));
    expect(await saldoBis(db, "ma", "2026-12-06", jetzt)).toBe(1200);
  });

  it("Ablehnung braucht Grund; Personal zahlt direkt aus", async () => {
    ok(await saldobuchungErfassen(db, bh, { benutzerId: "ma", art: "korrektur", tag: "2026-12-05", minuten: 300, grund: "Start" }, jetzt));
    const { id } = ok(await auszahlungBeantragen(db, ma, 120, "bitte", jetzt));
    expect((await auszahlungEntscheiden(db, gl, id, false, "", jetzt)).ok).toBe(false);
    ok(await auszahlungEntscheiden(db, gl, id, false, "Kompensieren statt auszahlen", jetzt));
    ok(await saldobuchungErfassen(db, bh, { benutzerId: "ma", art: "auszahlung", tag: "2026-12-06", minuten: 300, grund: "Austritt" }, jetzt));
    expect(await saldoBis(db, "ma", "2026-12-06", jetzt)).toBe(0);
  });
});
