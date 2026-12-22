import { describe, expect, it } from "vitest";
import { anlageBearbeitungen } from "../anlage/bearbeitungen";
import { leereAusfuehrung, type AnlageEingabe } from "../anlage/index";
import { anlageZuschnitt } from "../anlage/profile";
import { CI40_BEARBEITUNGSARTEN } from "../bearbeitung";
import { emmegiAufspannung, emmegiJob, emmegiStrichcode, emmegiVorlageFuellen, emmegiWinkel, type EmmegiAnlage } from "./emmegi";
import { anlageProfilliste } from "./profilliste";

/**
 * Referenz: Emmegi-Job der Referenzanlage R2 (Ci40 98277_1.txt), Anlage L1, Seite 1 (Seitenteil 1625, Flügel links,
 * 90°-Ecke rechts). Stopper und Führungsprofil sind noch nicht modelliert und fehlen deshalb hier.
 */
const R2_L1_S1 = [
  "S;CI;100001A;Anodisiert;ALP2;92;41;;;;;;;;;;;;;",
  "P;§;1;1625;90;90;;;;;;;;;90;45;§",
  ";",
  ...["Leitteil 508.3", "Oefnung-Anschlag 40", "Scharnierverschlussbohrung 130", "Modul 130", "Alu-Modul 130", "Modul 443.5", "Alu-Modul 443.5", "Modul 1041.5", "Modul 1425", "MoLo 90", "MoLo 403.5", "MoLo 1081.5", "MoLo 1385", "Eckwinkel 1571.9", "Niete zu Eckverbindung 1612"].map((m) => `100001 ${m}`),
  "S;CI;100001C;Anodisiert;ALP2;92;41;;;;;;;;;;;;;",
  "P;§;1;1625;90;90;;;;;;;;;90;135;§",
  ";",
  "100001 Ausschnitt innen oben 508.3",
  "S;CI;100002A;Anodisiert;AMP2;59;48;;;;;;;;;;;;;",
  "P;§;1;1628.4;90;90;;;;;;;;;90;45;§",
  ";",
  ...["Alu-Modul 130", "Alu-Modul 443.5", "MoLo 90", "MoLo 403.5", "MoLo 1081.5", "MoLo 1385", "Eckwinkel 1572"].map((m) => `100002 ${m}`),
  "S;CI;100003A;Anodisiert;LPB2;58;41;;;;;;;;;;;;;",
  "P;§;1;1625;135;90;;;;;;;;;90;90;§",
  ";",
  ...["Oefnung-Anschlag 1585", "Scharnierverschlussbohrung 1495", "MoLo 1495", "MoLo 1181.7", "MoLo 583.3", "MoLo 200", "Wasserschlitz seitlich 1485", "Wasserschlitz seitlich 812.5", "Wasserschlitz seitlich 140", "Eckwinkel 53.1", "Niete zu Eckverbindung 13"].map((m) => `100003 ${m}`),
  "S;CI;100003C;Anodisiert;LPB2;58;41;;;;;;;;;;;;;",
  "P;§;1;1625;90;90;;;;;;;;;135;90;§",
  ";",
  "100003 Ausschnitt im boden versenkt 1116.7",
];

/** Job-Zeilen in Blöcke zusammenfassen; Makro + Lage als «Nr Makro Lage», Strichcode als §; Bearbeitungen sortiert. */
function bloecke(zeilen: string[]): string[] {
  const aus: string[] = [];
  let makros: string[] = [];
  const fertig = () => {
    aus.push(...makros.sort());
    makros = [];
  };
  for (let i = 0; i < zeilen.length; i++) {
    const z = zeilen[i]!;
    if (z.startsWith("S;")) {
      fertig();
      aus.push(z);
    } else if (z.startsWith("P;")) aus.push(z.replace(/[0-9]{12}/g, "§"));
    else if (z.startsWith("M;")) {
      const lage = zeilen[++i]!.replace("X;X;", "");
      makros.push(`${z.slice(2).replace(" - ", " ")} ${lage}`);
    } else if (z === ";" && zeilen[i - 1]?.startsWith("P;")) aus.push(z);
  }
  fertig();
  return aus;
}

describe("Emmegi-Job (Ci40 WriteMillOperationsEmmegi)", () => {
  const p = (bewegung: "links" | "rechts", fluegel = false) => ({ bewegung, fixBreite: null, fluegel, oeffnet: fluegel ? ("innen" as const) : null, drehpunktX: null });
  const seite = (laenge: number, paneele: ReturnType<typeof p>[], winkelNaechste: number | null = null) => ({
    laenge, winkelNaechste, wandLinks: null, wandRechts: null, wandabstand: null, korrekturJeStoss: null, aufteilung: "anzahl" as const, paneele,
  });
  const regeln = { paneelMaxBreite: 8000, korrekturJeStoss: 3, grpUeberstand: 10, luftWandende: 15, abzugEckeMass: 267, eckeGlasabstand: 20, glasFase: 12 };
  const F = { drehpunktAbstandEnde: 1300, modul2AbstandDrehpunkt: 1490, modul2AbPaneele: 4, ausschnittAbstandGlaskante: 240, modul3AbstandAusschnitt: 647 };
  const M = { abstandKante: 260, abstandEnde: 2000, abstandWandende: 1300, versatzMontageloch: 400, fluegel: F };
  const S = { bohrungAbstand: 1800, paneeleJeBohrung: 6, anschlagAbstand: 900 };
  const E = { eckwinkelAbstand: 531, ecknieteAbstand: 130 };
  const W = { start: 1400, abstandMax: 8000, abstandStoss: 1400 };
  const l1: AnlageEingabe = {
    hoehe: 20000,
    seiten: [seite(16250, [p("links", true), p("links"), p("links")], 900), seite(62050, [...Array.from({ length: 8 }, () => p("rechts")), p("rechts", true)])],
    ausfuehrung: { ...leereAusfuehrung(), montageloecherOben: true, montageloecherUnten: true, entwaesserung: "e1" },
  };
  const breiten = { unten: 410, oben: 410, oben2: { breite: 480, versatz: 34, eckwinkel: 564 } };
  const bearb = anlageBearbeitungen(l1, breiten, W, () => true, { regeln, modul: M, scharnier: S }, E);
  const { stuecke } = anlageProfilliste(l1, anlageZuschnitt(l1, breiten), breiten, bearb, null);
  const profil = (nr: string, kurz: string, h: number, b: number) => ({ artikelnummer: nr, kurzname: kurz, ncProfil: Number(nr), hoehe: h, breite: b, oberflaeche: "Anodisiert" });
  const anlage: EmmegiAnlage = { nummer: 1, name: "L1", stuecke, profile: { oben: profil("100001", "ALP2", 920, 410), oben2: profil("100002", "AMP2", 590, 480), unten: profil("100003", "LPB2", 580, 410) } };

  it("R2 L1 Seitenteil: alle Blöcke wie Ci40 (Profile, Längen, Winkel, Aufspannung A/C, Makros, Lagen)", () => {
    const job = emmegiJob("98277", [anlage], CI40_BEARBEITUNGSARTEN);
    const zeilen = job.text.split("\r\n");
    expect(zeilen.slice(0, 2)).toEqual([";Datei für JOB erzeugt von SIO ERP", "C;Bearbeitungen;"]);
    const soll = bloecke(R2_L1_S1.flatMap((z) => (z.startsWith("1000") ? [`M;${z.split(" ")[0]} - ${z.split(" ").slice(1, -1).join(" ")}`, `X;X;${z.split(" ").at(-1)}`] : [z])));
    const ist = bloecke(zeilen).slice(0, soll.length);
    // Module und MoLo der Schiebepaneele auf 1.2 mm (Paneelteilung Ci40, siehe Test Module), alles andere genau
    const teile = (z: string) => (z.startsWith("1000") ? { text: z.replace(/ [0-9.]+$/, ""), lage: Number(z.split(" ").at(-1)) } : { text: z, lage: 0 });
    expect(ist.map((z) => teile(z).text)).toEqual(soll.map((z) => teile(z).text));
    ist.forEach((z, i) => {
      const [a, b] = [teile(z), teile(soll[i]!)];
      const toleranz = / (Modul|Alu-Modul|MoLo)$/.test(a.text) ? 1.2 : 0;
      expect(Math.abs(a.lage - b.lage), `${z} statt ${soll[i]}`).toBeLessThanOrEqual(toleranz + 1e-9);
    });
    expect(job.offen).toEqual([]);
    expect(job.text.endsWith(";\r\n")).toBe(true);
  });

  it("R2 L1 Front: Profile wie Ci40 (Längen und Winkel, Ecke links)", () => {
    const job = emmegiJob("98277", [anlage], CI40_BEARBEITUNGSARTEN);
    const p = job.text.split("\r\n").filter((z) => z.startsWith("P;")).map((z) => z.replace(/[0-9]{12}/g, "§"));
    expect(p.slice(5)).toEqual([
      "P;§;1;6205;90;90;;;;;;;;;45;90;§",
      "P;§;1;6205;90;90;;;;;;;;;135;90;§",
      "P;§;1;6208.4;90;90;;;;;;;;;45;90;§",
      "P;§;1;6205;90;135;;;;;;;;;90;90;§",
      "P;§;1;6205;90;90;;;;;;;;;90;135;§",
    ]);
  });

  it("Strichcode wie Ci40 (00 + Auftrag + Anlage + Stück), Stücke je Seite unten, zweites oben, oben", () => {
    expect(emmegiStrichcode("98277", 1, 4)).toBe("009827701004");
    const job = emmegiJob("98277", [anlage], CI40_BEARBEITUNGSARTEN);
    const codes = job.text.split("\r\n").filter((z) => z.startsWith("P;")).map((z) => z.split(";")[1]);
    // Ci40 R2: LPB2 4, AMP2 5, ALP2 6 (davor 3 andere Positionen); hier ohne andere Positionen ab 1
    expect([...new Set(codes)]).toEqual(["009827701003", "009827701002", "009827701001", "009827701006", "009827701005", "009827701004"]);
  });

  it("Regeln einzeln: Aufspannung, Winkel, Vorlage", () => {
    expect([emmegiAufspannung("C", 2), emmegiAufspannung(null, 7), emmegiAufspannung(null, 8), emmegiAufspannung("A", 3)]).toEqual([2, 2, 1, 1]);
    expect(emmegiWinkel("unten", 1, 900, 450)).toEqual({ kopfL: 1350, kopfR: 900, saegeL: 900, saegeR: 900 });
    expect(emmegiWinkel("oben", 2, 450, 900)).toEqual({ kopfL: 900, kopfR: 900, saegeL: 1350, saegeR: 900 });
    expect(emmegiVorlageFuellen("M;§lpItemnumber§ - Eckwinkel|X;X;§LocationX§§-+§53.1|;", "100001", 531)).toEqual({ zeilen: ["M;100001 - Eckwinkel", "X;X;53.1", ";"] });
    expect(emmegiVorlageFuellen("M;§lpItemnumber§ - Einlauf §locationLeftRightString§|X;X;§LocationX§|;", "1", 10)).toEqual({ fehler: "Platzhalter §locationLeftRightString§ wird im Emmegi-Job nicht unterstützt" });
  });

  it("fehlende Profildaten und Vorlagen werden gemeldet, nichts erfunden", () => {
    const ohne = { ...anlage, profile: { ...anlage.profile, oben2: { ...anlage.profile.oben2!, ncProfil: null } } };
    const job = emmegiJob("98277", [ohne], CI40_BEARBEITUNGSARTEN.filter((b) => b.nummer !== "37"));
    expect(job.offen).toContain("Laufprofil 100002: Emmegi-Profilnummer fehlt im Produktstamm.");
    expect(job.offen).toContain("Bearbeitungsart 37: keine Emmegi-Vorlage im Bearbeitungsstamm.");
    expect(job.text).not.toContain("AMP2");
    expect(emmegiJob("12345678", [], []).offen).toEqual(["Auftragscode «12345678» passt nicht in den Strichcode (höchstens 7 Ziffern)."]);
  });
});
