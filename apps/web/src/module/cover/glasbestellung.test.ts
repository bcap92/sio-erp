import { CI40_VERSCHLUSS_VORLAGEN, COVER_VORGABEN } from "@sio/cover";
import { coverAuswahl, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "../material/artikel";
import { vorgabenEinspielen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { anlageSpeichern } from "./anlage";
import { verschlussBearbeitungenSpeichern } from "./auswahl";
import { ci40BearbeitungsartenUebernehmen } from "./bearbeitungsarten";
import { glasDerAnlagen, glasbestellungAnlegen, glasbestellungLesen, glasbestellungStatusSetzen, glasbestellungenListe } from "./glasbestellung";
import { coverTeilSetzen, systemSpeichern } from "./produktstamm";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };

describe("COVER-Glasbestellung", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  let anlageId = "";
  let lieferant = "";
  let verschluss = "";
  let basis: Parameters<typeof anlageSpeichern>[2];

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    ok(await vorgabenEinspielen(db, { id: "admin", rollen: ["administrator"] }, COVER_VORGABEN, "2026-01-01"));
    ok(await ci40BearbeitungsartenUebernehmen(db, avor));
    const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
    const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
    lieferant = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Glas AG", rollen: ["lieferant"] })).id;
    const projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Terrasse", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
    const glas = ok(await artikelAnlegen(db, avor, { nummer: "GL-10", bezeichnung: "ESG 10 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    const grp = ok(await artikelAnlegen(db, avor, { nummer: "GRP-1", bezeichnung: "Glasleiste", einheit: "m", lagerlaengeMm: 6000 })).id;
    const lp = ok(await artikelAnlegen(db, avor, { nummer: "LP", bezeichnung: "Laufprofil", einheit: "m", lagerlaengeMm: 6000 })).id;
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 100 }));
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", {}));
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", {}));
    const systemId = ok(await systemSpeichern(db, avor, { name: "COVER", glasleisteId: grp, laufprofilUntenId: lp, laufprofilObenId: lp, glastypIds: [glas], aktiv: true })).id;
    const [v] = await db.insert(coverAuswahl).values({ kategorie: "verschluss", bezeichnung: "ARCOS" }).returning();
    verschluss = v!.id;
    ok(await verschlussBearbeitungenSpeichern(db, avor, verschluss, CI40_VERSCHLUSS_VORLAGEN.find((x) => x.ci40Id === 2)!.bearbeitungen));
    // wie R2 V1: 9 Paneele, Flügel links schiebend mit ARCOS
    basis = {
      projektId,
      bezeichnung: "Anlage 1",
      systemId,
      glastypId: glas,
      oberflaeche: "",
      bemerkung: "",
      eingabe: {
        hoehe: 22460,
        seiten: [
          {
            laenge: 63870, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl",
            paneele: [{ bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen", verschluss, griffX: 600, griffZ: 10000 }, ...Array(8).fill(fest)],
          },
        ],
      },
    };
    anlageId = ok(await anlageSpeichern(db, avor, basis)).id;
  });

  it("rechnet Scheiben, bestellt nur einmal, Stornieren gibt sie frei", async () => {
    const g = await glasDerAnlagen(db, [anlageId]);
    if (!g.ok) throw new Error(g.fehlt);
    const [a] = g.anlagen;
    expect(a!.offen).toEqual([]);
    expect(a!.scheiben).toHaveLength(9);
    expect(a!.scheiben.every((s) => s.breite === 7070 && s.hoehe === 22030)).toBe(true);
    expect(a!.scheiben[0]!.bohrungen.length + a!.scheiben[1]!.bohrungen.length).toBeGreaterThan(0);

    expect((await glasbestellungAnlegen(db, ws, { lieferantId: lieferant, anlageIds: [anlageId], liefertermin: null, bemerkung: null })).ok).toBe(false);
    const b = ok(await glasbestellungAnlegen(db, avor, { lieferantId: lieferant, anlageIds: [anlageId], liefertermin: "2027-01-15", bemerkung: "Heat Soak" }));
    expect(b.scheiben).toBe(9);
    expect(await glasbestellungAnlegen(db, avor, { lieferantId: lieferant, anlageIds: [anlageId], liefertermin: null, bemerkung: null })).toEqual({ ok: false, fehler: "Alle Scheiben dieser Anlagen sind schon bestellt." });

    const d = (await glasbestellungLesen(db, b.id))!;
    expect(d).toMatchObject({ lieferant: "Glas AG", scheiben: 9, status: "entwurf", liefertermin: "2027-01-15" });
    expect(d.positionen[0]).toMatchObject({ pos: 1, breite: 7070, hoehe: 22030, glastyp: "GL-10 ESG 10 mm", glasstaerke: 100, bohrungen: [] });
    expect(d.positionen.reduce((s, p) => s + p.scheiben.length, 0)).toBe(9);
    expect((await glasbestellungenListe(db))[0]).toMatchObject({ nummer: b.nummer, scheiben: 9, lieferant: "Glas AG" });

    expect((await glasbestellungStatusSetzen(db, avor, b.id, "erledigt")).ok).toBe(false);
    ok(await glasbestellungStatusSetzen(db, avor, b.id, "bestellt"));
    ok(await glasbestellungStatusSetzen(db, avor, b.id, "storniert"));
    expect(ok(await glasbestellungAnlegen(db, avor, { lieferantId: lieferant, anlageIds: [anlageId], liefertermin: null, bemerkung: null })).scheiben).toBe(9);
  });

  it("weist Anlagen mit offenen Punkten ab (Griffposition fehlt)", async () => {
    const [v] = await db.insert(coverAuswahl).values({ kategorie: "verschluss", bezeichnung: "Drehgriff" }).returning();
    ok(await verschlussBearbeitungenSpeichern(db, avor, v!.id, [{ nummer: CI40_VERSCHLUSS_VORLAGEN.flatMap((x) => x.bearbeitungen)[0]!.nummer, x: "griff", xMass: null, z: "griff", zweiterFluegel: false }]));
    const e = basis.eingabe as { seiten: { paneele: Record<string, unknown>[] }[] };
    e.seiten[0]!.paneele[0] = { ...e.seiten[0]!.paneele[0], verschluss: v!.id, griffX: null, griffZ: null };
    ok(await anlageSpeichern(db, avor, { ...basis, id: anlageId }));
    const r = await glasbestellungAnlegen(db, avor, { lieferantId: lieferant, anlageIds: [anlageId], liefertermin: null, bemerkung: null });
    expect(r).toMatchObject({ ok: false, fehler: expect.stringMatching(/Griff X\/Z fehlt/) });
  });
});
