import { CI40_VERSCHLUSS_EINKAUF, COVER_VORGABEN } from "@sio/cover";
import { coverAuswahl, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "../material/artikel";
import { vorgabenEinspielen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { anlageSpeichern } from "./anlage";
import { verschlussEinkaufSpeichern } from "./auswahl";
import { coverTeilSetzen, systemSpeichern } from "./produktstamm";
import { verschlussTeileDerAnlagen, verschlussbestellungAnlegen, verschlussbestellungLesen, verschlussbestellungStatusSetzen, verschlussbestellungenListe } from "./verschlussbestellung";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const vorlage = (kurz: string) => CI40_VERSCHLUSS_EINKAUF.find((x) => x.kurz === kurz)!.einkauf;

describe("COVER-Bestellung Seil und Drehgriff", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  let anlageId = "";
  let lieferant = "";
  let seil = "";
  let drehgriff = "";
  let basis: Parameters<typeof anlageSpeichern>[2];

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    ok(await vorgabenEinspielen(db, { id: "admin", rollen: ["administrator"] }, COVER_VORGABEN, "2026-01-01"));
    const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
    const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
    lieferant = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Beschlag AG", rollen: ["lieferant"] })).id;
    const projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Terrasse", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
    const glas = ok(await artikelAnlegen(db, avor, { nummer: "GL-10", bezeichnung: "ESG 10 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    const grp = ok(await artikelAnlegen(db, avor, { nummer: "GRP-1", bezeichnung: "Glasleiste", einheit: "m", lagerlaengeMm: 6000 })).id;
    const lp = ok(await artikelAnlegen(db, avor, { nummer: "LP", bezeichnung: "Laufprofil", einheit: "m", lagerlaengeMm: 6000 })).id;
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 100 }));
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", {}));
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", {}));
    const systemId = ok(await systemSpeichern(db, avor, { name: "COVER", glasleisteId: grp, laufprofilUntenId: lp, laufprofilObenId: lp, glastypIds: [glas], aktiv: true })).id;
    const [s, d] = await db.insert(coverAuswahl).values([{ kategorie: "verschluss", bezeichnung: "Typ b Seil" }, { kategorie: "verschluss", bezeichnung: "Typ e Drehgriff" }]).returning();
    seil = s!.id;
    drehgriff = d!.id;
    ok(await verschlussEinkaufSpeichern(db, avor, seil, vorlage("b")));
    ok(await verschlussEinkaufSpeichern(db, avor, drehgriff, vorlage("e")));
    // 2 Seiten wie R2: Seite 1 Flügel mit Seil, Seite 2 Flügel mit Drehgriff
    const seite = (verschluss: string, bewegung: string) => ({
      laenge: 63870, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl",
      paneele: [{ bewegung, fixBreite: null, fluegel: true, oeffnet: "innen", verschluss, griffX: 600, griffZ: 10000 }, ...Array(8).fill(fest)],
    });
    basis = { projektId, bezeichnung: "Anlage 1", systemId, glastypId: glas, oberflaeche: "", bemerkung: "", eingabe: { hoehe: 22460, seiten: [{ ...seite(seil, "links"), winkelNaechste: 900 }, seite(drehgriff, "rechts")] } };
    anlageId = ok(await anlageSpeichern(db, avor, basis)).id;
  });

  it("Seillänge aus Glashöhe, Drehgriff je Richtung, bestellt nur einmal", async () => {
    const g = await verschlussTeileDerAnlagen(db, [anlageId]);
    if (!g.ok) throw new Error(g.fehlt);
    const [a] = g.anlagen;
    expect(a!.offen).toEqual([]);
    expect(a!.teile.map((t) => [t.gruppe, t.laenge])).toEqual([["seil", 22030 - 340], ["drehgriff", null]]);

    expect((await verschlussbestellungAnlegen(db, ws, { lieferantId: lieferant, gruppe: "seil", anlageIds: [anlageId], liefertermin: null, bemerkung: null })).ok).toBe(false);
    const b = ok(await verschlussbestellungAnlegen(db, avor, { lieferantId: lieferant, gruppe: "seil", anlageIds: [anlageId], liefertermin: "2027-01-15", bemerkung: null }));
    expect(b.teile).toBe(1);
    expect((await verschlussbestellungAnlegen(db, avor, { lieferantId: lieferant, gruppe: "seil", anlageIds: [anlageId], liefertermin: null, bemerkung: null })).ok).toBe(false);
    const dg = ok(await verschlussbestellungAnlegen(db, avor, { lieferantId: lieferant, gruppe: "drehgriff", anlageIds: [anlageId], liefertermin: null, bemerkung: null }));
    expect(dg.teile).toBe(1);

    const d = (await verschlussbestellungLesen(db, b.id))!;
    expect(d).toMatchObject({ gruppe: "seil", lieferant: "Beschlag AG", teile: 1, status: "entwurf" });
    expect(d.positionen).toEqual([expect.objectContaining({ pos: 1, gruppe: "seil", laenge: 21690, stueck: "einteilig", menge: 1, verschluss: "Typ b Seil" })]);
    expect((await verschlussbestellungLesen(db, dg.id))!.positionen[0]).toMatchObject({ gruppe: "drehgriff", bewegung: "rechts", menge: 1 });
    expect((await verschlussbestellungenListe(db)).map((x) => x.teile)).toEqual([1, 1]);

    expect((await verschlussbestellungStatusSetzen(db, avor, b.id, "erledigt")).ok).toBe(false);
    ok(await verschlussbestellungStatusSetzen(db, avor, b.id, "bestellt"));
    ok(await verschlussbestellungStatusSetzen(db, avor, b.id, "storniert"));
    expect(ok(await verschlussbestellungAnlegen(db, avor, { lieferantId: lieferant, gruppe: "seil", anlageIds: [anlageId], liefertermin: null, bemerkung: null })).teile).toBe(1);
  });

  it("weist Anlage ohne Griffhöhe ab", async () => {
    const e = basis.eingabe as { seiten: { paneele: Record<string, unknown>[] }[] };
    e.seiten[0]!.paneele[0] = { ...e.seiten[0]!.paneele[0], griffZ: null };
    ok(await verschlussEinkaufSpeichern(db, avor, seil, vorlage("c")));
    ok(await anlageSpeichern(db, avor, { ...basis, id: anlageId }));
    const r = await verschlussbestellungAnlegen(db, avor, { lieferantId: lieferant, gruppe: "seil", anlageIds: [anlageId], liefertermin: null, bemerkung: null });
    expect(r.ok).toBe(false);
  });
});
