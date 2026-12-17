import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { abDaten, belegAbschliessen, belegKopfAendern, belegLesen, folgebelegAnlegen, MWST_SCHLUESSEL, offerteAnlegen, positionHinzufuegen } from "../belege/belege";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "../material/artikel";
import { vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { arbeitsgangSpeichern, arbeitsplanSpeichern, arbeitsplatzSpeichern } from "./stammdaten";
import { belastung, gangWocheSetzen, kalenderwoche, montagDerWoche, stundenText, wochePlus, werkauftraegeListe, werkauftragAnlegen, werkauftragLesen, werkauftragZuAb } from "./werkauftrag";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };
const buchhaltung = { id: "bh", rollen: ["buchhaltung_personal"] as const };
let projektId = "";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "admin", "bh"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
  ok(await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01"));
  const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
  const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
  projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Wintergarten", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
  // Produkt mit Arbeitsplan, Zubehör ohne
  const zus = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "ZUS", bezeichnung: "Zuschnitt", maschine: true, kapazitaetMinutenWoche: 2400 })).id;
  const mon = ok(await arbeitsplatzSpeichern(db, avor, { kuerzel: "MON", bezeichnung: "Zusammenbau", maschine: false, kapazitaetMinutenWoche: 4800 })).id;
  ok(await artikelAnlegen(db, avor, { nummer: "PROD-1", bezeichnung: "Anlage Test", einheit: "Stk" }));
  ok(await artikelAnlegen(db, avor, { nummer: "ZUB-1", bezeichnung: "Dichtung", einheit: "m" }));
  const plan = ok(await arbeitsplanSpeichern(db, avor, { bezeichnung: "Anlage", artikelnummer: "PROD-1" })).id;
  ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 10, bezeichnung: "Sägen", arbeitsplatzId: zus, ruestzeitSekunden: 900, stueckzeitSekunden: 600 }));
  ok(await arbeitsgangSpeichern(db, avor, { arbeitsplanId: plan, position: 20, bezeichnung: "Zusammenbauen", arbeitsplatzId: mon, ruestzeitSekunden: 0, stueckzeitSekunden: 3600 }));
});

async function abMitPositionen(wer = avor) {
  const o = ok(await offerteAnlegen(db, avor, projektId));
  const artikel = await import("../material/artikel");
  const prod = await artikel.artikelNachNummer(db, "PROD-1");
  const zub = await artikel.artikelNachNummer(db, "ZUB-1");
  ok(await positionHinzufuegen(db, avor, o.id, { artikelId: prod!.id, mengeTausendstel: 2000, einzelpreisRappen: 100000 }));
  ok(await positionHinzufuegen(db, avor, o.id, { artikelId: zub!.id, mengeTausendstel: 12500, einzelpreisRappen: 500 }));
  ok(await positionHinzufuegen(db, avor, o.id, { text: "Montage pauschal", einheit: "psch", mengeTausendstel: 1000, einzelpreisRappen: 50000 }));
  ok(await belegAbschliessen(db, avor, o.id));
  const ab = ok(await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung"));
  ok(await belegKopfAendern(db, avor, ab.id, { titel: "Wintergarten", rabattBp: 0, liefertermin: "2027-03-19" }));
  ok(await belegAbschliessen(db, wer, ab.id));
  return ab;
}

describe("Werkauftrag aus der AB", () => {
  it("Liefertermin nur auf der AB und gültig", async () => {
    const o = ok(await offerteAnlegen(db, avor, projektId));
    expect(await belegKopfAendern(db, avor, o.id, { titel: "X", rabattBp: 0, liefertermin: "2027-03-19" })).toEqual({ ok: false, fehler: "Ein Liefertermin gehört nur auf die Auftragsbestätigung." });
    ok(await positionHinzufuegen(db, avor, o.id, { text: "X", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 100 }));
    ok(await belegAbschliessen(db, avor, o.id));
    const ab = ok(await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung"));
    expect(await belegKopfAendern(db, avor, ab.id, { titel: "X", rabattBp: 0, liefertermin: "2027-13-40" })).toEqual({ ok: false, fehler: "Liefertermin ungültig." });
    ok(await belegKopfAendern(db, avor, ab.id, { titel: "X", rabattBp: 0, liefertermin: "2027-03-19" }));
    expect((await belegLesen(db, ab.id))?.liefertermin).toBe("2027-03-19");
  });

  it("entsteht beim Abschliessen der AB, einer je AB, nur Produkte mit Arbeitsplan", async () => {
    const ab = await abMitPositionen();
    const wa = await werkauftragZuAb(db, ab.id);
    expect(wa).not.toBeNull();
    const w = await werkauftragLesen(db, wa!.id);
    expect(w).toMatchObject({ abNummer: ab.nummer, liefertermin: "2027-03-19", projektId });
    // 2 Stück: Sägen 900 + 2×600 = 2100 s, Zusammenbauen 2×3600 = 7200 s
    expect(w?.gaenge.map((g) => [g.abPos, g.position, g.arbeitsplatz, g.vorgabeSekunden, g.planWoche])).toEqual([
      [10, 10, "ZUS", 2100, null],
      [10, 20, "MON", 7200, null],
    ]);
    expect(w?.vorgabeTotalSekunden).toBe(9300);
    expect(stundenText(9300)).toBe("2.6 h");
    expect((await werkauftraegeListe(db))[0]).toMatchObject({ abNummer: ab.nummer, vorgabeTotalSekunden: 9300 });
    const p = (await db.select().from(protokoll)).find((x) => x.aktion === "werkauftrag_angelegt");
    expect(p?.details).toEqual({ ab: ab.nummer, arbeitsgaenge: 2, ohnePlan: [20, 30] });
    // zweiter Versuch abgelehnt
    const daten = await abDaten(db, ab.id);
    expect(await werkauftragAnlegen(db, avor, daten!)).toEqual({ ok: false, fehler: `Zur AB ${ab.nummer} gibt es schon einen Werkauftrag.` });
  });

  it("ohne Planungsrecht kein Werkauftrag, nur aus abgeschlossener AB", async () => {
    // Buchhaltung/Personal darf Werkaufträge nur lesen
    const ab = await abMitPositionen();
    const daten = await abDaten(db, ab.id);
    expect((await werkauftragAnlegen(db, buchhaltung, daten!)).ok).toBe(false);
    expect(await abDaten(db, projektId)).toBeNull();
  });
});

describe("Einplanen von Hand und Belastung", () => {
  it("Wochen und Kalenderwochen", () => {
    expect(montagDerWoche("2027-03-19")).toBe("2027-03-15");
    expect(montagDerWoche("2027-03-15")).toBe("2027-03-15");
    expect(montagDerWoche("2027-01-03")).toBe("2026-12-28");
    expect(kalenderwoche("2027-03-15")).toBe("KW 11/2027");
    expect(kalenderwoche("2026-12-28")).toBe("KW 53/2026");
    expect(kalenderwoche("2027-01-04")).toBe("KW 1/2027");
    expect(wochePlus("2026-12-28", 1)).toBe("2027-01-04");
  });

  it("AVOR setzt die Woche, Belastung je Arbeitsplatz und Woche", async () => {
    const ab = await abMitPositionen();
    const wa = (await werkauftragZuAb(db, ab.id))!;
    const [saegen, bauen] = (await werkauftragLesen(db, wa.id))!.gaenge;
    expect((await belastung(db, "2027-03-01", 3)).plaetze.map((p) => [p.kuerzel, p.jeWoche, p.ungeplant])).toEqual([
      ["MON", [0, 0, 0], 7200],
      ["ZUS", [0, 0, 0], 2100],
    ]);
    ok(await gangWocheSetzen(db, avor, wa.id, saegen!.id, "2027-03-03"));
    ok(await gangWocheSetzen(db, avor, wa.id, bauen!.id, "2027-03-11"));
    expect((await werkauftragLesen(db, wa.id))!.gaenge.map((g) => g.planWoche)).toEqual(["2027-03-01", "2027-03-08"]);
    const b = await belastung(db, "2027-03-01", 3);
    expect(b.wochen).toEqual(["2027-03-01", "2027-03-08", "2027-03-15"]);
    expect(b.plaetze.map((p) => [p.kuerzel, p.kapazitaetSekunden, p.jeWoche, p.ungeplant])).toEqual([
      ["MON", 288000, [0, 7200, 0], 0],
      ["ZUS", 144000, [2100, 0, 0], 0],
    ]);
    // zurücknehmen
    ok(await gangWocheSetzen(db, avor, wa.id, bauen!.id, null));
    expect((await belastung(db, "2027-03-01", 3)).plaetze[0]!.ungeplant).toBe(7200);
    expect(await gangWocheSetzen(db, avor, wa.id, bauen!.id, "kein Datum")).toEqual({ ok: false, fehler: "Woche ungültig." });
    expect((await gangWocheSetzen(db, buchhaltung, wa.id, bauen!.id, "2027-03-01")).ok).toBe(false);
  });
});
