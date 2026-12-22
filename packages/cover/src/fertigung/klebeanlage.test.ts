import { describe, expect, it } from "vitest";
import { anlageGlas, anlageHoehen, type GlasRegeln } from "../anlage/glas";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import type { AnlageEingabe, PaneelEingabe } from "../anlage/index";
import { klebeanlageXml, klebeDateiname, klebeScheibenName, type KlebeAnlage } from "./klebeanlage";

const R: GlasRegeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12, glasRundung: 7, abzugElementHoehe: 80, abzugGlasHoehe: 350, grpFluegelWinkel: 950, grpFluegelUeberstand: 17, grpFluegelNachbarUeberstand: 3, grpEckeRueckmass: 43, grpSchnittTiefe: 235 };
const p = (bewegung: PaneelEingabe["bewegung"], fluegel = false): PaneelEingabe => ({ bewegung, fixBreite: null, fluegel, oeffnet: fluegel ? "innen" : null });
const seite = (laenge: number, paneele: PaneelEingabe[], winkelNaechste: number | null) => ({
  laenge, winkelNaechste, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele,
});

/** Referenz R2 L1 (Ci40-Glas-XML, Kunde anonymisiert): Seitenteil 3 Paneele links schiebend, Ecke 90°, Front 9 Paneele rechts schiebend. */
function r2L1(): KlebeAnlage {
  const a: AnlageEingabe = {
    hoehe: 22770,
    ausfuehrung: leereAusfuehrung(),
    seiten: [seite(16250, [p("links", true), p("links"), p("links")], 900), seite(62050, Array.from({ length: 9 }, () => p("rechts")), null)],
  };
  return {
    nummer: 1, name: "L1", anzahl: 1, seiten: a.seiten, glas: anlageGlas(a, R), hoehe: anlageHoehen(a.hoehe, R), glasRundung: 7,
    glasstaerke: 80, glastyp: "Klarglas", lieferant: "Glas AG", grpProfil: "GRP 2", oberflaecheGrpOben: "Anodisiert", oberflaecheGrpUnten: "Anodisiert",
  };
}

const wert = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);

describe("Glas-XML Klebeanlage", () => {
  it("R2 L1: Aufbau und Masse wie Ci40 (Scheiben 1L…3L, 9R…1R; 530 × 2234, Element 2269)", () => {
    const { xml, scheiben } = klebeanlageXml({ auftrag: "2026-0001-00", kunde: "Muster", objekt: "Wohnhaus" }, [r2L1()]);
    expect(scheiben).toBe(12);
    expect(wert(xml, "countElements")).toEqual(["12"]);
    expect(wert(xml, "itemName").slice(1)).toEqual([..."123"].map((n) => `${n}L Seite 1`).concat([..."987654321"].map((n) => `${n}R Seite 2`)));
    expect(wert(xml, "width").slice(0, 4)).toEqual(["530", "530", "530", "684"]);
    expect(new Set(wert(xml, "height"))).toEqual(new Set(["2234"]));
    expect(new Set(wert(xml, "heightElement"))).toEqual(new Set(["2269"]));
    expect(wert(xml, "width_theo")[0]).toBe("529.8");
    expect(wert(xml, "glassThick")[0]).toBe("8");
    // GRP: oben zuerst, Nummern durchgehend
    expect(wert(xml, "item_number").slice(0, 4)).toEqual(["1", "1", "1", "2"]);
  });

  it("R2 L1: GRP-Schnitte wie Ci40, oben gespiegelt (1L: oben 95/90, unten 90/95; 3L Ecke: oben 45/90, unten 90/45)", () => {
    const { xml } = klebeanlageXml({ auftrag: "1", kunde: "", objekt: "" }, [r2L1()]);
    const l = wert(xml, "cutAngleLeft");
    const r = wert(xml, "cutAngleRight");
    const lage = wert(xml, "location");
    expect([lage[0], l[0], r[0], lage[1], l[1], r[1]]).toEqual(["top", "95", "90", "bottom", "90", "95"]);
    // 2L: Nachbar 85° links
    expect([l[2], r[2], l[3], r[3]]).toEqual(["90", "85", "85", "90"]);
    expect([l[4], r[4], l[5], r[5]]).toEqual(["45", "90", "90", "45"]);
    // Längen innen: Ci40 532.544 / 531.057 / 529.299 → auf 0.1 mm
    expect(wert(xml, "lengthInside").filter((_, i) => i % 2 === 0).slice(0, 3)).toEqual(["532.5", "531.1", "529.3"]);
    // Abstände zur Mitte: Ci40 1L oben 266.644 / 265.900, unten gespiegelt
    const dl = wert(xml, "distanceLeft2Center");
    const dr = wert(xml, "distanceRight2Center");
    expect([dl[0], dr[0], dl[1], dr[1]]).toEqual(["266.6", "265.9", "265.9", "266.6"]);
  });

  it("Rollen und Nuten fehlen noch: leer und als offen gemeldet; Sonderzeichen werden maskiert", () => {
    const a = { ...r2L1(), name: "L1 <Süd> & Ost" };
    const { xml, offen } = klebeanlageXml({ auftrag: "1", kunde: "", objekt: "" }, [a]);
    expect(xml).toContain("<itemName>L1 &lt;Süd&gt; &amp; Ost</itemName>");
    expect(xml).toContain('<Role location="bottom left"><id /><articleNo /><description /></Role>');
    expect(xml).toContain("<slotLeft /><slotRight />");
    expect(offen.some((o) => o.includes("Rollenplan"))).toBe(true);
    expect(klebeanlageXml({ auftrag: "1", kunde: "", objekt: "" }, [{ ...a, glasstaerke: null }]).offen[0]).toContain("Glasstärke");
  });

  it("Scheibenname: feste Paneele wie in der Glasbestellung; Dateiname ohne Sonderzeichen", () => {
    expect(klebeScheibenName([p("fest"), p("links")], 2, 0)).toBe("S2-P1");
    expect(klebeDateiname({ auftrag: "2026-0001-00", kunde: "", objekt: "MFH Haus 3/B." })).toBe("2026-0001-00_MFHHaus3_B.xml");
  });

  it("Montagebilder nur für Scheiben mit Bohrungen, Nummer wie im XML (R2: Flügel 1R = Scheibe 12)", () => {
    const a = { ...r2L1(), bohrungen: (seite: number, paneel: number) => (seite === 2 && paneel === 9 ? [{ nummer: "116", name: "Drehgriff", x: 750, z: 10000, kante: "rechts" as const }] : []) };
    const { bilder } = klebeanlageXml({ auftrag: "1", kunde: "", objekt: "" }, [a]);
    expect(bilder.map((b) => [b.nummer, b.name, b.scheibe.breite, b.scheibe.hoehe])).toEqual([[12, "L1 1R Seite 2", 6840, 22340]]);
  });
});
