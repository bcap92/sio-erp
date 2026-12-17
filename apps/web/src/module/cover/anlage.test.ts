import { COVER_VORGABEN } from "@sio/cover";
import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "../material/artikel";
import { projektAnlegen } from "../projekte/projekte";
import { vorgabenEinspielen } from "../material/vorgaben";
import { anlageLesen, anlageLoeschen, anlageSpeichern, anlagenZuProjekt, systemeFuerAnlage } from "./anlage";
import { coverTeilSetzen, systemSpeichern } from "./produktstamm";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

const paneel = (bewegung: "fest" | "links" | "rechts") => ({ bewegung, fixBreite: null, fluegel: false, oeffnet: null });
const eingabe = {
  hoehe: 22000,
  seiten: [
    { laenge: 15000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [paneel("fest"), paneel("links")] },
    { laenge: 16000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [paneel("rechts"), { bewegung: "rechts", fixBreite: null, fluegel: true, oeffnet: "innen" }] },
  ],
};

describe("COVER-Anlage", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  let projektId = "";
  let systemId = "";
  let glas = "";
  let glasFremd = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    ok(await vorgabenEinspielen(db, { id: "admin", rollen: ["administrator"] }, COVER_VORGABEN, "2026-01-01"));
    const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
    const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
    projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Wintergarten", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
    glas = ok(await artikelAnlegen(db, avor, { nummer: "GL-8", bezeichnung: "ESG 8 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    glasFremd = ok(await artikelAnlegen(db, avor, { nummer: "GL-10", bezeichnung: "VSG 10 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    const grp = ok(await artikelAnlegen(db, avor, { nummer: "GRP-1", bezeichnung: "Glasleiste", einheit: "m", lagerlaengeMm: 6000 })).id;
    const lp = ok(await artikelAnlegen(db, avor, { nummer: "LP", bezeichnung: "Laufprofil", einheit: "m", lagerlaengeMm: 6000 })).id;
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", {}));
    ok(await coverTeilSetzen(db, avor, glasFremd, "glastyp", {}));
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", {}));
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", {}));
    systemId = ok(await systemSpeichern(db, avor, { name: "COVER", glasleisteId: grp, laufprofilUntenId: lp, laufprofilObenId: lp, glastypIds: [glas], aktiv: true })).id;
  });

  const basis = () => ({ projektId, bezeichnung: "Wintergarten Süd", systemId, glastypId: glas, oberflaeche: "RAL 7016", bemerkung: "", eingabe });

  it("speichert, liest und ändert eine Anlage", async () => {
    expect((await systemeFuerAnlage(db)).map((s) => [s.name, s.glastypen.map((g) => g.text)])).toEqual([["COVER", ["GL-8 ESG 8 mm"]]]);
    const { id } = ok(await anlageSpeichern(db, avor, basis()));
    const a = await anlageLesen(db, id);
    expect(a?.systemName).toBe("COVER");
    expect(a?.glastyp).toBe("GL-8 ESG 8 mm");
    expect(a?.eingabe).toEqual(eingabe);
    expect(a?.kurztext).toBe("2 Seiten, 4 Paneele, 1 Öffnungsflügel");
    ok(await anlageSpeichern(db, avor, { ...basis(), id, bezeichnung: "Wintergarten Nord" }));
    expect((await anlagenZuProjekt(db, projektId)).map((x) => x.bezeichnung)).toEqual(["Wintergarten Nord"]);
  });

  it("prüft Recht, Glastyp des Systems und Eingaben", async () => {
    expect(await anlageSpeichern(db, ws, basis())).toEqual({ ok: false, fehler: "Keine Berechtigung für COVER-Anlagen." });
    expect(await anlageSpeichern(db, avor, { ...basis(), glastypId: glasFremd })).toEqual({ ok: false, fehler: "Dieser Glastyp ist im gewählten System nicht erlaubt." });
    expect(await anlageSpeichern(db, avor, { ...basis(), bezeichnung: " " })).toMatchObject({ ok: false });
    const r = await anlageSpeichern(db, avor, { ...basis(), eingabe: { ...eingabe, hoehe: 0 } });
    expect(r).toEqual({ ok: false, fehler: "Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle)." });
    const breit = { ...eingabe, seiten: [{ ...eingabe.seiten[1]!, laenge: 30000 }] };
    expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: breit })).toEqual({
      ok: false,
      fehler: "Seite 1: Paneele wären 1499.9 mm breit, höchstens 800 mm. Mehr Paneele eingeben oder automatisch aufteilen.",
    });
    expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: "kaputt" })).toEqual({ ok: false, fehler: "Eingabe der Seiten ist unvollständig." });
  });

  it("löscht nur mit Recht", async () => {
    const { id } = ok(await anlageSpeichern(db, avor, basis()));
    expect((await anlageLoeschen(db, ws, id)).ok).toBe(false);
    ok(await anlageLoeschen(db, avor, id));
    expect(await anlagenZuProjekt(db, projektId)).toEqual([]);
  });
});
