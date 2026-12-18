import { describe, expect, it } from "vitest";
import { leereAusfuehrung } from "./ausfuehrung";
import { anlageAusJson, anlagePruefen, type SeiteEingabe } from "./index";
import { seiteDetailsPruefen, teillaengenSumme, zusatzArtikelIds, zusatzAusJson, zusatzPruefen } from "./seite";

const ID = "0b7c4a2e-1f3d-4c5b-9a8e-7d6c5b4a3f21";
const R = { paneelMaxBreite: 8000, korrekturJeStoss: 0, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 };
const basis: SeiteEingabe = {
  laenge: 60000,
  winkelNaechste: null,
  wandLinks: null,
  wandRechts: null,
  wandabstand: null,
  korrekturJeStoss: null,
  aufteilung: "anzahl",
  paneele: Array.from({ length: 8 }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null })),
};

describe("Seiten-Reiter", () => {
  it("nimmt vollständige Angaben an und liest sie unverändert zurück", () => {
    const s: SeiteEingabe = {
      ...basis,
      eckmontage: true,
      entwaesserungNurBeiPaneel: false,
      ueberstandMaxLinks: 150,
      wasserschlitzStart: 1000,
      anzahlWasserschlitze: 6,
      anzahlModuleOben: null,
      teillaengenUnten: [30000, 30000],
      teillaengenOben: null,
      zusatzbauteile: [{ artikelId: ID, menge: 2, lage: "unten", positionX: 12000, laenge: null }],
    };
    const a = { hoehe: 22000, ausfuehrung: leereAusfuehrung(), seiten: [s] };
    expect(anlagePruefen(a, R)).toEqual([]);
    expect(anlageAusJson(JSON.parse(JSON.stringify(a)))?.seiten[0]).toEqual(s);
    expect(anlageAusJson(JSON.parse(JSON.stringify({ ...a, seiten: [basis] })))?.seiten[0]).toEqual(basis);
    expect(teillaengenSumme(s.teillaengenUnten)).toBe(60000);
    expect(teillaengenSumme(null)).toBeNull();
  });

  it("meldet ungültige Angaben", () => {
    const f = seiteDetailsPruefen(
      {
        eckmontage: "ja" as never,
        ueberstandMaxRechts: -1,
        anzahlModuleUnten: 2.5,
        teillaengenOben: [],
        teillaengenUnten: [1000, 0],
        zusatzbauteile: [{ artikelId: "x", menge: 0, lage: "mitte" as never, positionX: -5, laenge: null }],
      },
      "Seite 2",
    );
    expect(f).toEqual([
      "Seite 2: Eckmontage ungültig.",
      "Seite 2: Überstand max. rechts ist ungültig (mm, ab 0, höchstens eine Nachkommastelle).",
      "Seite 2: Module unten: ganze Zahl von 0 bis 999 oder leer (automatisch).",
      "Seite 2: Teillängen unten: jede Länge grösser 0 (mm, höchstens eine Nachkommastelle).",
      "Seite 2: Teillängen oben: 1 bis 20 Längen oder leer (automatisch).",
      "Seite 2, Zusatzbauteil 1: Artikel fehlt.",
      "Seite 2, Zusatzbauteil 1: Menge ist eine ganze Zahl von 1 bis 9999.",
      "Seite 2, Zusatzbauteil 1: Lage ungültig.",
      "Seite 2, Zusatzbauteil 1: Position ist ungültig (mm, ab 0).",
    ]);
  });

  it("Zusatzbauteile am Paneel: geprüft, gelesen und bei den Artikeln mitgezählt", () => {
    const art = "0b8f2c1e-1111-4222-8333-444455556666";
    const z = [{ artikelId: art, menge: 1, lage: "paneel" as const, positionX: 120, laenge: null }];
    expect(zusatzPruefen(z, "Seite 1, Paneel 2")).toEqual([]);
    expect(zusatzPruefen([{ ...z[0]!, menge: 0 }], "Seite 1, Paneel 2")).toEqual(["Seite 1, Paneel 2, Zusatzbauteil 1: Menge ist eine ganze Zahl von 1 bis 9999."]);
    expect(zusatzAusJson([{ artikelId: art, menge: 1, lage: "paneel", positionX: 120 }])).toEqual(z);
    expect(zusatzArtikelIds([{ zusatzbauteile: z, paneele: [{ zusatzbauteile: z }, {}] }])).toEqual([art]);
  });
});
