import { describe, expect, it } from "vitest";
import { leereAusfuehrung } from "../anlage/ausfuehrung";
import { anlageZuschnitt, type AnlageEingabe } from "../anlage/index";
import { REFERENZ_R1 } from "./r1";
import { REFERENZ_R2 } from "./r2";

const z = (mm: number) => Math.round(mm * 10);
const seite = (laenge: number, winkelNaechste: number | null, wandLinks: number | null, wandRechts: number | null) => ({
  laenge,
  winkelNaechste,
  wandLinks,
  wandRechts,
  wandabstand: null,
  korrekturJeStoss: null,
  aufteilung: "anzahl" as const,
  paneele: [{ bewegung: "fest" as const, fixBreite: null, fluegel: false, oeffnet: null }],
});

/** Kandidat (offene Frage 44): AMP2 steht aussen 3.4 mm vor; an einer Gehrung wird es um 3.4 / tan(W) länger. */
const amp2Aussen = (laenge: number, gehrungen: number[]) => laenge + gehrungen.reduce((s, w) => s + 3.4 / Math.tan((w * Math.PI) / 180), 0);

describe("Referenzanlage R2 (sechs Anlagen, 90°-Ecken und gerade)", () => {
  it("LPB2/ALP2: Zuschnitt aus den Regeln von R1 trifft alle Seiten mit Ecke", () => {
    for (const a of REFERENZ_R2.filter((x) => x.seiten.length === 2)) {
      const e: AnlageEingabe = { hoehe: 22690, ausfuehrung: leereAusfuehrung(), seiten: [seite(z(a.seiten[0]!.laenge), 900, 900, null), seite(z(a.seiten[1]!.laenge), null, null, 900)] };
      anlageZuschnitt(e, { unten: 410, oben: 410 }).forEach((s, i) => {
        expect(s.unten!.aussen).toBe(z(a.seiten[i]!.lpb2.aussen));
        expect(s.unten!.innen).toBe(z(a.seiten[i]!.lpb2.innen));
        expect([s.unten!.links!.winkel, s.unten!.rechts!.winkel]).toEqual(a.seiten[i]!.ecke === "rechts" ? [900, 450] : [450, 900]);
      });
    }
  });

  it("Kandidat AMP2: + 3.4 / tan(Gehrung) je Gehrungsende, innen = aussen − 48 / tan; trifft R1 und R2", () => {
    for (const a of REFERENZ_R2)
      for (const s of a.seiten) {
        const aussen = amp2Aussen(s.laenge + (s.zusOben ?? 0), s.ecke ? [45] : []);
        expect(Math.abs(aussen - s.amp2.aussen)).toBeLessThan(0.01);
        expect(Math.abs(aussen - (s.ecke ? 48 : 0) - s.amp2.innen)).toBeLessThan(0.01);
      }
    for (const s of REFERENZ_R1.seiten) {
      const amp = s.profile.find((p) => p.profil === "AMP2")!;
      expect(Math.abs(amp2Aussen(s.laenge, [57.5]) - amp.aussen)).toBeLessThan(0.01);
    }
  });

  it("Zweites Profil oben im Zuschnitt (Versatz 3.4, Breite 48): AMP2 von R2 L1–L4 aussen und innen auf 0.1 mm", () => {
    for (const a of REFERENZ_R2.filter((x) => x.seiten.length === 2)) {
      const e: AnlageEingabe = { hoehe: 22690, ausfuehrung: leereAusfuehrung(), seiten: [seite(z(a.seiten[0]!.laenge), 900, 900, null), seite(z(a.seiten[1]!.laenge), null, null, 900)] };
      anlageZuschnitt(e, { unten: 410, oben: 410, oben2: { breite: 480, versatz: 34 } }).forEach((s, i) => {
        expect(s.oben2!.aussen).toBe(z(a.seiten[i]!.amp2.aussen));
        expect(s.oben2!.innen).toBe(z(a.seiten[i]!.amp2.innen));
      });
    }
    // ohne zweites Profil kein Eintrag; Versatz fehlt → gemeldet
    expect(anlageZuschnitt({ hoehe: 22690, ausfuehrung: leereAusfuehrung(), seiten: [seite(16250, null, 900, 900)] }, { unten: 410, oben: 410 })[0]!.oben2).toBeUndefined();
    const ohne = anlageZuschnitt({ hoehe: 22690, ausfuehrung: leereAusfuehrung(), seiten: [seite(16250, null, 900, 900)] }, { unten: 410, oben: 410, oben2: { breite: 480, versatz: null } })[0]!;
    expect([ohne.oben2, ohne.offen.some((o) => o.includes("Versatz"))]).toEqual([null, true]);
  });

  it("V1: Zusatzlänge oben rechts 8 mm verlängert nur die oberen Profile", () => {
    const v1 = REFERENZ_R2.find((a) => a.anlage === "V1")!.seiten[0]!;
    const e: AnlageEingabe = { hoehe: 22460, ausfuehrung: leereAusfuehrung(), seiten: [{ ...seite(z(v1.laenge), null, 900, 900), zusLaengeObenRechts: z(v1.zusOben!) }] };
    const [s] = anlageZuschnitt(e, { unten: 410, oben: 410 });
    expect([s!.unten!.aussen, s!.unten!.innen]).toEqual([z(v1.lpb2.aussen), z(v1.lpb2.innen)]);
    expect([s!.oben!.aussen, s!.oben!.innen]).toEqual([z(v1.amp2.aussen), z(v1.amp2.innen)]);
  });

  it("Gerade Seiten V1/V2 (Wand 0, Korrektur 2.4): Ci40-Formel ohne Eckkorrektur liegt 6.0 mm daneben (Frage 44b)", () => {
    for (const a of REFERENZ_R2.filter((x) => x.seiten.length === 1)) {
      const s = a.seiten[0]!;
      const ci40 = (s.laenge - s.paneele * 2 * 1.5 - s.korrektur!) / s.paneele;
      // Ci40 (L − n·2·1.5 − Korrektur) / n gäbe die Breite 6.0 mm / n zu schmal; Paneele sind breiter
      expect(Math.abs((s.paneelBreite - ci40) * s.paneele - 6.0)).toBeLessThan(0.05);
    }
  });

  it("L1: Rest nach Ci40-Formel (Ecke + Flügelende) ist beim Seitenteil 6.0 mm grösser als bei der Front (Frage 44b)", () => {
    const l1 = REFERENZ_R2.find((a) => a.anlage === "L1")!.seiten;
    const rest = (s: (typeof l1)[number]) => s.laenge - s.paneele * s.paneelBreite - s.paneele * 2 * 1.5 - s.korrektur!;
    expect(Math.abs(rest(l1[0]!) - 26.0)).toBeLessThan(0.05);
    expect(Math.abs(rest(l1[1]!) - 19.96)).toBeLessThan(0.05);
  });

  it("Paneelbreite: Abzug von der Seitenlänge je Seitenart konstant (Regel noch offen, Frage 39/44)", () => {
    const abzug = (s: { laenge: number; paneele: number; paneelBreite: number }) => s.laenge - s.paneele * s.paneelBreite;
    const seitenteile = REFERENZ_R2.flatMap((a) => a.seiten.filter((s) => s.paneele === 3)).map(abzug);
    const fronten = REFERENZ_R2.filter((a) => a.seiten.length === 2).flatMap((a) => a.seiten.filter((s) => s.paneele === 9)).map(abzug);
    for (const d of seitenteile) expect(Math.abs(d - 35.6)).toBeLessThan(0.05);
    for (const d of fronten) expect(Math.abs(d - 49.38)).toBeLessThan(0.05);
  });
});
