import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  badgeAnmelden,
  badgeEntfernen,
  badgeSetzen,
  terminalAktion,
  terminalAktivSetzen,
  terminalAnlegen,
  terminalPerson,
  terminalZumSchluessel,
  ticketErstellen,
  ticketPruefen,
} from "./terminal";
import { modellSetzen } from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("Terminal und Badge", () => {
  let db: Db;
  const ma = { id: "ma", rollen: ["werkstatt" as const] };
  const bh = { id: "bh", rollen: ["buchhaltung_personal" as const] };
  const admin = { id: "admin", rollen: ["administrator" as const] };
  const jetzt = new Date("2026-12-07T07:00:00+01:00");

  beforeEach(async () => {
    db = await testDatenbank();
    for (const [id, rolle] of [["ma", "werkstatt"], ["ma2", "werkstatt"], ["bh", "buchhaltung_personal"], ["admin", "administrator"]] as const) {
      await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
      await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
    }
    ok(await modellSetzen(db, bh, "ma", { gueltigAb: "2026-12-01", wochenMinuten100: 2400, pensumBp: 10000 }));
  });

  it("Gerät einrichten, Schlüssel prüfen, sperren", async () => {
    expect((await terminalAnlegen(db, bh, { bezeichnung: "Eingang", art: "terminal" })).ok).toBe(false);
    const { id, schluessel } = ok(await terminalAnlegen(db, admin, { bezeichnung: "Eingang", art: "terminal" }));
    expect((await terminalZumSchluessel(db, schluessel))?.id).toBe(id);
    expect(await terminalZumSchluessel(db, `${schluessel}x`)).toBeNull();
    ok(await terminalAktivSetzen(db, admin, id, false));
    expect(await terminalZumSchluessel(db, schluessel)).toBeNull();
  });

  it("Badge zuteilen nur durch Personal/Admin, eindeutig, Anmeldung nur mit Badge", async () => {
    expect((await badgeSetzen(db, ma, { benutzerId: "ma", badge: "04A1B2C3" })).ok).toBe(false);
    expect((await badgeSetzen(db, bh, { benutzerId: "ma", badge: "04" })).ok).toBe(false);
    ok(await badgeSetzen(db, bh, { benutzerId: "ma", badge: "04a1 b2c3" }));
    expect((await badgeSetzen(db, admin, { benutzerId: "ma2", badge: "04A1B2C3" })).ok).toBe(false);
    expect(ok(await badgeAnmelden(db, "04A1B2C3")).benutzerId).toBe("ma");
    expect((await badgeAnmelden(db, "FFFF0000")).ok).toBe(false);
    ok(await badgeEntfernen(db, bh, "ma"));
    expect((await badgeAnmelden(db, "04A1B2C3")).ok).toBe(false);
  });

  it("Ticket gilt nur für das Gerät und 2 Minuten", () => {
    const t = ticketErstellen("geheim", "ma", "t1", jetzt);
    expect(ticketPruefen("geheim", t, "t1", jetzt)).toBe("ma");
    expect(ticketPruefen("geheim", t, "t2", jetzt)).toBeNull();
    expect(ticketPruefen("anders", t, "t1", jetzt)).toBeNull();
    expect(ticketPruefen("geheim", t, "t1", new Date(jetzt.getTime() + 121000))).toBeNull();
    expect(ticketPruefen("geheim", `${t}x`, "t1", jetzt)).toBeNull();
  });

  it("Stempeln am Terminal mit den üblichen Regeln; Arbeitsgänge nur am Tablet", async () => {
    expect((await terminalAktion(db, "ma", "terminal", "gehen", null, jetzt)).ok).toBe(false);
    expect(ok(await terminalAktion(db, "ma", "terminal", "kommen", null, jetzt))).toBe("Willkommen");
    expect((await terminalAktion(db, "ma", "terminal", "gang_stopp", null, jetzt)).ok).toBe(false);
    const p = await terminalPerson(db, "ma", "terminal", new Date(jetzt.getTime() + 3600000));
    expect(p.zustand).toBe("anwesend");
    expect(p.istHeute).toBe(60);
    expect(p.gaenge).toEqual([]);
  });
});
