import { benutzerRolle, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { belegAbschliessen, belegKopfAendern, folgebelegAnlegen, MWST_SCHLUESSEL, offerteAnlegen, positionHinzufuegen } from "../belege/belege";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, artikelNachNummer } from "../material/artikel";
import { vorgabeSetzen } from "../material/vorgaben";
import { arbeitsgangSpeichern, arbeitsplanSpeichern, arbeitsplatzSpeichern } from "../planung/stammdaten";
import { werkauftragLesen, werkauftragZuAb } from "../planung/werkauftrag";
import { projektAnlegen } from "../projekte/projekte";
import { auftragszeitenVon, auftragszeitStornieren, gangStarten, gangStoppen, istJeGang, stundenErfassen } from "./auftragszeit";
import { stempeln } from "./zeit";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}
const um = (hhmm: string) => new Date(`2026-12-17T${hhmm}:00+01:00`);

let db: Db;
let projektId = "";
let gaenge: string[] = [];
const avor = { id: "avor", rollen: ["auftragsabwicklung" as const] };
const admin = { id: "admin", rollen: ["administrator" as const] };
const ws = { id: "ws", rollen: ["werkstatt" as const] };
const bh = { id: "bh", rollen: ["buchhaltung_personal" as const] };

beforeEach(async () => {
  db = await testDatenbank();
  for (const [id, rolle] of [["avor", "auftragsabwicklung"], ["admin", "administrator"], ["ws", "werkstatt"], ["bh", "buchhaltung_personal"]] as const) {
    await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    await db.insert(benutzerRolle).values({ benutzerId: id, rolle });
  }
  ok(await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01"));
  const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
  const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
  projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Wintergarten", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
  const zus = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "ZUS", bezeichnung: "Zuschnitt", maschine: true, kapazitaetMinutenWoche: 2400 })).id;
  ok(await artikelAnlegen(db, avor, { nummer: "PROD-1", bezeichnung: "Anlage Test", einheit: "Stk" }));
  const plan = ok(await arbeitsplanSpeichern(db, avor, { bezeichnung: "Anlage", artikelnummer: "PROD-1" })).id;
  ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 10, bezeichnung: "Sägen", arbeitsplatzId: zus, ruestzeitSekunden: 900, stueckzeitSekunden: 600 }));
  ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 20, bezeichnung: "Bohren", arbeitsplatzId: zus, ruestzeitSekunden: 0, stueckzeitSekunden: 600 }));
  const o = ok(await offerteAnlegen(db, avor, projektId));
  ok(await positionHinzufuegen(db, avor, o.id, { artikelId: (await artikelNachNummer(db, "PROD-1"))!.id, mengeTausendstel: 1000, einzelpreisRappen: 100000 }));
  ok(await belegAbschliessen(db, avor, o.id));
  const ab = ok(await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung"));
  ok(await belegKopfAendern(db, avor, ab.id, { titel: "Wintergarten", rabattBp: 0, liefertermin: "2027-03-19" }));
  ok(await belegAbschliessen(db, avor, ab.id));
  const wa = await werkauftragLesen(db, (await werkauftragZuAb(db, ab.id))!.id);
  gaenge = wa!.gaenge.map((g) => g.id);
});

describe("Auftragszeit", () => {
  it("Start nur angemeldet; neuer Start stoppt den laufenden; Pause stoppt; Ist je Gang", async () => {
    expect((await gangStarten(db, ws, gaenge[0]!, um("07:05"))).ok).toBe(false); // nicht angemeldet
    ok(await stempeln(db, ws, "kommen", "browser", um("07:00")));
    expect((await gangStarten(db, ws, "kein-code", um("07:05"))).ok).toBe(false);
    ok(await gangStarten(db, ws, gaenge[0]!, um("07:05")));
    expect((await gangStarten(db, ws, gaenge[0]!, um("07:10"))).ok).toBe(false); // läuft schon
    ok(await gangStarten(db, ws, gaenge[1]!, um("08:05"))); // stoppt Sägen nach 60 Min.
    ok(await stempeln(db, ws, "pause_beginn", "browser", um("09:00"))); // stoppt Bohren nach 55 Min.
    expect((await gangStoppen(db, ws, um("09:01"))).ok).toBe(false);
    expect((await gangStarten(db, ws, gaenge[1]!, um("09:05"))).ok).toBe(false); // in Pause
    ok(await stempeln(db, ws, "pause_ende", "browser", um("09:15")));
    ok(await gangStarten(db, ws, gaenge[1]!, um("09:15")));
    const ist = await istJeGang(db, gaenge, um("09:45"));
    expect([ist.get(gaenge[0]!), ist.get(gaenge[1]!)]).toEqual([3600, (55 + 30) * 60]);
    ok(await gangStoppen(db, ws, um("10:15")));
    const z = await auftragszeitenVon(db, "ws", "2026-12-17", "2026-12-17", um("11:00"));
    expect(z.map((x) => [x.minuten, x.laeuft])).toEqual([[60, false], [55, false], [60, false]]);
    expect(z[0]!.gang).toContain("Sägen (ZUS)");
  });

  it("Stunden je Projekt nachtragen, stornieren", async () => {
    const jetzt = um("16:00");
    expect((await stundenErfassen(db, ws, { benutzerId: "ws", projektId, tag: "2026-12-18", minuten: 60 }, jetzt)).ok).toBe(false);
    expect((await stundenErfassen(db, ws, { benutzerId: "ws", projektId: gaenge[0]!, tag: "2026-12-17", minuten: 60 }, jetzt)).ok).toBe(false);
    expect((await stundenErfassen(db, ws, { benutzerId: "avor", projektId, tag: "2026-12-17", minuten: 60 }, jetzt)).ok).toBe(false);
    ok(await stundenErfassen(db, ws, { benutzerId: "ws", projektId, tag: "2026-12-17", minuten: 150, bemerkung: "Montage vor Ort" }, jetzt));
    ok(await stundenErfassen(db, bh, { benutzerId: "ws", projektId, tag: "2026-12-10", minuten: 30 }, jetzt));
    const z = await auftragszeitenVon(db, "ws", "2026-12-01", "2026-12-31", jetzt);
    expect(z.map((x) => x.minuten)).toEqual([30, 150]);
    expect(z[1]!.projekt).toContain("Wintergarten");
    expect((await auftragszeitStornieren(db, ws, z[0]!.id, "", jetzt)).ok).toBe(false); // anderer Tag
    ok(await auftragszeitStornieren(db, ws, z[1]!.id, "", jetzt));
    ok(await auftragszeitStornieren(db, bh, z[0]!.id, "doppelt", jetzt));
    expect((await auftragszeitenVon(db, "ws", "2026-12-01", "2026-12-31", jetzt)).every((x) => x.storniert)).toBe(true);
  });
});
