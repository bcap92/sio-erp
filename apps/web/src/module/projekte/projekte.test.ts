import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAktivSetzen, kontaktAnlegen } from "../kontakte/kontakte";
import { projektAendern, projektAnlegen, projekteZuKontakt, projektLesen, projektListe, projektnummerText, projektStatusSetzen } from "./projekte";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };
const montage = { id: "mo", rollen: ["montage"] as const };
let endkunde = "";
let partner = "";

async function kontakt(name: string, rollen: string[]) {
  const e = await kontaktAnlegen(db, avor, { art: "firma", name, rollen });
  if (!e.ok) throw new Error(e.fehler);
  return e.wert.id;
}

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "admin", "mo"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
  endkunde = await kontakt("Kunde Beispiel AG", ["endkunde"]);
  partner = await kontakt("Partner Muster AG", ["fachpartner"]);
});

describe("Projekte anlegen", () => {
  it("vergibt Laufnummern je Jahr und protokolliert", async () => {
    const a = await projektAnlegen(db, avor, { bezeichnung: "Balkon Süd", kontakte: { endkunde, besteller: partner } }, { jahr: 2027 });
    const b = await projektAnlegen(db, avor, { bezeichnung: "Balkon Nord", kontakte: { endkunde } }, { jahr: 2027 });
    const c = await projektAnlegen(db, avor, { bezeichnung: "Neues Jahr", kontakte: { endkunde } }, { jahr: 2028 });
    expect([a, b, c].map((x) => (x.ok ? x.wert.nummer : x.fehler))).toEqual(["2027-0001-00", "2027-0002-00", "2028-0001-00"]);
    if (!a.ok) throw new Error();
    const p = await db.select().from(protokoll).where(eq(protokoll.objektId, a.wert.id));
    expect(p[0]?.aktion).toBe("projekt_angelegt");
  });

  it("Endkunde ist Pflicht, Kontakte müssen aktiv sein, Recht nötig", async () => {
    expect(await projektAnlegen(db, avor, { bezeichnung: "X", kontakte: { besteller: partner } })).toEqual({ ok: false, fehler: "Endkunde fehlt." });
    await kontaktAktivSetzen(db, avor, partner, false);
    expect(await projektAnlegen(db, avor, { bezeichnung: "X", kontakte: { endkunde, besteller: partner } })).toEqual({ ok: false, fehler: "Besteller (Fachpartner): Kontakt nicht gefunden oder inaktiv." });
    expect((await projektAnlegen(db, montage, { bezeichnung: "X", kontakte: { endkunde } })).ok).toBe(false);
    expect((await projektAnlegen(db, avor, { bezeichnung: " ", kontakte: { endkunde } })).ok).toBe(false);
  });

  it("Administrator übernimmt HBS-Projektnummern, danach zählt es weiter", async () => {
    expect((await projektAnlegen(db, admin, { bezeichnung: "Alt", kontakte: { endkunde } }, { nummer: { jahr: 2026, laufnummer: 412, index: 1 } })).ok).toBe(true);
    expect(await projektAnlegen(db, admin, { bezeichnung: "Doppelt", kontakte: { endkunde } }, { nummer: { jahr: 2026, laufnummer: 412, index: 1 } })).toEqual({ ok: false, fehler: "Projektnummer 2026-0412-01 gibt es schon." });
    const neu = await projektAnlegen(db, avor, { bezeichnung: "Neu", kontakte: { endkunde } }, { jahr: 2026 });
    expect(neu.ok && neu.wert.nummer).toBe("2026-0413-00");
    expect((await projektAnlegen(db, avor, { bezeichnung: "Y", kontakte: { endkunde } }, { nummer: { jahr: 2026, laufnummer: 1, index: 0 } })).ok).toBe(false);
  });
});

describe("Projekt lesen, ändern, Status", () => {
  it("Rechnung geht ohne eigene Rolle an den Besteller, Lieferung an den Endkunden", async () => {
    const a = await projektAnlegen(db, avor, { bezeichnung: "Balkon", kontakte: { endkunde, besteller: partner }, liegenschaftOrt: "Bern", verantwortlichId: "avor" });
    if (!a.ok) throw new Error(a.fehler);
    const p = await projektLesen(db, a.wert.id);
    expect(p?.rechnungAn?.name).toBe("Partner Muster AG");
    expect(p?.lieferungAn?.name).toBe("Kunde Beispiel AG");
    expect(p?.verantwortlich).toBe("Person avor");
  });

  it("ändert Rollen mit Protokoll und setzt Status", async () => {
    const a = await projektAnlegen(db, avor, { bezeichnung: "Balkon", kontakte: { endkunde } });
    if (!a.ok) throw new Error(a.fehler);
    expect(await projektAendern(db, avor, a.wert.id, { bezeichnung: "Balkon Ost", kontakte: { endkunde, besteller: partner } })).toEqual({ ok: true, wert: null });
    const [pr] = await db.select().from(protokoll).where(eq(protokoll.aktion, "projekt_geaendert"));
    expect(pr?.details).toEqual({ bezeichnung: { vorher: "Balkon", nachher: "Balkon Ost" }, rolle_besteller: { vorher: null, nachher: partner } });
    expect(await projektStatusSetzen(db, avor, a.wert.id, "offerte")).toEqual({ ok: true, wert: null });
    expect((await projektStatusSetzen(db, avor, a.wert.id, "fertig")).ok).toBe(false);
    expect((await projektLesen(db, a.wert.id))?.status).toBe("offerte");
  });

  it("Liste mit Suche und Statusfilter, Projekte je Kontakt", async () => {
    await projektAnlegen(db, avor, { bezeichnung: "Balkon Süd", kontakte: { endkunde, besteller: partner }, liegenschaftOrt: "Thun" }, { jahr: 2027 });
    const b = await projektAnlegen(db, avor, { bezeichnung: "Wintergarten", kontakte: { endkunde } }, { jahr: 2027 });
    if (!b.ok) throw new Error();
    await projektStatusSetzen(db, avor, b.wert.id, "verloren");
    expect((await projektListe(db, { suche: "thun" })).map((p) => p.bezeichnung)).toEqual(["Balkon Süd"]);
    expect((await projektListe(db, { status: "verloren" })).map((p) => p.nummer)).toEqual(["2027-0002-00"]);
    expect((await projektListe(db, { suche: "2" })).map((p) => p.bezeichnung)).toEqual(["Wintergarten"]);
    const zuPartner = await projekteZuKontakt(db, partner);
    expect(zuPartner.map((p) => [p.bezeichnung, p.rollen])).toEqual([["Balkon Süd", ["besteller"]]]);
  });

  it("Schreibweise der Projektnummer (vorläufig)", () => {
    expect(projektnummerText({ jahr: 2026, laufnummer: 7, index: 2 })).toBe("2026-0007-02");
  });
});
