import { AUSWAHL_KATEGORIEN, COVER_VORGABEN, anlageAusJson, leereAusfuehrung } from "@sio/cover";
import { coverAuswahlKategorieEnum, user, type Db } from "@sio/db";
import { testDatenbank } from "@sio/db/test";
import { beforeEach, describe, expect, it } from "vitest";
import { kontaktAnlegen } from "../kontakte/kontakte";
import { artikelAnlegen } from "../material/artikel";
import { projektAnlegen } from "../projekte/projekte";
import { vorgabenEinspielen } from "../material/vorgaben";
import { anlageKopieren, anlageLesen, anlageLoeschen, anlageSpeichern, anlagenZuProjekt, systemeFuerAnlage, zusatzArtikelTexte } from "./anlage";
import { auswahlFuerAnlage, auswahlListe, auswahlSpeichern, auswahlTexte, entwaesserungMitWasserschlitzen } from "./auswahl";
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
    expect(a?.eingabe).toEqual({ ...eingabe, ausfuehrung: leereAusfuehrung() }); // ohne Ausführung gespeichert (wie vor 17.12.2026)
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
      fehler: "Seite 1: Paneele wären 1496.4 mm breit, höchstens 800 mm. Mehr Paneele eingeben oder automatisch aufteilen.",
    });
    expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: "kaputt" })).toEqual({ ok: false, fehler: "Eingabe der Seiten ist unvollständig." });
  });

  it("löscht nur mit Recht", async () => {
    const { id } = ok(await anlageSpeichern(db, avor, basis()));
    expect((await anlageLoeschen(db, ws, id)).ok).toBe(false);
    ok(await anlageLoeschen(db, avor, id));
    expect(await anlagenZuProjekt(db, projektId)).toEqual([]);
  });

  it("weist Speichern über einen fremden neueren Stand ab (statt Ci40-Sperre)", async () => {
    const { id, stand } = ok(await anlageSpeichern(db, avor, basis()));
    const zweiter = { id: "admin", rollen: ["administrator"] as const };
    const neu = ok(await anlageSpeichern(db, zweiter, { ...basis(), id, stand, bezeichnung: "Wintergarten West" }));
    const r = await anlageSpeichern(db, avor, { ...basis(), id, stand, bezeichnung: "Wintergarten Nord" });
    expect(r).toMatchObject({ ok: false, fehler: expect.stringMatching(/inzwischen von Person admin geändert/) });
    expect((await anlageLesen(db, id))!.bezeichnung).toBe("Wintergarten West");
    ok(await anlageSpeichern(db, avor, { ...basis(), id, stand: neu.stand, bezeichnung: "Wintergarten Nord" }));
  });

  it("kopiert eine Anlage (Ci40 Auftragsposition kopieren)", async () => {
    const { id } = ok(await anlageSpeichern(db, avor, basis()));
    expect((await anlageKopieren(db, ws, id)).ok).toBe(false);
    const k = ok(await anlageKopieren(db, avor, id));
    const [a, b] = [(await anlageLesen(db, id))!, (await anlageLesen(db, k.id))!];
    expect(b).toMatchObject({ projektId, bezeichnung: "Wintergarten Süd (Kopie)", systemId, glastypId: glas, eingabe: a.eingabe });
    expect(ok(await anlageKopieren(db, avor, id, { bezeichnung: "Variante B" })).projektId).toBe(projektId);
    expect((await anlagenZuProjekt(db, projektId)).map((x) => x.bezeichnung)).toEqual(["Wintergarten Süd", "Wintergarten Süd (Kopie)", "Variante B"]);
    ok(await anlageSpeichern(db, avor, { ...basis(), id: k.id, stand: b.geaendertAm.toISOString(), bezeichnung: "Kopie geändert" }));
  });

  describe("Ausführung und Auswahllisten", () => {
    it("Listen pflegt nur, wer Material bearbeiten darf; keine Doppel", async () => {
      expect(await auswahlSpeichern(db, ws, { kategorie: "oberflaeche", bezeichnung: "RAL 7016", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).toMatchObject({ ok: false });
      expect(await auswahlSpeichern(db, avor, { kategorie: "farbe", bezeichnung: "RAL 7016", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).toEqual({ ok: false, fehler: "Unbekannte Liste." });
      const admin = { id: "admin", rollen: ["administrator"] as const };
      ok(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: " RAL  7016 ", artikelNummer: "", reihenfolge: 2, aktiv: true, standard: false }));
      ok(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: "Eloxiert", artikelNummer: "", reihenfolge: 1, aktiv: true, standard: false }));
      expect(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: "RAL 7016", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).toEqual({ ok: false, fehler: "«RAL 7016» gibt es in der Liste «Oberfläche» schon." });
      // gleicher Name in einer anderen Liste ist erlaubt; Dichtungen sind Artikel (Burak 17.12.2026)
      const d = { kategorie: "dichtung_lp", bezeichnung: "RAL 7016", reihenfolge: 0, aktiv: true, standard: false };
      expect(await auswahlSpeichern(db, admin, { ...d, artikelNummer: "" })).toEqual({ ok: false, fehler: "Artikelnummer angeben: Einträge der Liste «Dichtung Laufprofil» sind Artikel." });
      expect(await auswahlSpeichern(db, admin, { ...d, artikelNummer: "D-99" })).toEqual({ ok: false, fehler: "Artikel «D-99» gibt es nicht. Zuerst im Artikelstamm anlegen." });
      ok(await artikelAnlegen(db, avor, { nummer: "D-1", bezeichnung: "Dichtung EPDM", einheit: "m" }));
      ok(await auswahlSpeichern(db, admin, { ...d, artikelNummer: "D-1" }));
      expect((await auswahlListe(db)).find((e) => e.kategorie === "dichtung_lp")?.artikel).toMatchObject({ nummer: "D-1", bezeichnung: "Dichtung EPDM" });
      expect(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: "RAL 9016", artikelNummer: "D-1", reihenfolge: 0, aktiv: true, standard: false })).toEqual({
        ok: false,
        fehler: "Einträge der Liste «Oberfläche» haben keinen Artikel.",
      });
      expect((await auswahlListe(db)).filter((e) => e.kategorie === "oberflaeche").map((e) => e.bezeichnung)).toEqual(["Eloxiert", "RAL 7016"]);
      // Wasserschlitze nur bei der Entwässerung
      expect(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: "RAL 9010", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false, wasserschlitze: true })).toEqual({ ok: false, fehler: "Wasserschlitze gibt es nur bei der Entwässerung." });
      const seitlich = ok(await auswahlSpeichern(db, admin, { kategorie: "entwaesserung", bezeichnung: "seitlich", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false, wasserschlitze: true })).id;
      ok(await auswahlSpeichern(db, admin, { kategorie: "entwaesserung", bezeichnung: "keine", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false }));
      expect([...(await entwaesserungMitWasserschlitzen(db))]).toEqual([seitlich]);
    });

    it("speichert die Ausführung; Auswahl muss zur Liste passen, inaktive nur behalten", async () => {
      const admin = { id: "admin", rollen: ["administrator"] as const };
      const ral = ok(await auswahlSpeichern(db, admin, { kategorie: "oberflaeche", bezeichnung: "RAL 7016", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).id;
      const versenkt = ok(await auswahlSpeichern(db, admin, { kategorie: "anordnung", bezeichnung: "im Boden versenkt", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).id;
      const ausfuehrung = { ...leereAusfuehrung(), anzahl: 2, lieferdatum: "2027-03-15", hoeheLpoAussen: 23580, anordnungUnten: versenkt, oberflaecheLpUnten: ral, montageloecherUnten: true };
      const { id } = ok(await anlageSpeichern(db, avor, { ...basis(), eingabe: { ...eingabe, ausfuehrung } }));
      const a = await anlageLesen(db, id);
      expect(a?.eingabe.ausfuehrung).toEqual(ausfuehrung);
      expect([...(await auswahlTexte(db, a!.eingabe)).values()].sort()).toEqual(["RAL 7016", "im Boden versenkt"]);

      // falsche Liste
      expect(await anlageSpeichern(db, avor, { ...basis(), id, eingabe: { ...eingabe, ausfuehrung: { ...ausfuehrung, entwaesserung: ral } } })).toEqual({ ok: false, fehler: "Entwässerung: Auswahl gibt es nicht." });

      // inaktiv: bestehende Anlage behält den Eintrag, neu wählen geht nicht
      ok(await auswahlSpeichern(db, admin, { id: ral, kategorie: "oberflaeche", bezeichnung: "RAL 7016", artikelNummer: "", reihenfolge: 0, aktiv: false, standard: false }));
      ok(await anlageSpeichern(db, avor, { ...basis(), id, eingabe: { ...eingabe, ausfuehrung: { ...ausfuehrung, anzahl: 3 } } }));
      // in derselben Anlage schon verwendet: darf auch an weiterer Stelle stehen; in einer neuen Anlage nicht
      ok(await anlageSpeichern(db, avor, { ...basis(), id, eingabe: { ...eingabe, ausfuehrung: { ...ausfuehrung, oberflaecheLpOben: ral } } }));
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: { ...eingabe, ausfuehrung } })).toEqual({ ok: false, fehler: "Oberfläche LP unten: «RAL 7016» ist nicht mehr aktiv." });
      expect((await auswahlFuerAnlage(db, null)).map((e) => e.bezeichnung)).toEqual(["im Boden versenkt"]);
      expect((await auswahlFuerAnlage(db, anlageAusJson({ ...eingabe, ausfuehrung }))).map((e) => e.bezeichnung).sort()).toEqual(["RAL 7016", "im Boden versenkt"]);
    });

    it("Abweichung je Seite wird gegen die Listen geprüft", async () => {
      const admin = { id: "admin", rollen: ["administrator"] as const };
      const versenkt = ok(await auswahlSpeichern(db, admin, { kategorie: "anordnung", bezeichnung: "im Boden versenkt", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: false })).id;
      const hst = ok(await auswahlSpeichern(db, admin, { kategorie: "waermebehandlung", bezeichnung: "Heat-Soak-Test", artikelNummer: "", reihenfolge: 0, aktiv: true, standard: true })).id;
      const s0 = eingabe.seiten[0]!;
      const mit = (anordnung: string) => ({ ...eingabe, seiten: [{ ...s0, anordnungUnten: anordnung }, eingabe.seiten[1]!] });
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit(hst) })).toEqual({ ok: false, fehler: "Seite 1, Anordnung LP unten: Auswahl gibt es nicht." });
      const { id } = ok(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit(versenkt) }));
      const a = await anlageLesen(db, id);
      expect(a?.eingabe.seiten[0]).toMatchObject({ anordnungUnten: versenkt });
      expect([...(await auswahlTexte(db, a!.eingabe)).values()]).toEqual(["im Boden versenkt"]);
    });

    it("höchstens ein Standard je Liste, nur aktiv", async () => {
      const admin = { id: "admin", rollen: ["administrator"] as const };
      const w = (bezeichnung: string, standard: boolean, aktiv = true) => ({ kategorie: "waermebehandlung", bezeichnung, artikelNummer: "", reihenfolge: 0, aktiv, standard });
      ok(await auswahlSpeichern(db, admin, w("Heat-Soak-Test", true)));
      const ohne = ok(await auswahlSpeichern(db, admin, w("ohne", false))).id;
      expect(await auswahlSpeichern(db, admin, w("alt", true, false))).toEqual({ ok: false, fehler: "Ein inaktiver Eintrag kann nicht Standard sein." });
      ok(await auswahlSpeichern(db, admin, { id: ohne, ...w("ohne", true) }));
      expect((await auswahlListe(db)).filter((e) => e.standard).map((e) => e.bezeichnung)).toEqual(["ohne"]);
    });

    it("Paneel-Details: Verschluss und Arretierung als Artikel, Prüfung je Paneel", async () => {
      const admin = { id: "admin", rollen: ["administrator"] as const };
      // Verschluss ist ein Artikel (Burak 17.12.2026)
      const v = { kategorie: "verschluss", bezeichnung: "Typ b – Bed m INOX Seil", reihenfolge: 0, aktiv: true, standard: false };
      expect(await auswahlSpeichern(db, admin, { ...v, artikelNummer: "" })).toMatchObject({ ok: false });
      ok(await artikelAnlegen(db, avor, { nummer: "VS-B", bezeichnung: "Verschluss Typ b", einheit: "Stk" }));
      const typB = ok(await auswahlSpeichern(db, admin, { ...v, artikelNummer: "VS-B" })).id;
      ok(await artikelAnlegen(db, avor, { nummer: "ARR-1", bezeichnung: "Arretierung", einheit: "Stk" }));
      const arr = ok(await auswahlSpeichern(db, admin, { kategorie: "arretierung", bezeichnung: "Arretierung Standard", artikelNummer: "ARR-1", reihenfolge: 0, aktiv: true, standard: false })).id;
      const s1 = eingabe.seiten[1]!;
      const mit = (p: Record<string, unknown>) => ({ ...eingabe, seiten: [eingabe.seiten[0]!, { ...s1, paneele: [s1.paneele[0]!, { ...s1.paneele[1]!, ...p }] }] });
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ verschluss: arr }) })).toEqual({ ok: false, fehler: "Seite 2, Paneel 2, Verschluss: Auswahl gibt es nicht." });
      const { id } = ok(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ verschluss: typB, arretierungUnten: arr, griffX: 750, drehpunktX: 1000 }) }));
      const a = await anlageLesen(db, id);
      expect(a?.eingabe.seiten[1]?.paneele[1]).toMatchObject({ verschluss: typB, arretierungUnten: arr, griffX: 750, drehpunktX: 1000 });
      expect([...(await auswahlTexte(db, a!.eingabe)).values()].sort()).toEqual(["Arretierung Standard", "Typ b – Bed m INOX Seil"]);
    });

    it("Kategorien in Datenbank und Fachlogik stimmen überein", () => {
      expect([...coverAuswahlKategorieEnum.enumValues]).toEqual(AUSWAHL_KATEGORIEN.map((k) => k.kategorie));
    });

    it("meldet formale Fehler der Ausführung", async () => {
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: { ...eingabe, ausfuehrung: { ...leereAusfuehrung(), anzahl: 0 } } })).toEqual({
        ok: false,
        fehler: "Anzahl muss eine ganze Zahl von 1 bis 999 sein.",
      });
    });
  });
  describe("Seiten-Reiter", () => {
    it("speichert Teillängen, Zähler und Zusatzbauteile; Artikelnummer wird aufgelöst", async () => {
      ok(await artikelAnlegen(db, avor, { nummer: "ZB-1", bezeichnung: "Endkappe", einheit: "Stk" }));
      const s0 = eingabe.seiten[0]!;
      const mit = (d: Record<string, unknown>) => ({ ...eingabe, seiten: [{ ...s0, ...d }, eingabe.seiten[1]!] });
      const zusatz = { artikelNummer: "ZB-1", menge: 2, lage: "unten", positionX: 0, laenge: null };
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ zusatzbauteile: [{ ...zusatz, artikelNummer: "ZB-9" }] }) })).toEqual({
        ok: false,
        fehler: "Seite 1, Zusatzbauteil 1: Artikel «ZB-9» gibt es nicht.",
      });
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ zusatzbauteile: [{ ...zusatz, artikelNummer: " " }] }) })).toEqual({
        ok: false,
        fehler: "Seite 1, Zusatzbauteil 1: Artikelnummer fehlt.",
      });
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ zusatzbauteile: [{ ...zusatz, menge: 0 }] }) })).toEqual({
        ok: false,
        fehler: "Seite 1, Zusatzbauteil 1: Menge ist eine ganze Zahl von 1 bis 9999.",
      });
      // eine Artikel-Id, die es nicht gibt (z. B. von Hand geschickt)
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ zusatzbauteile: [{ artikelId: "00000000-0000-0000-0000-000000000000", menge: 1, lage: "oben", positionX: null, laenge: null }] }) })).toEqual({
        ok: false,
        fehler: "Ein Zusatzbauteil verweist auf einen Artikel, den es nicht gibt.",
      });
      const details = { eckmontage: true, ueberstandMaxLinks: 150, anzahlWasserschlitze: 4, anzahlModuleUnten: null, teillaengenUnten: [7500, 7500], teillaengenOben: null };
      const { id } = ok(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit({ ...details, zusatzbauteile: [zusatz] }) }));
      const a = await anlageLesen(db, id);
      const artikelId = a!.eingabe.seiten[0]!.zusatzbauteile![0]!.artikelId;
      expect(a?.eingabe.seiten[0]).toMatchObject({ ...details, zusatzbauteile: [{ artikelId, menge: 2, lage: "unten", positionX: 0, laenge: null }] });
      expect(a?.eingabe.seiten[0]?.zusatzbauteile?.[0]).not.toHaveProperty("artikelNummer");
      expect(await zusatzArtikelTexte(db, a!.eingabe)).toEqual({ [artikelId]: { nummer: "ZB-1", bezeichnung: "Endkappe" } });
      // Seite ohne Reiter-Angaben bleibt wie bisher
      expect(a?.eingabe.seiten[1]).not.toHaveProperty("zusatzbauteile");
      expect(await anlageSpeichern(db, avor, { ...basis(), id, eingabe: mit({ teillaengenUnten: [] }) })).toEqual({
        ok: false,
        fehler: "Seite 1: Teillängen unten: 1 bis 20 Längen oder leer (automatisch).",
      });
    });

    it("Zusatzbauteile am Paneel", async () => {
      ok(await artikelAnlegen(db, avor, { nummer: "GR-1", bezeichnung: "Griffmuschel", einheit: "Stk" }));
      const s1 = eingabe.seiten[1]!;
      const mit = (z: unknown[]) => ({ ...eingabe, seiten: [eingabe.seiten[0]!, { ...s1, paneele: [s1.paneele[0]!, { ...s1.paneele[1]!, zusatzbauteile: z }] }] });
      const z = { artikelNummer: "GR-1", menge: 1, lage: "paneel", positionX: 750, laenge: null };
      expect(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit([{ ...z, artikelNummer: "GR-9" }]) })).toEqual({ ok: false, fehler: "Seite 2, Paneel 2, Zusatzbauteil 1: Artikel «GR-9» gibt es nicht." });
      const { id } = ok(await anlageSpeichern(db, avor, { ...basis(), eingabe: mit([z]) }));
      const a = await anlageLesen(db, id);
      const b = a!.eingabe.seiten[1]!.paneele[1]!.zusatzbauteile![0]!;
      expect(b).toMatchObject({ menge: 1, lage: "paneel", positionX: 750 });
      expect(await zusatzArtikelTexte(db, a!.eingabe)).toEqual({ [b.artikelId]: { nummer: "GR-1", bezeichnung: "Griffmuschel" } });
      expect(a?.eingabe.seiten[1]?.paneele[0]).not.toHaveProperty("zusatzbauteile");
    });
  });
});
