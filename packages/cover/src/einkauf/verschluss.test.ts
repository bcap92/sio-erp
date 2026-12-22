import { describe, expect, it } from "vitest";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import type { AnlageEingabe, PaneelEingabe } from "../anlage/index";
import { CI40_VERSCHLUSS_EINKAUF, anlageVerschlussTeile, seilLaengen, verschlussEinkaufPruefen, verschlussPositionen } from "./verschluss";

const ci40 = (kurz: string) => CI40_VERSCHLUSS_EINKAUF.find((v) => v.kurz === kurz)!.einkauf;
const fest: PaneelEingabe = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const seite = (paneele: PaneelEingabe[]) => ({ laenge: 30000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele });

describe("Ci40-Einkaufsdaten der Verschlüsse", () => {
  it("Gruppen und Seilkorrekturen wie LockSfs / LockSfProperties", () => {
    expect(ci40("b")).toEqual({ gruppe: "seil", seil: 1, korrektur: 340, korrekturOben: 0, korrekturUnten: 0, korrekturKnopf: 0 });
    expect(ci40("c")).toMatchObject({ gruppe: "seil", seil: 2, korrekturOben: 115, korrekturUnten: 115, korrekturKnopf: 240 });
    expect(ci40("f").gruppe).toBe("drehgriff");
    expect(ci40("l").gruppe).toBe("keine");
  });
});

describe("Seillängen (Ci40 CableLengths)", () => {
  it("einteilig: Glashöhe − 34", () => {
    expect(seilLaengen(ci40("b"), { glasHoehe: 21470, griffZ: null, balustrade: null, versatzUnten: 0 })).toEqual({ laenge: 21130, laenge2: null });
  });
  it("zweiteilig: oben und unten ab Griffhöhe, Balustrade verschiebt", () => {
    expect(seilLaengen(ci40("c"), { glasHoehe: 21470, griffZ: 10000, balustrade: null, versatzUnten: 0 })).toEqual({ laenge: 11115, laenge2: 9645 });
    expect(seilLaengen(ci40("c"), { glasHoehe: 21470, griffZ: 10000, balustrade: 1000, versatzUnten: 0 })).toEqual({ laenge: 12115, laenge2: 8645 });
    expect(seilLaengen(ci40("c"), { glasHoehe: 21470, griffZ: null, balustrade: null, versatzUnten: 0 })).toBeNull();
  });
});

describe("Bestellteile und Positionen", () => {
  const verschluesse: Record<string, { name: string; einkauf: ReturnType<typeof ci40> | null }> = {
    b: { name: "Typ b", einkauf: ci40("b") },
    c: { name: "Typ c", einkauf: ci40("c") },
    f: { name: "Typ f", einkauf: ci40("f") },
    alt: { name: "Alt", einkauf: null },
  };
  const fl = (verschluss: string, bewegung: "links" | "rechts", griffZ: number | null = 10000): PaneelEingabe => ({ bewegung, fixBreite: null, fluegel: true, oeffnet: "innen", verschluss, griffZ });
  const a: AnlageEingabe = { hoehe: 21900, ausfuehrung: leereAusfuehrung(), seiten: [seite([fl("b", "links"), fest, fest, fl("c", "rechts")]), seite([fl("f", "links"), fest, fl("f", "rechts")])] };
  const q = (e: AnlageEingabe) => ({ eingabe: e, glasHoehe: 21470, verschluss: (id: string) => verschluesse[id] ?? null });

  it("je Öffnungsflügel ein Teil, Drehgriff nach Schieberichtung", () => {
    const { teile, offen } = anlageVerschlussTeile(q(a));
    expect(offen).toEqual([]);
    expect(teile.map((t) => [t.name, t.gruppe, t.laenge, t.laenge2])).toEqual([
      ["S1-P1", "seil", 21130, null],
      ["S1-P4", "seil", 11115, 9645],
      ["S2-P1", "drehgriff", null, null],
      ["S2-P3", "drehgriff", null, null],
    ]);
    const p = verschlussPositionen([...teile, ...teile].map((teil) => ({ anlage: "A", teil })));
    expect(p.map((x) => [x.gruppe, x.verschluss, x.stueck, x.laenge, x.bewegung, x.menge])).toEqual([
      ["drehgriff", "Typ f", null, null, "links", 2],
      ["drehgriff", "Typ f", null, null, "rechts", 2],
      ["seil", "Typ b", "einteilig", 21130, null, 2],
      ["seil", "Typ c", "oben", 11115, null, 2],
      ["seil", "Typ c", "unten", 9645, null, 2],
    ]);
  });

  it("meldet fehlende Einkaufsangaben und Griffhöhe", () => {
    const b: AnlageEingabe = { ...a, seiten: [seite([fl("alt", "links"), fest, fl("c", "rechts", null)])] };
    expect(anlageVerschlussTeile(q(b)).offen).toEqual(["S1-P1: Verschluss «Alt» ohne Einkaufsangaben.", "S1-P3: Griffhöhe fehlt für die Seillänge."]);
  });

  it("prüft Formularwerte", () => {
    expect(verschlussEinkaufPruefen({ ...ci40("c") })).toEqual({ ok: true, wert: ci40("c") });
    expect(verschlussEinkaufPruefen({ gruppe: "seil", seil: 0, korrektur: 0, korrekturOben: 0, korrekturUnten: 0, korrekturKnopf: 0 }).ok).toBe(false);
  });
});
