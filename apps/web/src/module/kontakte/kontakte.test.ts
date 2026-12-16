import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { dublettenSuchen, kontaktAendern, kontaktAktivSetzen, kontaktAnlegen, kontaktListe, kontaktLesen, suchnameBilden } from "./kontakte";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const montage = { id: "mo", rollen: ["montage"] as const };

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "mo"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
});

async function firma(name = "Muster Fenster AG", plz = "8000", rollen = ["fachpartner"]) {
  const e = await kontaktAnlegen(db, avor, { art: "firma", name, plz, ort: "Zürich", email: `info@${suchnameBilden(name).replace(/ /g, "-")}.example`, rollen });
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("Suchname", () => {
  it("ohne Rechtsform, Umlaute und Sonderzeichen", () => {
    expect(suchnameBilden("Müller & Söhne GmbH")).toBe("mueller soehne");
    expect(suchnameBilden("Muster Fenster AG")).toBe("muster fenster");
    expect(suchnameBilden("Bärtschi", "René")).toBe("baertschi rene");
  });
});

describe("Kontakte anlegen", () => {
  it("legt Firma mit Laufnummer und Rollen an und protokolliert", async () => {
    const { id, nummer } = await firma();
    expect(nummer).toBe(10000);
    const k = await kontaktLesen(db, id);
    expect(k).toMatchObject({ art: "firma", name: "Muster Fenster AG", land: "CH", rollen: ["fachpartner"], suchname: "muster fenster" });
    const p = await db.select().from(protokoll).where(eq(protokoll.objektId, id));
    expect(p.map((x) => x.aktion)).toEqual(["kontakt_angelegt"]);
  });

  it("nur mit Recht Kontakte bearbeiten", async () => {
    const e = await kontaktAnlegen(db, montage, { art: "firma", name: "X" });
    expect(e).toEqual({ ok: false, fehler: "Keine Berechtigung, Kontakte zu bearbeiten." });
  });

  it("prüft Eingaben", async () => {
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: " " })).ok).toBe(false);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "A", plz: "80000" })).ok).toBe(false);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "A", plz: "80000", land: "de" })).ok).toBe(true);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "B", email: "kein-mail" })).ok).toBe(false);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "C", rollen: ["kunde"] })).ok).toBe(false);
  });

  it("erkennt Dubletten über Name und Ort oder E-Mail, anlegen trotzdem möglich", async () => {
    await firma();
    const d1 = await kontaktAnlegen(db, avor, { art: "firma", name: "Muster-Fenster GmbH", plz: "8000" });
    expect(d1.ok).toBe(false);
    if (!d1.ok) expect(d1.dubletten?.map((d) => d.grund)).toEqual(["name_ort"]);
    const d2 = await kontaktAnlegen(db, avor, { art: "firma", name: "Ganz anders", email: "INFO@muster-fenster.example" });
    if (!d2.ok) expect(d2.dubletten?.[0]?.grund).toBe("email");
    expect(d2.ok).toBe(false);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "Muster Fenster AG", plz: "3000" })).ok).toBe(true);
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "Muster Fenster AG", plz: "8000" }, { trotzDublette: true })).ok).toBe(true);
  });

  it("Ansprechpersonen gehören zu einer Firma; gleicher Name bei anderer Firma ist keine Dublette", async () => {
    const f1 = await firma();
    const f2 = await firma("Beispiel Bau AG", "3000", ["endkunde"]);
    expect((await kontaktAnlegen(db, avor, { art: "person", name: "Meier", vorname: "Anna", firmaId: f1.id, funktion: "Einkauf" })).ok).toBe(true);
    expect((await kontaktAnlegen(db, avor, { art: "person", name: "Meier", vorname: "Anna", firmaId: f2.id })).ok).toBe(true);
    expect((await kontaktAnlegen(db, avor, { art: "person", name: "Meier", vorname: "Anna", firmaId: f1.id })).ok).toBe(false);
    const k = await kontaktLesen(db, f1.id);
    expect(k?.personen.map((p) => `${p.name} ${p.vorname} (${p.funktion})`)).toEqual(["Meier Anna (Einkauf)"]);
    const p = await kontaktAnlegen(db, avor, { art: "person", name: "X", firmaId: (await kontaktListe(db, { art: "person" }))[0]!.id });
    expect(p).toEqual({ ok: false, fehler: "Zugehörige Firma nicht gefunden." });
  });
});

describe("Kontakte ändern und suchen", () => {
  it("ändert Felder und Rollen, protokolliert vorher/nachher", async () => {
    const { id } = await firma();
    const e = await kontaktAendern(db, avor, id, { art: "firma", name: "Muster Fenster AG", plz: "8000", ort: "Zürich", email: "info@muster-fenster.example", telefon: "044 000 00 00", rollen: ["fachpartner", "lieferant"] });
    expect(e).toEqual({ ok: true, wert: null });
    const k = await kontaktLesen(db, id);
    expect(k?.rollen).toEqual(["fachpartner", "lieferant"]);
    const [p] = await db.select().from(protokoll).where(eq(protokoll.aktion, "kontakt_geaendert"));
    expect(p?.details).toEqual({ telefon: { vorher: null, nachher: "044 000 00 00" }, rollen: { vorher: ["fachpartner"], nachher: ["fachpartner", "lieferant"] } });
    expect((await kontaktAendern(db, avor, id, { art: "person", name: "X" })).ok).toBe(false);
    expect((await kontaktAendern(db, montage, id, { art: "firma", name: "X" })).ok).toBe(false);
  });

  it("findet über Name ohne Rechtsform, Ort, Nummer, PLZ und filtert nach Rolle", async () => {
    const f = await firma();
    await firma("Beispiel Bau AG", "3000", ["endkunde"]);
    expect((await kontaktListe(db, { suche: "muster fenster gmbh" })).map((k) => k.nummer)).toEqual([f.nummer]);
    expect((await kontaktListe(db, { suche: "zürich" })).length).toBe(2);
    expect((await kontaktListe(db, { suche: String(f.nummer) })).length).toBe(1);
    expect((await kontaktListe(db, { suche: "3000" })).map((k) => k.anzeigename)).toEqual(["Beispiel Bau AG"]);
    expect((await kontaktListe(db, { rolle: "fachpartner" })).map((k) => k.anzeigename)).toEqual(["Muster Fenster AG"]);
  });

  it("deaktivierte Kontakte sind nur auf Wunsch in der Liste", async () => {
    const { id } = await firma();
    expect(await kontaktAktivSetzen(db, avor, id, false)).toEqual({ ok: true, wert: null });
    expect(await kontaktListe(db)).toEqual([]);
    expect((await kontaktListe(db, { auchInaktive: true })).length).toBe(1);
    expect(await dublettenSuchen(db, { suchname: "muster fenster", plz: "8000", email: null })).toHaveLength(1);
  });
});
