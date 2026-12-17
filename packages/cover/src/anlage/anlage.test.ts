import { describe, expect, it } from "vitest";
import { anlageAusJson, anlageKurztext, anlagePruefen, anlageSkizze, type AnlageEingabe, type PaneelEingabe } from "./index";

const fest: PaneelEingabe = { bewegung: "fest", fluegel: false, oeffnet: null };
const links: PaneelEingabe = { bewegung: "links", fluegel: false, oeffnet: null };
const fluegel: PaneelEingabe = { bewegung: "links", fluegel: true, oeffnet: "innen" };

/** U-förmige Anlage: 3 Seiten, rechtwinklig, Wand links und rechts (Beispiel, keine Referenzanlage). */
const u: AnlageEingabe = {
  hoehe: 22000,
  seiten: [
    { laenge: 30000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: 50, paneele: [fest, links, links] },
    { laenge: 40000, winkelNaechste: 900, wandLinks: null, wandRechts: null, wandabstand: null, paneele: [links, links, fluegel, fest] },
    { laenge: 30000, winkelNaechste: null, wandLinks: null, wandRechts: 900, wandabstand: null, paneele: [links, fest] },
  ],
};

describe("anlagePruefen", () => {
  it("nimmt eine vollständige Anlage an", () => {
    expect(anlagePruefen(u)).toEqual([]);
  });

  it("meldet fehlende Werte mit Seite und Paneel", () => {
    const f = anlagePruefen({
      hoehe: 0,
      seiten: [
        { laenge: 0, winkelNaechste: null, wandLinks: null, wandRechts: 900, wandabstand: null, paneele: [{ bewegung: "fest", fluegel: true, oeffnet: null }] },
        { laenge: 1000, winkelNaechste: 900, wandLinks: 900, wandRechts: null, wandabstand: 10, paneele: [] },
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
    const seite = (w: number | null) => ({ laenge: 1000, winkelNaechste: w, wandLinks: null, wandRechts: null, wandabstand: null, paneele: [fest] });
    const letzte = seite(null);
    expect(anlagePruefen({ hoehe: 1000, seiten: [seite(0), letzte] })).toEqual([]);
    expect(anlagePruefen({ hoehe: 1000, seiten: [seite(-450), letzte] })).toEqual([]);
    expect(anlagePruefen({ hoehe: 1000, seiten: [seite(1800), letzte] })).toHaveLength(1);
  });

  it("verlangt mindestens eine Seite", () => {
    expect(anlagePruefen({ hoehe: 1000, seiten: [] })).toEqual(["Mindestens eine Seite erfassen."]);
  });

  it("Wandabstand nur mit Wandanschluss", () => {
    const f = anlagePruefen({ hoehe: 1000, seiten: [{ laenge: 1000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: 5, paneele: [fest] }] });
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
    expect(a && anlagePruefen(a)).toEqual(["Höhe fehlt oder ist ungültig (mm, höchstens eine Nachkommastelle)."]);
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
      hoehe: 1000,
      seiten: [
        { laenge: 1000, winkelNaechste: 0, wandLinks: null, wandRechts: null, wandabstand: null, paneele: [fest] },
        { laenge: 2000, winkelNaechste: null, wandLinks: null, wandRechts: null, wandabstand: null, paneele: [fest] },
      ],
    });
    expect(Math.round(s.seiten[1]?.bis.x ?? 0)).toBe(3000);
    expect(Math.round(s.seiten[1]?.bis.y ?? 0)).toBe(0);
  });
});
