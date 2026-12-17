import { kontakt, protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, preisSetzen } from "../material/artikel";
import { vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen, projektLesen } from "../projekte/projekte";
import { belegAbschliessen, belegeZuProjekt, belegKennzahlen, folgebelegAnlegen, belegKopfAendern, belegLesen, MWST_SCHLUESSEL, ZAHLUNGSFRIST_SCHLUESSEL, faelligAm, offerteAnlegen, positionEntfernen, positionHinzufuegen } from "./belege";

let db: Db;
const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
const admin = { id: "admin", rollen: ["administrator"] as const };
const montage = { id: "mo", rollen: ["montage"] as const };
let projektId = "";
let artikelId = "";

beforeEach(async () => {
  db = await testDatenbank();
  for (const id of ["avor", "admin", "mo"]) await db.insert(user).values({ id, name: id, email: `${id}@beispiel.ch` });
  const ek = await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] });
  const fp = await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"], rabatt: "12.5" });
  if (!ek.ok || !fp.ok) throw new Error();
  const p = await projektAnlegen(db, avor, { bezeichnung: "Balkon Süd", kontakte: { endkunde: ek.wert.id, besteller: fp.wert.id } });
  if (!p.ok) throw new Error(p.fehler);
  projektId = p.wert.id;
  const a = await artikelAnlegen(db, avor, { nummer: "P-1", bezeichnung: "Profil unten", einheit: "m" });
  if (!a.ok) throw new Error(a.fehler);
  artikelId = a.wert.id;
  await preisSetzen(db, avor, artikelId, "kalkulation", 1850, "2020-01-01");
});

async function mitMwst() {
  const r = await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01");
  if (!r.ok) throw new Error(r.fehler);
}

describe("Offerte", () => {
  it("ohne MWST-Satz in den Vorgaben keine Offerte (keine stillen Standardwerte)", async () => {
    const e = await offerteAnlegen(db, avor, projektId);
    expect(e).toEqual({ ok: false, fehler: "MWST-Satz fehlt: bitte unter Verwaltung › Vorgabewerte erfassen (Administrator)." });
  });

  it("Nummer ab 200000, Empfänger Fachpartner mit seinem Rabatt, Projekt wechselt auf Offerte", async () => {
    await mitMwst();
    const e = await offerteAnlegen(db, avor, projektId);
    if (!e.ok) throw new Error(e.fehler);
    expect(e.wert.nummer).toBe(200000);
    const b = await belegLesen(db, e.wert.id, true);
    expect(b).toMatchObject({ art: "offerte", status: "entwurf", titel: "Balkon Süd", rabattBp: 1250, mwstSatzBp: 810, empfaenger: { name: "Partner AG" } });
    expect((await projektLesen(db, projektId))?.status).toBe("offerte");
    const zweite = await offerteAnlegen(db, avor, projektId);
    expect(zweite.ok && zweite.wert.nummer).toBe(200001);
  });

  it("Positionen aus Artikel (Kalkulationspreis) und frei, Total mit Rabatt, MWST und 5-Rappen-Rundung", async () => {
    await mitMwst();
    const e = await offerteAnlegen(db, avor, projektId);
    if (!e.ok) throw new Error(e.fehler);
    const id = e.wert.id;
    expect(await positionHinzufuegen(db, avor, id, { artikelId, mengeTausendstel: 2500, rabattBp: 1000 })).toEqual({ ok: true, wert: null });
    expect(await positionHinzufuegen(db, avor, id, { text: "Montage pauschal", einheit: "psch", mengeTausendstel: 1000, einzelpreisRappen: 100000 })).toEqual({ ok: true, wert: null });
    const b = await belegLesen(db, id, true);
    expect(b?.positionen.map((p) => [p.pos, p.text, p.einheit, p.betragRappen])).toEqual([[10, "Profil unten", "m", 4162], [20, "Montage pauschal", "psch", 100000]]);
    expect(b?.total).toEqual({ zwischensumme: 104162, rabatt: 13020, anzahlungen: 0, netto: 91142, mwst: 7383, total: 98525, rundung: 0, totalGerundet: 98525 });
    const ohne = await belegLesen(db, id);
    expect(ohne?.total).toBeNull();
    expect(ohne?.positionen[0]?.einzelpreisRappen).toBeNull();
    expect((await belegeZuProjekt(db, projektId, true))[0]?.totalRappen).toBe(98525);
  });

  it("prüft Positionen, Rechte und sperrt abgeschlossene Belege", async () => {
    await mitMwst();
    const e = await offerteAnlegen(db, avor, projektId);
    if (!e.ok) throw new Error(e.fehler);
    const id = e.wert.id;
    expect(await belegAbschliessen(db, avor, id)).toEqual({ ok: false, fehler: "Ein Beleg ohne Positionen kann nicht abgeschlossen werden." });
    expect((await positionHinzufuegen(db, avor, id, { text: "X", einheit: "Stk", mengeTausendstel: 0, einzelpreisRappen: 1 })).ok).toBe(false);
    expect((await positionHinzufuegen(db, avor, id, { text: "", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 1 })).ok).toBe(false);
    expect((await positionHinzufuegen(db, montage, id, { text: "X", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 1 })).ok).toBe(false);
    await positionHinzufuegen(db, avor, id, { text: "X", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 100 });
    await positionHinzufuegen(db, avor, id, { text: "Y", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 100 });
    const y = (await belegLesen(db, id, true))!.positionen[1]!;
    expect(await positionEntfernen(db, avor, id, y.id)).toEqual({ ok: true, wert: null });
    expect(await belegKopfAendern(db, avor, id, { titel: "Balkon Süd, Variante B", rabattBp: 1000 })).toEqual({ ok: true, wert: null });
    expect(await belegAbschliessen(db, avor, id)).toEqual({ ok: true, wert: null });
    const gesperrt = "Beleg ist abgeschlossen und kann nicht mehr geändert werden.";
    expect(await positionHinzufuegen(db, avor, id, { text: "Z", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 1 })).toEqual({ ok: false, fehler: gesperrt });
    expect(await belegKopfAendern(db, avor, id, { titel: "X", rabattBp: 0 })).toEqual({ ok: false, fehler: gesperrt });
    const p = await db.select().from(protokoll).where(eq(protokoll.objektId, id));
    expect(p.map((x) => x.aktion)).toEqual(["beleg_angelegt", "beleg_position_neu", "beleg_position_neu", "beleg_position_entfernt", "beleg_kopf_geaendert", "beleg_abgeschlossen"]);
  });

  it("Artikel ohne Kalkulationspreis am Belegdatum wird abgelehnt", async () => {
    await mitMwst();
    const a = await artikelAnlegen(db, avor, { nummer: "P-2", bezeichnung: "Ohne Preis", einheit: "m" });
    const e = await offerteAnlegen(db, avor, projektId);
    if (!a.ok || !e.ok) throw new Error();
    const r = await positionHinzufuegen(db, avor, e.wert.id, { artikelId: a.wert.id, mengeTausendstel: 1000 });
    expect(r.ok).toBe(false);
  });
});

describe("Folgebelege", () => {
  async function abgeschlosseneOfferte() {
    await mitMwst();
    const o = await offerteAnlegen(db, avor, projektId);
    if (!o.ok) throw new Error(o.fehler);
    await positionHinzufuegen(db, avor, o.wert.id, { artikelId, mengeTausendstel: 2000 });
    await positionHinzufuegen(db, avor, o.wert.id, { text: "Montage", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 50000, rabattBp: 500 });
    return o.wert;
  }

  it("AB nur aus abgeschlossener Offerte, übernimmt Kopf, Rabatt und vereinbarte Preise", async () => {
    const o = await abgeschlosseneOfferte();
    expect(await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung")).toMatchObject({ ok: false });
    await belegAbschliessen(db, avor, o.id);
    // Preisänderung nach der Offerte darf die AB nicht verändern
    await preisSetzen(db, avor, artikelId, "kalkulation", 9999, "2021-01-01");
    const ab = await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung");
    if (!ab.ok) throw new Error(ab.fehler);
    expect(ab.wert.nummer).toBe(o.nummer + 1);
    expect(await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung")).toEqual({ ok: false, fehler: `Aus diesem Beleg gibt es bereits die Auftragsbestätigung ${ab.wert.nummer}.` });
    const offerte = await belegLesen(db, o.id, true);
    const b = await belegLesen(db, ab.wert.id, true);
    expect(b).toMatchObject({ art: "auftragsbestaetigung", status: "entwurf", rabattBp: 1250, vorgaenger: { id: o.id, art: "offerte" } });
    expect(b!.positionen.map((p) => [p.pos, p.text, p.einzelpreisRappen, p.rabattBp])).toEqual([
      [10, "Profil unten", 1850, 0],
      [20, "Montage", 50000, 500],
    ]);
    expect(b!.total).toEqual(offerte!.total);
    expect(offerte!.nachfolger).toMatchObject([{ id: ab.wert.id, art: "auftragsbestaetigung" }]);
    expect(offerte!.folgearten).toEqual(["offerte", "auftragsbestaetigung"]);
  });

  it("abgeschlossene AB setzt das Projekt auf «Auftrag»", async () => {
    const o = await abgeschlosseneOfferte();
    await belegAbschliessen(db, avor, o.id);
    const ab = await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung");
    if (!ab.ok) throw new Error(ab.fehler);
    expect((await projektLesen(db, projektId))!.status).toBe("offerte");
    expect(await belegAbschliessen(db, avor, ab.wert.id)).toEqual({ ok: true, wert: null });
    expect((await projektLesen(db, projektId))!.status).toBe("auftrag");
  });

  it("Offerte als neue Variante; keine AB aus AB; Montage darf nicht", async () => {
    const o = await abgeschlosseneOfferte();
    await belegAbschliessen(db, avor, o.id);
    const v = await folgebelegAnlegen(db, avor, o.id, "offerte");
    if (!v.ok) throw new Error(v.fehler);
    expect(await belegLesen(db, v.wert.id)).toMatchObject({ art: "offerte", status: "entwurf" });
    expect(await folgebelegAnlegen(db, montage, o.id, "auftragsbestaetigung")).toMatchObject({ ok: false });
    const ab = await folgebelegAnlegen(db, avor, o.id, "auftragsbestaetigung");
    if (!ab.ok) throw new Error(ab.fehler);
    await belegAbschliessen(db, avor, ab.wert.id);
    expect(await folgebelegAnlegen(db, avor, ab.wert.id, "auftragsbestaetigung")).toMatchObject({ ok: false });
  });
});

describe("Anzahlung und Schlussrechnung", () => {
  async function abgeschlosseneAb(frist = true) {
    await mitMwst();
    if (frist) await vorgabeSetzen(db, admin, ZAHLUNGSFRIST_SCHLUESSEL, "30", "2020-01-01");
    const o = await offerteAnlegen(db, avor, projektId);
    if (!o.ok) throw new Error(o.fehler);
    // 2 m à 18.50 + Montage 500.00 − 5 % = 37.00 + 475.00 = 512.00; Rabatt Fachpartner 12.5 % = 64.00; Netto 448.00
    await positionHinzufuegen(db, avor, o.wert.id, { artikelId, mengeTausendstel: 2000 });
    await positionHinzufuegen(db, avor, o.wert.id, { text: "Montage", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 50000, rabattBp: 500 });
    await belegAbschliessen(db, avor, o.wert.id);
    const ab = await folgebelegAnlegen(db, avor, o.wert.id, "auftragsbestaetigung");
    if (!ab.ok) throw new Error(ab.fehler);
    await belegAbschliessen(db, avor, ab.wert.id);
    return ab.wert;
  }

  it("Anzahlung in % vom Netto der AB, ohne Belegrabatt", async () => {
    const ab = await abgeschlosseneAb();
    expect(await folgebelegAnlegen(db, avor, ab.id, "vorauszahlung")).toMatchObject({ ok: false });
    const v = await folgebelegAnlegen(db, avor, ab.id, "vorauszahlung", { anzahlungBp: 3000 });
    if (!v.ok) throw new Error(v.fehler);
    const b = await belegLesen(db, v.wert.id, true);
    expect(b).toMatchObject({ art: "vorauszahlung", rabattBp: 0 });
    expect(b!.positionen.map((p) => [p.text, p.einzelpreisRappen])).toEqual([[`Anzahlung 30.00 % gemäss Auftragsbestätigung ${ab.nummer}`, 13440]]);
    // 134.40 + MWST 10.89 = 145.29 → 145.30
    expect(b!.total).toMatchObject({ netto: 13440, mwst: 1089, totalGerundet: 14530 });
  });

  it("Schlussrechnung zieht abgeschlossene Anzahlungen netto ab und setzt das Projekt auf «Abgerechnet»", async () => {
    const ab = await abgeschlosseneAb();
    const v = await folgebelegAnlegen(db, avor, ab.id, "vorauszahlung", { anzahlungBp: 3000 });
    if (!v.ok) throw new Error(v.fehler);
    expect(await folgebelegAnlegen(db, avor, ab.id, "rechnung")).toEqual({ ok: false, fehler: `Anzahlungsrechnung ${v.wert.nummer} ist noch nicht abgeschlossen.` });
    await belegAbschliessen(db, avor, v.wert.id);
    const r = await folgebelegAnlegen(db, avor, ab.id, "rechnung");
    if (!r.ok) throw new Error(r.fehler);
    const b = await belegLesen(db, r.wert.id, true);
    expect(b!.positionen.map((p) => [p.pos, p.einzelpreisRappen, p.anzahlungBelegId])).toEqual([
      [10, 1850, null],
      [20, 50000, null],
      [30, -13440, v.wert.id],
    ]);
    // 512.00 − 64.00 − 134.40 = 313.60; MWST 25.40; Total 339.00
    expect(b!.total).toEqual({ zwischensumme: 51200, rabatt: 6400, anzahlungen: -13440, netto: 31360, mwst: 2540, total: 33900, rundung: 0, totalGerundet: 33900 });
    expect(await folgebelegAnlegen(db, avor, ab.id, "rechnung")).toMatchObject({ ok: false });
    await belegAbschliessen(db, avor, r.wert.id);
    expect((await projektLesen(db, projektId))!.status).toBe("abgerechnet");
  });

  it("ohne Anzahlung direkt Schlussrechnung über die ganze AB", async () => {
    const ab = await abgeschlosseneAb();
    const r = await folgebelegAnlegen(db, avor, ab.id, "rechnung");
    if (!r.ok) throw new Error(r.fehler);
    expect((await belegLesen(db, r.wert.id, true))!.total).toMatchObject({ netto: 44800, anzahlungen: 0 });
  });
});

describe("Zahlungsfrist", () => {
  async function ab() {
    await mitMwst();
    const o = await offerteAnlegen(db, avor, projektId);
    if (!o.ok) throw new Error(o.fehler);
    await positionHinzufuegen(db, avor, o.wert.id, { artikelId, mengeTausendstel: 1000 });
    await belegAbschliessen(db, avor, o.wert.id);
    const a = await folgebelegAnlegen(db, avor, o.wert.id, "auftragsbestaetigung");
    if (!a.ok) throw new Error(a.fehler);
    expect((await belegLesen(db, a.wert.id))!.zahlungsfristTage).toBeNull();
    await belegAbschliessen(db, avor, a.wert.id);
    return a.wert;
  }

  it("ohne allgemeine Frist keine Rechnung (kein stiller Standardwert)", async () => {
    const a = await ab();
    expect(await folgebelegAnlegen(db, avor, a.id, "rechnung")).toEqual({
      ok: false,
      fehler: "Allgemeine Zahlungsfrist fehlt: bitte unter Verwaltung › Vorgabewerte erfassen (Administrator).",
    });
  });

  it("allgemeine Frist, ausser der Fachpartner hat eine eigene", async () => {
    const a = await ab();
    await vorgabeSetzen(db, admin, ZAHLUNGSFRIST_SCHLUESSEL, "30", "2020-01-01");
    const r = await folgebelegAnlegen(db, avor, a.id, "rechnung");
    if (!r.ok) throw new Error(r.fehler);
    const b = await belegLesen(db, r.wert.id);
    expect(b).toMatchObject({ zahlungsfristTage: 30, faellig: faelligAm(b!.datum, 30) });
    // eigene Frist am Fachpartner (Empfänger) gilt vor der allgemeinen
    await db.update(kontakt).set({ zahlungsfristTage: 10 }).where(eq(kontakt.id, b!.empfaengerId));
    const v = await folgebelegAnlegen(db, avor, a.id, "vorauszahlung", { anzahlungBp: 3000 });
    if (!v.ok) throw new Error(v.fehler);
    expect((await belegLesen(db, v.wert.id))!.zahlungsfristTage).toBe(10);
  });

  it("Fälligkeit über Monats- und Jahresende", () => {
    expect(faelligAm("2026-12-16", 30)).toBe("2027-01-15");
    expect(faelligAm("2028-02-20", 10)).toBe("2028-03-01");
  });
});

describe("Kennzahlen Übersicht", () => {
  it("Entwürfe, offene Offerten, im Monat fakturiert", async () => {
    await mitMwst();
    await vorgabeSetzen(db, admin, ZAHLUNGSFRIST_SCHLUESSEL, "30", "2020-01-01");
    const o = await offerteAnlegen(db, avor, projektId);
    if (!o.ok) throw new Error(o.fehler);
    await positionHinzufuegen(db, avor, o.wert.id, { text: "System", einheit: "Stk", mengeTausendstel: 1000, einzelpreisRappen: 100000 });
    const heute = (await belegLesen(db, o.wert.id))!.datum;
    expect(await belegKennzahlen(db, heute)).toMatchObject({ entwuerfe: 1, offeneOfferten: { anzahl: 0 }, fakturiertMonat: { anzahl: 0 } });
    await belegAbschliessen(db, avor, o.wert.id);
    // 1000.00 − 12.5 % = 875.00 + 8.1 % = 945.875 → 945.90
    expect(await belegKennzahlen(db, heute)).toMatchObject({ entwuerfe: 0, offeneOfferten: { anzahl: 1, summeRappen: 94590 } });
    const ab = await folgebelegAnlegen(db, avor, o.wert.id, "auftragsbestaetigung");
    if (!ab.ok) throw new Error(ab.fehler);
    await belegAbschliessen(db, avor, ab.wert.id);
    const r = await folgebelegAnlegen(db, avor, ab.wert.id, "rechnung");
    if (!r.ok) throw new Error(r.fehler);
    await belegAbschliessen(db, avor, r.wert.id);
    const k = await belegKennzahlen(db, heute);
    expect(k).toMatchObject({ offeneOfferten: { anzahl: 0 }, fakturiertMonat: { anzahl: 1, summeRappen: 94590 } });
    expect(k.letzte).toHaveLength(3);
  });
});
