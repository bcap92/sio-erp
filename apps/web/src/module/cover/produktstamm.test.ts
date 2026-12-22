import { user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { artikelAnlegen } from "../material/artikel";
import { ci40TeileUebernehmen, coverTeilLesen, coverTeilSetzen, systeme, systemSpeichern, teileDerArt } from "./produktstamm";
import { CI40_TEILE } from "@sio/cover";
import { artikel } from "@sio/db";
import { eq } from "drizzle-orm";

function ok<T>(e: { ok: true; wert: T } | { ok: false; fehler: string }): T {
  if (!e.ok) throw new Error(e.fehler);
  return e.wert;
}

describe("COVER-Produktstamm", () => {
  let db: Db;
  const avor = { id: "avor", rollen: ["auftragsabwicklung"] as const };
  const ws = { id: "ws", rollen: ["werkstatt"] as const };
  let glas = "";
  let grp = "";
  let lpU = "";
  let lpO = "";

  beforeEach(async () => {
    db = await testDatenbank();
    for (const id of ["avor", "ws"]) await db.insert(user).values({ id, name: `Person ${id}`, email: `${id}@beispiel.ch` });
    glas = ok(await artikelAnlegen(db, avor, { nummer: "GL-8", bezeichnung: "ESG 8 mm", einheit: "m²", beschaffung: "auftragsbezogen" })).id;
    grp = ok(await artikelAnlegen(db, avor, { nummer: "GRP-1", bezeichnung: "Glasleiste", einheit: "m", lagerlaengeMm: 6000 })).id;
    lpU = ok(await artikelAnlegen(db, avor, { nummer: "LP-U", bezeichnung: "Laufprofil unten", einheit: "m", lagerlaengeMm: 6000 })).id;
    lpO = ok(await artikelAnlegen(db, avor, { nummer: "LP-O", bezeichnung: "Laufprofil oben", einheit: "m", lagerlaengeMm: 6000 })).id;
  });

  it("Eigenschaften nur aus dem Katalog, nur mit Materialrecht", async () => {
    expect((await coverTeilSetzen(db, ws, glas, "glastyp", { glasstaerke: 80 })).ok).toBe(false);
    expect((await coverTeilSetzen(db, avor, glas, "glastyp", { breite: 80 })).ok).toBe(false);
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 80, randabstand: 259 }));
    expect(await coverTeilLesen(db, glas)).toEqual({ art: "glastyp", eigenschaften: { glasstaerke: 80, randabstand: 259 }, kurzname: null });
    expect((await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 80 }, "GL8")).ok).toBe(false); // Kurzname nur bei Laufprofilen
    ok(await coverTeilSetzen(db, avor, lpU, "laufprofil", { emmegi_profil: 100003 }, " LPB2 "));
    expect(await coverTeilLesen(db, lpU)).toEqual({ art: "laufprofil", eigenschaften: { emmegi_profil: 100003 }, kurzname: "LPB2" });
    expect((await coverTeilSetzen(db, avor, lpU, "laufprofil", {}, "LP B2")).ok).toBe(false);
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", { breite: 300 }));
    expect((await teileDerArt(db, "glastyp")).map((t) => t.nummer)).toEqual(["GL-8"]);
  });

  it("System braucht passende Teile; verwendete Teile behalten ihre Art", async () => {
    ok(await coverTeilSetzen(db, avor, glas, "glastyp", { glasstaerke: 80 }));
    ok(await coverTeilSetzen(db, avor, grp, "glasleiste", {}));
    ok(await coverTeilSetzen(db, avor, lpU, "laufprofil", {}));
    ok(await coverTeilSetzen(db, avor, lpO, "laufprofil", {}));
    const e = { name: "COVER", glasleisteId: grp, laufprofilUntenId: lpU, laufprofilObenId: lpO, glastypIds: [glas], aktiv: true };
    expect((await systemSpeichern(db, avor, { ...e, glasleisteId: lpU })).ok).toBe(false);
    expect((await systemSpeichern(db, avor, { ...e, glastypIds: [] })).ok).toBe(false);
    const { id } = ok(await systemSpeichern(db, avor, e));
    expect((await systemSpeichern(db, avor, e)).ok).toBe(false); // Name doppelt
    ok(await systemSpeichern(db, avor, { ...e, id, name: "COVER 2.0" }));
    const [s] = await systeme(db);
    expect(s!.name).toBe("COVER 2.0");
    expect(s!.glastypen.map((g) => g.nummer)).toEqual(["GL-8"]);
    expect((await coverTeilSetzen(db, avor, lpU, null, {})).ok).toBe(false);
    expect((await coverTeilSetzen(db, avor, grp, "laufprofil", {})).ok).toBe(false);
  });

  it("Ci40-Teile übernehmen: legt fehlende Artikel an, lässt Bestehendes unverändert, mehrfach möglich", async () => {
    expect((await ci40TeileUebernehmen(db, ws)).ok).toBe(false);
    // bestehender Artikel mit gleicher Nummer, ohne COVER-Eigenschaften
    const lp = ok(await artikelAnlegen(db, avor, { nummer: "100003", bezeichnung: "LPB2 eigene Bezeichnung", einheit: "m", lagerlaengeMm: 6000 })).id;
    const r = ok(await ci40TeileUebernehmen(db, avor));
    expect(r.ergaenzt).toEqual(["100003"]);
    expect(r.angelegt.length).toBe(CI40_TEILE.length - 1);
    const [a] = await db.select().from(artikel).where(eq(artikel.id, lp));
    expect(a).toMatchObject({ bezeichnung: "LPB2 eigene Bezeichnung", lagerlaengeMm: 6000 });
    expect((await coverTeilLesen(db, lp))?.eigenschaften).toMatchObject({ breite: 410, hoehe: 580 });
    const [glas10] = await db.select().from(artikel).where(eq(artikel.bezeichnung, "Klarglas 10 mm"));
    expect(glas10).toMatchObject({ einheit: "m²", beschaffung: "auftragsbezogen" });
    expect((await teileDerArt(db, "glasleiste")).map((t) => t.nummer)).toEqual(["40860-8", "40860-10"]);
    // zweiter Lauf ändert nichts
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", { breite: 411 }));
    const r2 = ok(await ci40TeileUebernehmen(db, avor));
    expect(r2.angelegt).toEqual([]);
    expect(r2.unveraendert.length).toBe(CI40_TEILE.length);
    expect((await coverTeilLesen(db, lp))?.eigenschaften).toEqual({ breite: 411 });
    // Laufprofil ohne Kurzname (vor dem Emmegi-Job angelegt): Kurzname und Emmegi-Profilnummer werden ergänzt
    ok(await coverTeilSetzen(db, avor, lp, "laufprofil", { breite: 411 }, null));
    const r3 = ok(await ci40TeileUebernehmen(db, avor));
    expect(r3.ergaenzt).toEqual(["100003"]);
    expect(await coverTeilLesen(db, lp)).toEqual({ art: "laufprofil", eigenschaften: { breite: 411, emmegi_profil: 100003 }, kurzname: "LPB2" });
  });
});
