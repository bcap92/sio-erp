import { COVER_VORGABEN } from "@sio/cover";
import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { belegLesen, MWST_SCHLUESSEL } from "../belege/belege";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, preisSetzen } from "../material/artikel";
import { vorgabenEinspielen, vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen } from "../projekte/projekte";
import { anlageSpeichern } from "./anlage";
import { coverTeilSetzen, systemSpeichern } from "./produktstamm";
import { anlageVorkalkulation, vorkalkulationInOfferte } from "./vorkalkulation";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };

describe("COVER-Vorkalkulation", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  const admin = { id: "admin", rollen: ["administrator"] as const };
  let anlageId = "";
  let glas = "";
  let grp = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws", "admin"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    ok(await vorgabenEinspielen(db, admin, COVER_VORGABEN, "2026-01-01"));
    ok(await vorgabeSetzen(db, admin, MWST_SCHLUESSEL, "8.1", "2020-01-01"));
    const ek = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Kunde AG", rollen: ["endkunde"] }));
    const fp = ok(await kontaktAnlegen(db, avor, { art: "firma", name: "Partner AG", rollen: ["fachpartner"] }));
    const projektId = ok(await projektAnlegen(db, avor, { bezeichnung: "Terrasse", kontakte: { endkunde: ek.id, besteller: fp.id } })).id;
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

  it("Mengen × Kalkulationspreis, unvollständig ohne Preis, dann in die Offerte", async () => {
    const k = (await anlageVorkalkulation(db, anlageId))!;
    const z = Object.fromEntries(k.zeilen.map((x) => [x.was, x]));
    expect(z["Glas"]).toMatchObject({ menge: 14018, preis: 10000, betrag: 140180 }); // 9 × 0.707 × 2.203 m²
    expect(z["Laufprofil unten"]).toMatchObject({ menge: 6387, betrag: 31935 });
    expect(k.total).toBeNull();
    expect(k.offen).toEqual([expect.stringMatching(/^GRP-1 Glasleiste: kein Kalkulationspreis/)]);
    expect((await vorkalkulationInOfferte(db, avor, anlageId)).ok).toBe(false);

    ok(await preisSetzen(db, avor, grp, "kalkulation", 2000, "2026-01-01"));
    const k2 = (await anlageVorkalkulation(db, anlageId))!;
    expect(k2.total).toBe(k2.zeilen.reduce((s, x) => s + x.betrag!, 0));
    expect((await vorkalkulationInOfferte(db, ws, anlageId)).ok).toBe(false);
    const o = ok(await vorkalkulationInOfferte(db, avor, anlageId));
    expect(o.neu).toBe(true);
    const b = (await belegLesen(db, o.belegId, true))!;
    expect(b.positionen).toEqual([expect.objectContaining({ mengeTausendstel: 1000, einheit: "Stk", einzelpreisRappen: k2.total })]);
    expect(ok(await vorkalkulationInOfferte(db, avor, anlageId))).toMatchObject({ belegId: o.belegId, neu: false });
  });
});
