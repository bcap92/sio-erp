import { describe, expect, it } from "vitest";
import { anlageAusJson, leereAusfuehrung, anlageKurztext, anlagePruefen, anlageSkizze, aufteilLaenge, eckenOhneRegel,
  eckAbzug, grpLaenge, seiteAbzugEnden, seiteGlasLaenge, paneelAnzahlAutomatisch, paneelBreiten, type AnlageEingabe, type PaneelEingabe } from "./index";

/** Höchstbreite 800 mm (Vorgabe cover.paneel_max_breite, Burak 17.12.2026) */
const R = { paneelMaxBreite: 8000, korrekturJeStoss: 0, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 };
const pruefen = (a: AnlageEingabe) => anlagePruefen(a, R);

const fest: PaneelEingabe = { bewegung: "fest", fixBreite: null, fluegel: false, oeffnet: null };
const links: PaneelEingabe = { bewegung: "links", fixBreite: null, fluegel: false, oeffnet: null };
const fluegel: PaneelEingabe = { bewegung: "links", fixBreite: null, fluegel: true, oeffnet: "innen" };

/** U-förmige Anlage: 3 Seiten, rechtwinklig, Wand links und rechts (Beispiel, keine Referenzanlage). */
const u: AnlageEingabe = {
  hoehe: 22000, ausfuehrung: leereAusfuehrung(),
  seiten: [
    { laenge: 30000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: 50, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [fest, links, links] },
    { laenge: 40000, winkelNaechste: 900, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [links, links, fluegel, fest] },
    { laenge: 30000, winkelNaechste: null, wandLinks: null, wandRechts: 900, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [links, fest] },
  ],
};

describe("anlagePruefen", () => {
  it("nimmt eine vollständige Anlage an", () => {
    expect(anlagePruefen(u, { paneelMaxBreite: 20000, korrekturJeStoss: 0, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 })).toEqual([]);
  });

  it("meldet fehlende Werte mit Seite und Paneel", () => {
    const f = pruefen({
      hoehe: 0, ausfuehrung: leereAusfuehrung(),
      seiten: [
        { laenge: 0, winkelNaechste: null, wandLinks: null, wandRechts: 900, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [{ bewegung: "fest", fixBreite: null, fluegel: true, oeffnet: null }] },
        { laenge: 1000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: 10, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [] },
      ],
    });
    expect(f).toEqual([
      "Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle).",
      "Seite 1: Länge fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle).",
      "Seite 1: Knickwinkel zur nächsten Seite fehlt oder liegt nicht zwischen −180 und +180 Grad.",
      "Seite 1: Wandanschluss rechts ist nur bei der letzten Seite möglich.",
      "Seite 1, Paneel 1: Öffnungsrichtung des Flügels fehlt.",
      "Seite 2: die letzte Seite hat keinen Winkel zur nächsten Seite.",
      "Seite 2: Wandanschluss links ist nur bei der ersten Seite möglich.",
      "Seite 2: mindestens ein Paneel.",
    ]);
  });

  it("Knick nur echt zwischen −180 und +180 Grad, 0 erlaubt", () => {
    const seite = (w: number | null) => ({ laenge: 1000, winkelNaechste: w, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele: [fest] });
    const letzte = seite(null);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(0), letzte] })).toEqual([]);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(-450), letzte] })).toEqual([]);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(1800), letzte] })).toHaveLength(1);
  });

  it("verlangt mindestens eine Seite", () => {
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [] })).toEqual(["Mindestens eine Seite erfassen."]);
  });

  it("Wandabstand nur mit Wandanschluss", () => {
    const f = pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [{ laenge: 1000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: 5, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [fest] }] });
    expect(f).toEqual(["Seite 1: Wandabstand nur mit Wandanschluss."]);
  });
});

describe("anlageAusJson", () => {
  it("liest eine gespeicherte Anlage zurück", () => {
    expect(anlageAusJson(JSON.parse(JSON.stringify(u)))).toEqual(u);
  });
  it("lehnt falsche Formen ab", () => {
    expect(anlageAusJson(null)).toBeNull();
    expect(anlageAusJson({ seiten: [{ paneele: "x" }] })).toBeNull();
  });
  it("macht Kommazahlen ungültig statt sie zu runden", () => {
    const a = anlageAusJson({ hoehe: 10.5, seiten: [{ laenge: 1000, winkelNaechste: null, paneele: [fest] }] });
    expect(a && anlagePruefen(a, R)).toEqual(["Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle)."]);
  });
});

describe("anlageKurztext und Skizze", () => {
  it("fasst zusammen", () => {
    expect(anlageKurztext(u)).toBe("3 Seiten, 9 Paneele, 1 Öffnungsflügel");
  });

  it("zeichnet ein U mit rechten Winkeln", () => {
    const s = anlageSkizze(u);
    const r = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });
    expect(s.seiten.map((x) => r(x.bis))).toEqual([
      { x: 30000, y: 0 },
      { x: 30000, y: 40000 },
      { x: 0, y: 40000 },
    ]);
    expect(s.seiten[1]?.teilungen.map(r)).toEqual([
      { x: 30000, y: 10000 },
      { x: 30000, y: 20000 },
      { x: 30000, y: 30000 },
    ]);
    expect(s.waende).toHaveLength(2);
    expect(r(s.min)).toEqual({ x: 0, y: 0 });
    expect(r(s.max)).toEqual({ x: 30000, y: 40000 });
  });

  it("0 Grad läuft gerade weiter", () => {
    const s = anlageSkizze({
      hoehe: 1000, ausfuehrung: leereAusfuehrung(),
      seiten: [
        { laenge: 1000, winkelNaechste: 0, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [fest] },
        { laenge: 2000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl", paneele: [fest] },
      ],
    });
    expect(Math.round(s.seiten[1]?.bis.x ?? 0)).toBe(3000);
    expect(Math.round(s.seiten[1]?.bis.y ?? 0)).toBe(0);
  });
});

describe("Paneelaufteilung", () => {
  it("automatisch: so viele Paneele, dass keines über 800 mm breit wird", () => {
    expect(paneelAnzahlAutomatisch(30000, [], 8000, 0, 0)).toBe(4); // 3000 mm -> 4 x 750
    expect(paneelAnzahlAutomatisch(32000, [], 8000, 0, 0)).toBe(4); // genau 800
    expect(paneelAnzahlAutomatisch(32001, [], 8000, 0, 0)).toBe(5);
    expect(paneelAnzahlAutomatisch(30000, [10000], 8000, 0, 0)).toBe(4); // 1 fix + 2000 mm Rest -> 3 frei
    expect(paneelAnzahlAutomatisch(5000, [5000], 8000, 0, 0)).toBe(1);
    // mit 0.3 mm je Stoss: 3200.9 mm -> 3 Stösse = 0.9 mm -> 4 × 800 passt
    expect(paneelAnzahlAutomatisch(32009, [], 8000, 3, 0)).toBe(4);
    expect(paneelAnzahlAutomatisch(32010, [], 8000, 3, 0)).toBe(5);
  });

  it("Fixmass bleibt, der Rest teilt sich gleichmässig; Zehntel gehen an die ersten freien", () => {
    const f = (fixBreite: number | null) => ({ fixBreite });
    expect(paneelBreiten(30000, [f(null), f(null), f(null), f(null)])).toEqual([7500, 7500, 7500, 7500]);
    expect(paneelBreiten(30000, [f(null), f(10000), f(null), f(null)])).toEqual([6667, 10000, 6667, 6666]);
    expect(paneelBreiten(30000, [f(15000), f(15000)])).toEqual([15000, 15000]);
    expect(paneelBreiten(30000, [f(15000), f(14000)])).toBeNull();
    expect(paneelBreiten(30000, [f(30000), f(null)])).toBeNull();
  });

  it("prüft Anzahl bei automatischer Aufteilung und die Höchstbreite bei Anzahl", () => {
    const seite = (aufteilung: "automatisch" | "anzahl", n: number, fix: number | null = null) => ({
      laenge: 30000,
      winkelNaechste: null,
      wandLinks: null,
      wandRechts: null,
      wandabstand: null, korrekturJeStoss: null,
      aufteilung,
      paneele: Array.from({ length: n }, (_, i) => ({ ...fest, fixBreite: i === 0 ? fix : null })),
    });
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite("automatisch", 4)] })).toEqual([]);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite("automatisch", 3)] })).toEqual(["Seite 1: bei automatischer Aufteilung gehören 4 Paneele dazu, erfasst sind 3."]);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite("anzahl", 3)] })).toEqual(["Seite 1: Paneele wären 1000 mm breit, höchstens 800 mm. Mehr Paneele eingeben oder automatisch aufteilen."]);
    // Fixmass darf breiter sein (Flügel), der Rest muss passen
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite("anzahl", 3, 15000)] })).toEqual([]);
    expect(pruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite("anzahl", 2, 30000)] })).toEqual(["Seite 1: die Fixmasse lassen für die übrigen Paneele keinen Platz."]);
  });

  it("Korrektur je Elementstoss (Burak 17.12.2026, Referenzanlage R1)", () => {
    // R1: 2 Paneele -> 1 Stoss = 0.3 mm, 8 Paneele -> 7 Stösse = 2.1 mm
    expect(12930 - aufteilLaenge(12930, 2, 3, 0)).toBe(3);
    expect(64050 - aufteilLaenge(64050, 8, 3, 0)).toBe(21);
    expect(aufteilLaenge(10000, 1, 3, 0)).toBe(10000);
    const seite = { laenge: 32009, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const,
      paneele: Array.from({ length: 4 }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null })) };
    expect(anlagePruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite] }, { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 })).toEqual([]);
    expect(anlagePruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite] }, R)[0]).toContain("800.3 mm");
  });

  it("Glasbreite gerade Seite: GRP + Korrektur + 1.5 mm Luft je Wandende = Seitenlänge (Burak 18.12.2026, R2 V1/V2)", () => {
    // Überstand GRP 1.0 (Glas-XML: GRP = Glas + 2.0), Korrektur 8 × 0.3 = 2.4, Luft 2 × 1.5
    const regeln = { korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
    const paneele = Array.from({ length: 9 }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null }));
    const gerade = (laenge: number) => [{ laenge, korrekturJeStoss: null, paneele, winkelNaechste: null }];
    const v1 = paneelBreiten(seiteGlasLaenge(gerade(63870), 0, regeln), paneele)!;
    expect(v1.reduce((a, b) => a + b, 0)).toBe(63636); // Ci40 9 × 707.07 = 6363.63
    expect(v1.reduce((a, b) => a + grpLaenge(b, 10), 0) + 8 * 3 + 2 * 15).toBe(63870);
    const v2 = paneelBreiten(seiteGlasLaenge(gerade(63040), 0, regeln), paneele)!;
    expect(v2.reduce((a, b) => a + b, 0)).toBe(62806); // Ci40 9 × 697.84 = 6280.56
  });

  it("90°-Ecke: je Seite 27.5 mm Abzug (Burak 18.12.2026, R2 L1–L4 auf 0.1 mm)", () => {
    const regeln = { korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
    const p = (n: number) => Array.from({ length: n }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null }));
    // L1: Seitenteil 1625 (3 Paneele, Ci40 529.8), Front 6205 (9 Paneele, Ci40 683.96)
    const l1 = [
      { laenge: 16250, korrekturJeStoss: null, paneele: p(3), winkelNaechste: 900 },
      { laenge: 62050, korrekturJeStoss: null, paneele: p(9), winkelNaechste: null },
    ];
    const summe = (i: number) => paneelBreiten(seiteGlasLaenge(l1, i, regeln), l1[i]!.paneele)!.reduce((a, b) => a + b, 0);
    expect(summe(0)).toBe(15894); // 3 × 529.8
    expect(Math.abs(summe(1) - 61556)).toBeLessThanOrEqual(1); // 9 × 683.96 = 6155.64
    expect(seiteAbzugEnden(l1, 0, regeln)).toBe(15 + 275);
    // Ecke nach aussen: noch keine Regel, Hinweis; Ecke nach innen mit anderem Knick: Ci40-Formel
    expect(eckenOhneRegel([{ ...l1[0]!, winkelNaechste: -650 }, l1[1]!])[0]).toContain("Knick -65°");
    expect(eckenOhneRegel([{ ...l1[0]!, winkelNaechste: 650 }, l1[1]!])).toEqual([]);
    expect(eckenOhneRegel(l1)).toEqual([]);
  });

  it("Ecke nach innen mit beliebigem Knick: Ci40-Formel (Burak 18.12.2026)", () => {
    const regeln = { korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
    expect(eckAbzug(900, regeln)).toBe(275); // 26.7 + 2.0 · √2 − 2.0 = 27.53
    expect(eckAbzug(650, regeln)).toBe(174); // 26.7 / tan 57.5° + 2.0 / sin 57.5° − 2.0 = 17.38
    expect(eckAbzug(0, regeln)).toBeNull();
    const p = (n: number) => Array.from({ length: n }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null }));
    expect(eckAbzug(-650, regeln)).toBeNull(); // ohne Glasstärke
    // Ecke nach aussen (Ci40-Formel): H3 Knick −20°, Glas 8 mm, Fase 1.2 → −3.7 (Ci40: Front −2.3, Seite −4.3)
    const aussen = { ...regeln, glasstaerke: 80 };
    expect(eckAbzug(-200, aussen)).toBe(-37);
    const h3 = [
      { laenge: 25000, korrekturJeStoss: 0, paneele: p(4), winkelNaechste: -200 },
      { laenge: 26000, korrekturJeStoss: 0, paneele: p(4), winkelNaechste: null },
    ];
    expect(paneelBreiten(seiteGlasLaenge(h3, 0, aussen), h3[0]!.paneele)![0]).toBe(6236); // 623.55 (Ci40 623.21)
    expect(paneelBreiten(seiteGlasLaenge(h3, 1, aussen), h3[1]!.paneele)![0]).toBe(6486); // 648.55 (Ci40 648.71)
    expect(eckenOhneRegel(h3, aussen)).toEqual([]);
    expect(eckenOhneRegel(h3, regeln)[0]).toContain("Glasstärke");
    // R1 (Knick 65°): Ci40 hatte Seitenteil 635.63 und Front 795.91; die Formel gibt 634.9 und 796.0 (Abweichung bewusst, Entscheid Burak)
    const r1 = [
      { laenge: 12930, korrekturJeStoss: 3, paneele: p(2), winkelNaechste: 650 },
      { laenge: 64050, korrekturJeStoss: 3, paneele: p(8), winkelNaechste: null },
    ];
    expect(paneelBreiten(seiteGlasLaenge(r1, 0, regeln), r1[0]!.paneele)).toEqual([6349, 6349]);
    expect(paneelBreiten(seiteGlasLaenge(r1, 1, regeln), r1[1]!.paneele)![0]).toBe(7960);
  });

  it("Korrektur je Stoss je Seite übersteuerbar (Burak 17.12.2026)", () => {
    const seite = (korrekturJeStoss: number | null) => ({ laenge: 32009, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss, aufteilung: "anzahl" as const,
      paneele: Array.from({ length: 4 }, () => ({ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null })) });
    const regeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 0, luftWandende: 0, abzugEckeMass: 0, eckeGlasabstand: 0, glasFase: 12 };
    expect(anlagePruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(null)] }, regeln)).toEqual([]); // Vorgabe 0.3
    expect(anlagePruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(0)] }, regeln)[0]).toContain("800.3 mm"); // eigener Wert 0
    expect(anlagePruefen({ hoehe: 1000, ausfuehrung: leereAusfuehrung(), seiten: [seite(-1)] }, regeln)[0]).toContain("Korrektur je Stoss");
  });
});
