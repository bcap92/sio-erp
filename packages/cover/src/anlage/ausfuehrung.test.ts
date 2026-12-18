import { describe, expect, it } from "vitest";
import { AUSFUEHRUNG_AUSWAHL, AUSWAHL_KATEGORIEN, ausfuehrungAusJson, ausfuehrungPruefen, auswahlIds, leereAusfuehrung } from "./ausfuehrung";
import { anlageAusJson } from "./index";

const ID = "0b7c4a2e-1f3d-4c5b-9a8e-7d6c5b4a3f21";

describe("Ausführung", () => {
  it("leere Ausführung ist gültig", () => {
    expect(ausfuehrungPruefen(leereAusfuehrung())).toEqual([]);
  });

  it("jedes Auswahlfeld gehört zu einer bekannten Kategorie", () => {
    const kat = new Set(AUSWAHL_KATEGORIEN.map((k) => k.kategorie));
    for (const a of AUSFUEHRUNG_AUSWAHL) expect(kat.has(a.kategorie)).toBe(true);
    expect(new Set(AUSFUEHRUNG_AUSWAHL.map((a) => a.feld)).size).toBe(AUSFUEHRUNG_AUSWAHL.length);
  });

  it("prüft Anzahl, Datum, Höhen und Ids", () => {
    const a = { ...leereAusfuehrung(), anzahl: 0, lieferdatum: "2027-02-30", hoeheLpoAussen: -5, hoeheBalustrade: 10.5, entwaesserung: "x" };
    expect(ausfuehrungPruefen(a)).toEqual([
      "Anzahl muss eine ganze Zahl von 1 bis 999 sein.",
      "Lieferdatum ist ungültig.",
      "Höhe LP oben aussen ist ungültig (mm, höchstens eine Nachkommastelle).",
      "Höhe Balustrade ist ungültig (mm, höchstens eine Nachkommastelle).",
      "Entwässerung: Auswahl ungültig.",
    ]);
    expect(ausfuehrungPruefen({ ...leereAusfuehrung(), anzahl: 3, lieferdatum: "2027-02-28", hoeheLpoAussen: 23580, entwaesserung: ID })).toEqual([]);
  });

  it("liefert die gewählten Ids mit Kategorie", () => {
    const a = { ...leereAusfuehrung(), oberflaecheLpUnten: ID, dichtungLpOben: ID };
    expect(auswahlIds(a).map((x) => [x.feld, x.kategorie])).toEqual([
      ["dichtungLpOben", "dichtung_lp"],
      ["oberflaecheLpUnten", "oberflaeche"],
    ]);
  });

  it("Anlagen ohne Ausführung (vor 17.12.2026) lesen als leere Ausführung", () => {
    const a = anlageAusJson({ hoehe: 1000, seiten: [] });
    expect(a?.ausfuehrung).toEqual(leereAusfuehrung());
  });

  it("falsche Werte aus JSON bleiben sichtbar ungültig", () => {
    const a = ausfuehrungAusJson({ anzahl: "2", montageloecherUnten: "ja", anordnungUnten: 5, hoeheBalustrade: "1" });
    expect(ausfuehrungPruefen(a)).toEqual([
      "Anzahl muss eine ganze Zahl von 1 bis 999 sein.",
      "Höhe Balustrade ist ungültig (mm, höchstens eine Nachkommastelle).",
      "Anordnung LP unten: Auswahl ungültig.",
      "Montagelöcher LP unten: ungültig.",
    ]);
  });
});

describe("Abweichung je Seite", () => {
  it("sammelt alle gewählten Ids und prüft das Format", async () => {
    const { anlageAuswahlIds, anlagePruefen } = await import("./index");
    const p = { bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null };
    const a = {
      hoehe: 1000,
      ausfuehrung: { ...leereAusfuehrung(), anordnungUnten: ID },
      seiten: [{ laenge: 5000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, entwaesserung: ID, paneele: [p] }],
    };
    expect(anlageAuswahlIds(a).map((x) => x.titel)).toEqual(["Anordnung LP unten", "Seite 1, Entwässerung"]);
    const R = { paneelMaxBreite: 8000, korrekturJeStoss: 0, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 };
    expect(anlagePruefen(a, R)).toEqual([]);
    const falsch = { ...a, seiten: [{ ...a.seiten[0]!, anordnungUnten: "x" }] };
    expect(anlagePruefen(falsch, R)).toEqual(["Seite 1: Anordnung LP unten: Auswahl ungültig."]);
    expect(anlageAusJson(JSON.parse(JSON.stringify({ ...a, seiten: [{ ...a.seiten[0]!, anordnungUnten: null }] })))?.seiten[0]).toMatchObject({ anordnungUnten: null, entwaesserung: ID });
  });
});

describe("Paneel-Details", () => {
  it("prüft Auswahlen und Masse je Paneel, Drehpunkt nur beim Flügel", async () => {
    const { anlageAuswahlIds, anlagePruefen } = await import("./index");
    const R = { paneelMaxBreite: 8000, korrekturJeStoss: 0, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 };
    const seite = (paneele: unknown[]) => ({
      hoehe: 1000,
      ausfuehrung: leereAusfuehrung(),
      seiten: [{ laenge: 5000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele: paneele as never }],
    });
    const fest = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
    const ok = seite([{ ...fest, verschluss: ID, arretierungUnten: ID, griffX: 750, griffZ: 10000, ausschnitt2X: 0 }]);
    expect(anlagePruefen(ok, R)).toEqual([]);
    expect(anlageAuswahlIds(ok).map((x) => x.titel)).toEqual(["Seite 1, Paneel 1, Verschluss", "Seite 1, Paneel 1, Arretierung unten"]);
    const falsch = seite([{ ...fest, einlaufwinkel: "x", griffX: -1, drehpunktX: 100 }]);
    expect(anlagePruefen(falsch, R)).toEqual([
      "Seite 1, Paneel 1: Einlaufwinkel: Auswahl ungültig.",
      "Seite 1, Paneel 1: Griff ab Kante ist ungültig (mm, ab 0, höchstens eine Nachkommastelle).",
      "Seite 1, Paneel 1: Drehpunkt ab Kante nur bei einem Öffnungsflügel.",
    ]);
    expect(anlagePruefen(seite([{ ...fest, fluegel: true, oeffnet: "innen", drehpunktX: 100 }]), R)).toEqual([]);
    // Rundlauf über JSON; fehlende Felder bleiben weg
    expect(anlageAusJson(JSON.parse(JSON.stringify(ok)))?.seiten[0]?.paneele[0]).toEqual(ok.seiten[0]!.paneele[0]);
    expect(anlageAusJson(JSON.parse(JSON.stringify(seite([fest]))))?.seiten[0]?.paneele[0]).toEqual(fest);
  });
});
