import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { basispunkteAnzeigen, prozentZuBasispunkte, dublettenSuchen, kontaktAendern, kontaktAktivSetzen, kontaktAnlegen, kontaktListe, kontaktLesen, kontaktZahlungsfrist, suchnameBilden } from "./kontakte";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const montage = { id: "mo", rollen: ["montage"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "mo", "admin"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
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

describe("HBS-Kundennummern übernehmen (Frage 18)", () => {
  it("Administrator übernimmt bestehende Nummer, neue zählen danach weiter", async () => {
    const hbs = await kontaktAnlegen(db, admin, { art: "firma", name: "Alt Kunde AG" }, { nummer: 24567 });
    expect(hbs).toMatchObject({ ok: true, wert: { nummer: 24567 } });
    const neu = await kontaktAnlegen(db, avor, { art: "firma", name: "Neu Kunde AG" });
    expect(neu).toMatchObject({ ok: true, wert: { nummer: 24568 } });
    expect(await kontaktAnlegen(db, admin, { art: "firma", name: "Doppelt AG" }, { nummer: 24567 })).toEqual({ ok: false, fehler: "Kundennummer 24567 ist schon vergeben." });
  });

  it("tiefere übernommene Nummer verschiebt die Folge nicht zurück", async () => {
    await kontaktAnlegen(db, avor, { art: "firma", name: "Erster AG" });
    await kontaktAnlegen(db, admin, { art: "firma", name: "Tief AG" }, { nummer: 1234 });
    expect(await kontaktAnlegen(db, avor, { art: "firma", name: "Zweiter AG" })).toMatchObject({ ok: true, wert: { nummer: 10001 } });
  });

  it("nur der Administrator darf Nummern vorgeben", async () => {
    expect((await kontaktAnlegen(db, avor, { art: "firma", name: "X AG" }, { nummer: 5 })).ok).toBe(false);
  });
});

describe("Rabatt je Fachpartner (Frage 19)", () => {
  it("rechnet Prozent ohne Gleitkomma in Hundertstelprozent um", () => {
    expect(prozentZuBasispunkte("12,5")).toBe(1250);
    expect(prozentZuBasispunkte("7 %")).toBe(700);
    expect(prozentZuBasispunkte("0.05")).toBe(5);
    expect(prozentZuBasispunkte("")).toBeNull();
    expect(prozentZuBasispunkte("12.345")).toHaveProperty("fehler");
    expect(prozentZuBasispunkte("101")).toHaveProperty("fehler");
    expect(basispunkteAnzeigen(1250)).toBe("12.50 %");
  });

  it("nur Fachpartner haben einen Rabatt; ausgeblendet ohne Preisrecht", async () => {
    expect(await kontaktAnlegen(db, avor, { art: "firma", name: "Endkunde AG", rabatt: "10", rollen: ["endkunde"] })).toEqual({ ok: false, fehler: "Rabatt gibt es nur für Fachpartner." });
    const e = await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rabatt: "12,5", rollen: ["fachpartner"] });
    if (!e.ok) throw new Error(e.fehler);
    expect((await kontaktLesen(db, e.wert.id, true))?.rabattBp).toBe(1250);
    expect((await kontaktLesen(db, e.wert.id))?.rabattBp).toBeNull();
  });
});

describe("Zahlungsfrist Fachpartner", () => {
  it("nur für Fachpartner, ganze Tage bis 365", async () => {
    const db = await testDatenbank();
    await db.insert(user).values({ id: "x", name: "x", email: "x@beispiel.ch" });
    const wer = { id: "x", rollen: ["auftragsabwicklung"] as const };
    expect(await kontaktAnlegen(db, wer, { art: "firma", name: "Kunde AG", rollen: ["endkunde"], zahlungsfrist: "30" })).toMatchObject({ ok: false });
    expect(await kontaktAnlegen(db, wer, { art: "firma", name: "Partner AG", rollen: ["fachpartner"], zahlungsfrist: "400" })).toMatchObject({ ok: false });
    expect(await kontaktAnlegen(db, wer, { art: "firma", name: "Partner AG", rollen: ["fachpartner"], zahlungsfrist: "3.5" })).toMatchObject({ ok: false });
    const k = await kontaktAnlegen(db, wer, { art: "firma", name: "Partner AG", rollen: ["fachpartner"], zahlungsfrist: "20" });
    if (!k.ok) throw new Error(k.fehler);
    expect(await kontaktZahlungsfrist(db, k.wert.id)).toBe(20);
  });
});
