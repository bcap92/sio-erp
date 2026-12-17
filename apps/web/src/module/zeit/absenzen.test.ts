import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { absenzGutschrift, ferientageZehntel, tageText } from "./berechnung";
import {
  absenzBeantragen,
  absenzEntscheiden,
  absenzErfassen,
  absenzStornieren,
  absenzZurueckziehen,
  darfAbsenzFreigeben,
  ferienanspruchSetzen,
  ferienkonto,
  offeneAntraege,
} from "./absenzen";
import { feiertagSetzen, modellSetzen, zeitraumAuswerten } from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("Absenzen: Berechnung", () => {
  it("Ferientage Mo–Fr, Feiertage zählen nicht, halber Tag", () => {
    // 21.–27.12.2026: Mo–Fr = 5 Tage, 25.12. ganzer Feiertag, 24.12. halber
    const fp = (t: string) => (t === "2026-12-25" ? 100 : t === "2026-12-24" ? 50 : 0);
    expect(ferientageZehntel("2026-12-21", "2026-12-27", false, fp)).toBe(35);
    expect(ferientageZehntel("2026-12-22", "2026-12-22", true, fp)).toBe(5);
    expect(tageText(35)).toBe("3,5");
    expect(tageText(250)).toBe("25");
  });
  it("Gutschrift: Soll, halber Tag die Hälfte, Kompensation nichts", () => {
    expect(absenzGutschrift(480, "ferien", false)).toBe(480);
    expect(absenzGutschrift(480, "krankheit", true)).toBe(240);
    expect(absenzGutschrift(480, "kompensation", false)).toBe(0);
  });
});

describe("Absenzen: Antrag und Freigabe", () => {
  let db: Db;
  const ma = { id: "ma", rollen: ["werkstatt"] as const };
  const bh = { id: "bh", rollen: ["buchhaltung_personal"] as const };
  const gl = { id: "gl", rollen: ["geschaeftsleitung"] as const };
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const jetzt = new Date("2026-12-17T10:00:00+01:00");

  beforeEach(async () => {
    db = await testDatenbank();
    for (const [id, rolle] of [["ma", "werkstatt"], ["bh", "buchhaltung_personal"], ["gl", "geschaeftsleitung"], ["avor", "auftragsabwicklung"]] as const) {
      await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
      await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
    }
    ok(await modellSetzen(db, { ...bh, rollen: [...bh.rollen] }, "ma", { gueltigAb: "2026-12-01", wochenMinuten100: 2400, pensumBp: 10000 }));
  });

  it("Freigabe nur GL und Personal (ohne Team-Einschränkung)", () => {
    expect(darfAbsenzFreigeben(["geschaeftsleitung"])).toBe(true);
    expect(darfAbsenzFreigeben(["buchhaltung_personal"])).toBe(true);
    expect(darfAbsenzFreigeben(["auftragsabwicklung"])).toBe(false);
    expect(darfAbsenzFreigeben(["administrator"])).toBe(false);
    expect(darfAbsenzFreigeben(["werkstatt"])).toBe(false);
  });

  it("Antrag, Überschneidung, Bewilligung durch GL, Gutschrift im Saldo", async () => {
    const w = { ...ma, rollen: [...ma.rollen] };
    const { id } = ok(await absenzBeantragen(db, w, { art: "ferien", von: "2026-12-14", bis: "2026-12-15", halbtag: false }, jetzt));
    const doppelt = await absenzBeantragen(db, w, { art: "ferien", von: "2026-12-15", bis: "2026-12-16", halbtag: false }, jetzt);
    expect(doppelt.ok).toBe(false);
    expect((await absenzBeantragen(db, w, { art: "ferien", von: "2026-12-19", bis: "2026-12-20", halbtag: false })).ok).toBe(false); // nur Wochenende
    expect((await absenzBeantragen(db, w, { art: "ferien", von: "2026-12-14", bis: "2026-12-15", halbtag: true })).ok).toBe(false);

    // beantragt: noch keine Gutschrift
    let tage = await zeitraumAuswerten(db, "ma", "2026-12-14", "2026-12-14", jetzt);
    expect(tage[0]).toMatchObject({ soll: 480, ist: 0, gutschrift: 0, absenz: { art: "ferien", status: "beantragt" } });

    expect((await offeneAntraege(db, { ...avor, rollen: [...avor.rollen] })).length).toBe(0);
    expect((await offeneAntraege(db, { ...gl, rollen: [...gl.rollen] })).map((a) => a.name)).toEqual(["Person ma"]);
    expect((await absenzEntscheiden(db, { ...avor, rollen: [...avor.rollen] }, id, true, "")).ok).toBe(false);
    ok(await absenzEntscheiden(db, { ...gl, rollen: [...gl.rollen] }, id, true, "", jetzt));
    expect((await absenzEntscheiden(db, { ...bh, rollen: [...bh.rollen] }, id, false, "zu spät")).ok).toBe(false); // nicht mehr offen

    tage = await zeitraumAuswerten(db, "ma", "2026-12-14", "2026-12-15", jetzt);
    expect(tage.map((t) => t.saldo)).toEqual([0, 0]);
    expect(tage[0]).toMatchObject({ ist: 480, gutschrift: 480 });

    // Zurückziehen nur offen
    expect((await absenzZurueckziehen(db, w, id)).ok).toBe(false);
    // Storno durch Personal: Gutschrift fällt weg
    expect((await absenzStornieren(db, { ...bh, rollen: [...bh.rollen] }, id, "")).ok).toBe(false);
    ok(await absenzStornieren(db, { ...bh, rollen: [...bh.rollen] }, id, "falsch erfasst"));
    tage = await zeitraumAuswerten(db, "ma", "2026-12-14", "2026-12-14", jetzt);
    expect(tage[0]).toMatchObject({ ist: 0, absenz: null });
  });

  it("Ablehnung braucht Grund; eigener Antrag nicht selbst freigeben; Zurückziehen", async () => {
    const b = { ...bh, rollen: [...bh.rollen] };
    const { id } = ok(await absenzBeantragen(db, b, { art: "weiterbildung", von: "2027-01-11", bis: "2027-01-11", halbtag: false }, jetzt));
    expect((await absenzEntscheiden(db, b, id, true, "")).ok).toBe(false);
    expect((await absenzEntscheiden(db, { ...gl, rollen: [...gl.rollen] }, id, false, " ")).ok).toBe(false);
    ok(await absenzEntscheiden(db, { ...gl, rollen: [...gl.rollen] }, id, false, "Kurs ausgebucht"));
    const { id: id2 } = ok(await absenzBeantragen(db, b, { art: "weiterbildung", von: "2027-01-11", bis: "2027-01-11", halbtag: false }, jetzt));
    ok(await absenzZurueckziehen(db, b, id2));
    expect((await absenzZurueckziehen(db, { ...ma, rollen: [...ma.rollen] }, id2)).ok).toBe(false);
  });

  it("Personal erfasst Krankheit direkt; Kompensation belastet den Saldo", async () => {
    const b = { ...bh, rollen: [...bh.rollen] };
    expect((await absenzErfassen(db, { ...ma, rollen: [...ma.rollen] }, "ma", { art: "krankheit", von: "2026-12-07", bis: "2026-12-07", halbtag: false })).ok).toBe(false);
    ok(await absenzErfassen(db, b, "ma", { art: "krankheit", von: "2026-12-07", bis: "2026-12-07", halbtag: true }, jetzt));
    ok(await absenzErfassen(db, b, "ma", { art: "kompensation", von: "2026-12-08", bis: "2026-12-08", halbtag: false }, jetzt));
    const tage = await zeitraumAuswerten(db, "ma", "2026-12-07", "2026-12-08", jetzt);
    expect(tage.map((t) => [t.gutschrift, t.saldo])).toEqual([[240, -240], [0, -480]]);
  });

  it("Ferienkonto mit Feiertagen, offenen Anträgen und Übertrag ins Folgejahr", async () => {
    const b = { ...bh, rollen: [...bh.rollen] };
    const g = { ...gl, rollen: [...gl.rollen] };
    ok(await feiertagSetzen(db, b, { datum: "2026-12-25", bezeichnung: "Weihnachten", anteilProzent: 100 }));
    ok(await feiertagSetzen(db, b, { datum: "2026-12-24", bezeichnung: "Heiligabend", anteilProzent: 50 }));
    ok(await ferienanspruchSetzen(db, b, "ma", 2026, 250));
    ok(await ferienanspruchSetzen(db, b, "ma", 2027, 250));
    expect((await ferienanspruchSetzen(db, { ...ma, rollen: [...ma.rollen] }, "ma", 2026, 300)).ok).toBe(false);
    const w = { ...ma, rollen: [...ma.rollen] };
    // 21.12.2026–1.1.2027: 2026 = 3,5 Tage (21.–24. mit halbem Feiertag; 25. Feiertag) + 28.–31. = 4 -> 7,5; 2027: 1.1. = 1
    const { id } = ok(await absenzBeantragen(db, w, { art: "ferien", von: "2026-12-21", bis: "2027-01-01", halbtag: false }, jetzt));
    expect(await ferienkonto(db, "ma", 2026)).toEqual({ jahr: 2026, anspruch: 250, uebertrag: 0, bewilligt: 0, beantragt: 75, rest: 250 });
    ok(await absenzEntscheiden(db, g, id, true, "", jetzt));
    expect(await ferienkonto(db, "ma", 2026)).toMatchObject({ bewilligt: 75, beantragt: 0, rest: 175 });
    expect(await ferienkonto(db, "ma", 2027)).toEqual({ jahr: 2027, anspruch: 250, uebertrag: 175, bewilligt: 10, beantragt: 0, rest: 415 });
  });
});
