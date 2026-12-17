import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { abschlussVon, monatBestaetigen, monatFreigeben, monatOeffnen, monatsuebersicht } from "./abschluss";
import { absenzErfassen } from "./absenzen";
import { feiertagSetzen, modellSetzen, stempeln, stempelNachtragen } from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}
const um = (tag: string, hhmm: string) => new Date(`${tag}T${hhmm}:00+01:00`);

describe("Monatsabschluss", () => {
  let db: Db;
  const ma = { id: "ma", rollen: ["werkstatt" as const] };
  const bh = { id: "bh", rollen: ["buchhaltung_personal" as const] };
  const gl = { id: "gl", rollen: ["geschaeftsleitung" as const] };
  const jetzt = new Date("2027-01-05T10:00:00+01:00");

  beforeEach(async () => {
    db = await testDatenbank();
    for (const [id, rolle] of [["ma", "werkstatt"], ["bh", "buchhaltung_personal"], ["gl", "geschaeftsleitung"]] as const) {
      await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
      await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
    }
    ok(await modellSetzen(db, bh, "ma", { gueltigAb: "2026-12-28", wochenMinuten100: 2400, pensumBp: 10000 }));
    // 28.12. gearbeitet 8:30 (mit 30 Min. Abzug), 29.–31.12. Ferien bewilligt
    ok(await stempelNachtragen(db, bh, { benutzerId: "ma", zeitpunkt: um("2026-12-28", "07:30"), art: "kommen", grund: "Test" }, jetzt));
    ok(await stempelNachtragen(db, bh, { benutzerId: "ma", zeitpunkt: um("2026-12-28", "16:30"), art: "gehen", grund: "Test" }, jetzt));
    ok(await absenzErfassen(db, bh, "ma", { art: "ferien", von: "2026-12-29", bis: "2026-12-31", halbtag: false }, jetzt));
  });

  it("bestätigen, sperren, freigeben, öffnen", async () => {
    expect((await monatBestaetigen(db, ma, "2027-01", jetzt)).ok).toBe(false); // laufender Monat
    ok(await monatBestaetigen(db, ma, "2026-12", jetzt));
    const a = await abschlussVon(db, "ma", "2026-12");
    expect(a).toMatchObject({ status: "bestaetigt", sollMinuten: 4 * 480, istMinuten: 510 + 3 * 480, saldoMonat: 30, absenzTage: { ferien: 30 } });
    expect((await monatBestaetigen(db, ma, "2026-12", jetzt)).ok).toBe(false);

    // gesperrt: Nachtrag, Absenz, Feiertag, Modell
    const n = await stempelNachtragen(db, bh, { benutzerId: "ma", zeitpunkt: um("2026-12-28", "12:00"), art: "pause_beginn", grund: "Test" }, jetzt);
    expect(n.ok ? "" : n.fehler).toContain("abgeschlossen");
    expect((await absenzErfassen(db, bh, "ma", { art: "krankheit", von: "2026-12-31", bis: "2027-01-04", halbtag: false }, jetzt)).ok).toBe(false);
    expect((await feiertagSetzen(db, bh, { datum: "2026-12-31", bezeichnung: "Silvester", anteilProzent: 50 })).ok).toBe(false);
    expect((await modellSetzen(db, bh, "ma", { gueltigAb: "2026-12-01", wochenMinuten100: 2400, pensumBp: 8000 })).ok).toBe(false);
    ok(await modellSetzen(db, bh, "ma", { gueltigAb: "2027-01-01", wochenMinuten100: 2400, pensumBp: 8000 }));
    // Januar bleibt offen
    ok(await stempeln(db, ma, "kommen", "browser", jetzt));

    expect((await monatFreigeben(db, ma, "ma", "2026-12", jetzt)).ok).toBe(false);
    expect((await monatFreigeben(db, gl, "bh", "2026-12", jetzt)).ok).toBe(false); // nicht bestätigt
    ok(await monatFreigeben(db, gl, "ma", "2026-12", jetzt));
    expect((await abschlussVon(db, "ma", "2026-12"))?.status).toBe("freigegeben");
    const ue = await monatsuebersicht(db, "2026-12", jetzt);
    expect(ue.find((p) => p.id === "ma")).toMatchObject({ status: "freigegeben", freigegebenVon: "Person gl", saldoMonat: 30 });
    expect(ue.find((p) => p.id === "bh")).toMatchObject({ status: "offen", sollMinuten: 0 });

    expect((await monatOeffnen(db, gl, "ma", "2026-12", "Korrektur")).ok).toBe(false);
    expect((await monatOeffnen(db, bh, "ma", "2026-12", " ")).ok).toBe(false);
    ok(await monatOeffnen(db, bh, "ma", "2026-12", "Pause vergessen"));
    ok(await stempelNachtragen(db, bh, { benutzerId: "ma", zeitpunkt: um("2026-12-28", "12:00"), art: "pause_beginn", grund: "Test" }, jetzt));
  });

  it("Tage mit unpassenden Stempelungen verhindern die Bestätigung", async () => {
    ok(await stempelNachtragen(db, bh, { benutzerId: "ma", zeitpunkt: um("2026-12-30", "17:00"), art: "gehen", grund: "Test" }, jetzt));
    const e = await monatBestaetigen(db, ma, "2026-12", jetzt);
    expect(e.ok ? "" : e.fehler).toContain("1 Tag");
  });
});
