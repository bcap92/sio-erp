import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { mindestpause, sollMinuten, stundenMinuten, tagAuswerten, tagVon, wochentag, zeitpunktLokal } from "./berechnung";
import {
  darfZeitAndereSehen,
  feiertagSetzen,
  modellSetzen,
  saldoBis,
  stempeln,
  stempelNachtragen,
  stempelStornieren,
  zeitraumAuswerten,
  zeitUebersicht,
  zustandHeute,
} from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

/** Zeitpunkt in Schweizer Winterzeit (UTC+1) */
const um = (tag: string, hhmm: string) => new Date(`${tag}T${hhmm}:00+01:00`);

describe("Berechnung", () => {
  it("Mindestpause nach Arbeitsgesetz", () => {
    expect([300, 330, 331, 420, 421, 540, 541].map(mindestpause)).toEqual([0, 0, 15, 15, 30, 30, 60]);
  });
  it("Tag mit gestempelter Pause; fehlende Mindestpause wird abgezogen", () => {
    const tag = "2026-12-14";
    const mitPause = tagAuswerten([
      { zeitpunkt: um(tag, "07:00"), art: "kommen" },
      { zeitpunkt: um(tag, "12:00"), art: "pause_beginn" },
      { zeitpunkt: um(tag, "12:45"), art: "pause_ende" },
      { zeitpunkt: um(tag, "16:30"), art: "gehen" },
    ], null);
    expect(mitPause).toMatchObject({ praesenz: 570, pauseGestempelt: 45, pauseAbzug: 0, ist: 525, zustand: "aus", fehler: [] });
    // 8 h ohne Pause: 30 Min. werden abgezogen
    const ohne = tagAuswerten([{ zeitpunkt: um(tag, "07:00"), art: "kommen" }, { zeitpunkt: um(tag, "15:00"), art: "gehen" }], null);
    expect(ohne).toMatchObject({ pauseAbzug: 30, ist: 450 });
    // 8 h mit nur 10 Min. Pause: Rest 20 Min.
    const kurz = tagAuswerten([
      { zeitpunkt: um(tag, "07:00"), art: "kommen" },
      { zeitpunkt: um(tag, "10:00"), art: "pause_beginn" },
      { zeitpunkt: um(tag, "10:10"), art: "pause_ende" },
      { zeitpunkt: um(tag, "15:10"), art: "gehen" },
    ], null);
    expect(kurz).toMatchObject({ pauseGestempelt: 10, pauseAbzug: 20, ist: 460 });
  });
  it("offener Tag: heute bis jetzt, sonst Fehler; falsche Reihenfolge wird gemeldet", () => {
    const tag = "2026-12-14";
    const s = [{ zeitpunkt: um(tag, "07:00"), art: "kommen" as const }];
    expect(tagAuswerten(s, um(tag, "09:30"))).toMatchObject({ ist: 150, zustand: "anwesend", fehler: [] });
    expect(tagAuswerten(s, null).fehler).toEqual(["Gehen fehlt"]);
    expect(tagAuswerten([{ zeitpunkt: um(tag, "07:00"), art: "gehen" }], null).fehler).toEqual(["Gehen um 07:00 passt nicht (nicht angemeldet)"]);
  });
  it("Soll je Tag: Mo–Fr, Pensum, Feiertag", () => {
    const m = { wochenMinuten100: 2400, pensumBp: 10000 };
    expect(wochentag("2026-12-14")).toBe(1);
    expect(sollMinuten("2026-12-14", m)).toBe(480);
    expect(sollMinuten("2026-12-19", m)).toBe(0); // Samstag
    expect(sollMinuten("2026-12-14", { ...m, pensumBp: 8000 })).toBe(384);
    expect(sollMinuten("2026-12-24", m, 50)).toBe(240);
    expect(sollMinuten("2026-12-25", m, 100)).toBe(0);
    expect(sollMinuten("2026-12-14", null)).toBe(0);
    expect(stundenMinuten(-90)).toBe("-1:30");
    expect(tagVon(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(zeitpunktLokal("2026-12-14", "07:30")?.toISOString()).toBe("2026-12-14T06:30:00.000Z");
    expect(zeitpunktLokal("2027-07-01", "08:00")?.toISOString()).toBe("2027-07-01T06:00:00.000Z");
    expect(zeitpunktLokal("2026-12-14", "25:00")).toBeNull();
  });
});

describe("Zeiterfassung mit Datenbank", () => {
  let db: Db;
  const ma = { id: "ma", rollen: ["werkstatt"] as const };
  const personal = { id: "bh", rollen: ["buchhaltung_personal"] as const };
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };

  beforeEach(async () => {
    db = await testDatenbank();
    for (const [id, rolle] of [["ma", "werkstatt"], ["bh", "buchhaltung_personal"], ["avor", "auftragsabwicklung"]] as const) {
      await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
      await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
    }
  });

  it("Rechte: nur Personal verwaltet; Teams sehen andere noch nicht", async () => {
    expect((await modellSetzen(db, ma, "ma", { gueltigAb: "2026-12-01", wochenMinuten100: 2400, pensumBp: 10000 })).ok).toBe(false);
    expect((await modellSetzen(db, avor, "ma", { gueltigAb: "2026-12-01", wochenMinuten100: 2400, pensumBp: 10000 })).ok).toBe(false);
    expect((await feiertagSetzen(db, ma, { datum: "2026-12-25", bezeichnung: "Weihnachten", anteilProzent: 100 })).ok).toBe(false);
    expect(darfZeitAndereSehen(["buchhaltung_personal"])).toBe(true);
    expect(darfZeitAndereSehen(["geschaeftsleitung"])).toBe(true);
    expect(darfZeitAndereSehen(["auftragsabwicklung"])).toBe(false);
    expect(darfZeitAndereSehen(["werkstatt"])).toBe(false);
  });

  it("Stempeln in richtiger Reihenfolge, Saldo über Tage mit Feiertag, Nachtrag und Storno", async () => {
    ok(await modellSetzen(db, personal, "ma", { gueltigAb: "2026-12-21", wochenMinuten100: 2400, pensumBp: 10000 }));
    ok(await feiertagSetzen(db, personal, { datum: "2026-12-24", bezeichnung: "Heiligabend (Nachmittag)", anteilProzent: 50 }));
    ok(await feiertagSetzen(db, personal, { datum: "2026-12-25", bezeichnung: "Weihnachten", anteilProzent: 100 }));

    // Montag 21.12.
    expect(await stempeln(db, ma, "gehen", "terminal", um("2026-12-21", "07:00"))).toEqual({ ok: false, fehler: "Zuerst «Kommen» stempeln." });
    expect(ok(await stempeln(db, ma, "kommen", "terminal", um("2026-12-21", "07:00")))).toEqual({ zustand: "anwesend" });
    expect(await stempeln(db, ma, "kommen", "terminal", um("2026-12-21", "07:05"))).toEqual({ ok: false, fehler: "Sie sind schon angemeldet." });
    ok(await stempeln(db, ma, "pause_beginn", "tablet", um("2026-12-21", "12:00")));
    expect(await zustandHeute(db, "ma", um("2026-12-21", "12:10"))).toBe("pause");
    ok(await stempeln(db, ma, "pause_ende", "tablet", um("2026-12-21", "12:30")));
    ok(await stempeln(db, ma, "gehen", "terminal", um("2026-12-21", "16:00")));
    // Dienstag 22.12.: Gehen vergessen -> Personal trägt nach; eine Doppelstempelung wird storniert
    ok(await stempeln(db, ma, "kommen", "terminal", um("2026-12-22", "07:00")));
    const jetzt = um("2026-12-25", "10:00");
    let tage = await zeitraumAuswerten(db, "ma", "2026-12-21", "2026-12-25", jetzt);
    expect(tage.map((t) => [t.tag, t.soll, t.ist, t.fehler])).toEqual([
      ["2026-12-21", 480, 510, []],
      ["2026-12-22", 480, 0, ["Gehen fehlt"]],
      ["2026-12-23", 480, 0, []],
      ["2026-12-24", 240, 0, []],
      ["2026-12-25", 0, 0, []],
    ]);
    expect(await stempelNachtragen(db, ma, { benutzerId: "ma", zeitpunkt: um("2026-12-22", "16:00"), art: "gehen", grund: "vergessen" }, jetzt)).toMatchObject({ ok: false });
    expect(await stempelNachtragen(db, personal, { benutzerId: "ma", zeitpunkt: um("2026-12-22", "16:00"), art: "gehen", grund: " " }, jetzt)).toEqual({ ok: false, fehler: "Grund für den Nachtrag angeben." });
    ok(await stempelNachtragen(db, personal, { benutzerId: "ma", zeitpunkt: um("2026-12-22", "16:00"), art: "gehen", grund: "Gehen vergessen" }, jetzt));
    ok(await stempelNachtragen(db, personal, { benutzerId: "ma", zeitpunkt: um("2026-12-22", "16:05"), art: "kommen", grund: "Test" }, jetzt));
    tage = await zeitraumAuswerten(db, "ma", "2026-12-22", "2026-12-22", jetzt);
    expect(tage[0]!.fehler).toEqual(["Gehen fehlt"]);
    const falsch = tage[0]!.stempel.find((s) => s.grund === "Test")!;
    ok(await stempelStornieren(db, personal, falsch.id, "irrtümlich"));
    tage = await zeitraumAuswerten(db, "ma", "2026-12-22", "2026-12-22", jetzt);
    expect(tage[0]).toMatchObject({ ist: 510, pauseAbzug: 30, fehler: [] });
    expect(tage[0]!.stempel).toHaveLength(3); // stornierte bleibt sichtbar

    // Saldo: Mo +30, Di +30, Mi -480, Do -240, Fr (Feiertag, heute) 0
    expect(await saldoBis(db, "ma", "2026-12-25", jetzt)).toBe(30 + 30 - 480 - 240);
    const ue = await zeitUebersicht(db, jetzt);
    expect(ue.find((p) => p.id === "ma")).toMatchObject({ pensumBp: 10000, zustand: "aus", saldo: -660 });
  });
});
