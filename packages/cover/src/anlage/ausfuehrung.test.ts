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
