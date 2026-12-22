import { COVER_VORGABEN } from "@sio/cover";
import { artikel, user, type Db } from "@sio/db";
import { eq } from "drizzle-orm";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { MWST_SCHLUESSEL } from "../belege/belege";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, preisSetzen } from "../material/artikel";
import { vorgabenEinspielen, vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { anlageLesen, anlageSpeichern } from "./anlage";
import { coverTeilSetzen, systemSpeichern } from "./produktstamm";
import { anlageFertigung } from "./fertigung";
import { fertigungPdf } from "./fertigung-pdf";
import { klebeanlageDatei } from "./klebeanlage";
import { ci40BearbeitungsartenUebernehmen } from "./bearbeitungsarten";
import { emmegiDatei } from "./emmegi";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };

describe("COVER-Fertigung (Profil- und Sägeliste)", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  const admin = { id: "admin", rollen: ["administrator"] as const };
  let anlageId = "";
  let glas = "";
  let grp = "";
  let projektId = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    ok(await vorgabenEinspielen(db, admin, COVER_VORGABEN, "2026-01-01"));
    ok(await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01"));
    const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
    const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
    projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Terrasse", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
    glas = ok(await artikelAnlegen(db, avor, { nummer: "GL-10", bezeichnung: "ESG 10 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    grp = ok(await artikelAnlegen(db, avor, { nummer: "GRP-1", bezeichnung: "Glasleiste", einheit: "m", lagerlaengeMm: 6000 })).id;
    const lp = ok(await artikelAnlegen(db, avor, { nummer: "LP", bezeichnung: "Laufprofil", einheit: "m", lagerlaengeMm: 6000 })).id;
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 100 }));
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", {}));
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", { breite: 500, hoehe: 300 }));
    ok(await preisSetzen(db, avor, glas, "kalkulation", 10000, "2026-01-01"));
    ok(await preisSetzen(db, avor, lp, "kalkulation", 5000, "2026-01-01"));
    const systemId = ok(await systemSpeichern(db, avor, { name: "COVER", glasleisteId: grp, laufprofilUntenId: lp, laufprofilObenId: lp, glastypIds: [glas], aktiv: true })).id;
    anlageId = ok(
      await anlageSpeichern(db, avor, {
        projektId, bezeichnung: "Anlage 1", systemId, glastypId: glas, oberflaeche: "", bemerkung: "",
        eingabe: { hoehe: 22460, seiten: [{ laenge: 63870, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: Array(9).fill(fest) }] },
      }),
    ).id;
  });

  it("Profilliste mit Bearbeitungen, Sägeliste mit Lagerlänge, PDF", async () => {
    const f = (await anlageFertigung(db, anlageId))!;
    expect(f.stuecke.filter((s) => s.art !== "grp").map((s) => [s.name, s.aussen])).toEqual([["S1 LO", 63870], ["S1 LU", 63870]]);
    expect(f.stuecke.filter((s) => s.art === "grp")).toHaveLength(9);
    expect(f.offen).toEqual(expect.arrayContaining(["Laufprofil oben: S1 LO länger als die Stange 6000 mm – Teillängen erfassen."]));
    const grp = f.listen.find((l) => l.art === "grp")!;
    expect(grp.stange).toBe(6000);
    expect(grp.stangen!.reduce((s, x) => s + x.teile.length, 0)).toBe(18);
    const pdf = await fertigungPdf(f, "22.12.26, 14:00");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("Glas-XML für die Klebeanlage: Kopf aus dem Projekt, 9 Scheiben, Rollen als offen gemeldet", async () => {
    const d = (await klebeanlageDatei(db, projektId))!;
    expect(d.scheiben).toBe(9);
    expect(d.xml).toContain("<customerName>Kunde AG</customerName>");
    expect(d.xml).toContain("<glassThick>10</glassThick><width>");
    expect(d.xml).toContain("<glassType>ESG 10 mm</glassType>");
    expect(d.xml).toContain("<profile>Glasleiste</profile>");
    expect(d.dateiname).toMatch(/_Terrasse\.xml$/);
    expect(d.offen).toEqual(expect.arrayContaining(["Anlage 1: Glas noch nicht bestellt, Lieferant bleibt leer."]));
    expect(await klebeanlageDatei(db, projektId, ["00000000-0000-0000-0000-000000000000"])).toBeNull();
  });

  it("Emmegi-Job: fehlende Profildaten gemeldet; mit Kurzname, Profilnummer und Bearbeitungsstamm je Stück S/P-Zeilen und Makros", async () => {
    const a = (await anlageLesen(db, anlageId))!;
    ok(await anlageSpeichern(db, avor, { id: anlageId, projektId, bezeichnung: "Anlage 1", systemId: a.systemId, glastypId: glas, oberflaeche: "", bemerkung: "", eingabe: { ...a.eingabe, seiten: a.eingabe.seiten.map((x) => ({ ...x, paneele: x.paneele.map((q) => ({ ...q, bewegung: "rechts" as const })) })), ausfuehrung: { ...a.eingabe.ausfuehrung, montageloecherOben: true, montageloecherUnten: true } } }));
    const leer = (await emmegiDatei(db, projektId))!;
    expect(leer.offen).toEqual(expect.arrayContaining(["Laufprofil LP: Emmegi-Profilnummer, Kurzname fehlt im Produktstamm."]));
    const [lp] = await db.select().from(artikel).where(eq(artikel.nummer, "LP"));
    ok(await coverTeilSetzen(db, avor, lp!.id, "laufprofil", { breite: 500, hoehe: 300, emmegi_profil: 100009 }, "LPX"));
    ok(await ci40BearbeitungsartenUebernehmen(db, avor));
    const d = (await emmegiDatei(db, projektId))!;
    expect(d.dateiname).toMatch(/^[0-9]{4}-[0-9]{4}-00_Emmegi\.txt$/);
    expect(d.text.startsWith(";Datei für JOB erzeugt von SIO ERP\r\nC;Bearbeitungen;\r\n")).toBe(true);
    expect(d.text).toMatch(/S;CI;100009A;;LPX;30;50;/);
    expect(d.text).toMatch(/P;0[0-9]{6}01001;1;6387;90;90;/);
    expect(d.text).toContain("M;LP - MoLo");
    expect(d.offen).toEqual(expect.arrayContaining(["Anlage 1: Oberfläche der Laufprofile fehlt."]));
  });
});
