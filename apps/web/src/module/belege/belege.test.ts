import { protokoll, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen, preisSetzen } from "../material/artikel";
import { vorgabeSetzen } from "../material/vorgaben";
import { projektAnlegen, projektLesen } from "../projekte/projekte";
import { belegAbschliessen, belegeZuProjekt, belegKopfAendern, belegLesen, MWST_SCHLUESSEL, offerteAnlegen, positionEntfernen, positionHinzufuegen } from "./belege";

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
    expect(b?.total).toEqual({ zwischensumme: 104162, rabatt: 13020, netto: 91142, mwst: 7383, total: 98525, rundung: 0, totalGerundet: 98525 });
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
