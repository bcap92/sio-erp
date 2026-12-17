import { describe, expect, it } from "vitest";
import { REFERENZ_R1 } from "./r1";

/** Innenlänge eines Profils: Aussenlänge minus Profilbreite / tan(Schnittwinkel) je Gehrungsende. */
function innen(aussen: number, breite: number, links: number, rechts: number): number {
  const abzug = (w: number) => (w === 90 ? 0 : breite / Math.tan((w * Math.PI) / 180));
  return aussen - abzug(links) - abzug(rechts);
}

describe("Referenzanlage R1", () => {
  it("Gehrung = halber Ci40-Winkel zwischen den Seiten (115° -> 57.5°)", () => {
    expect(REFERENZ_R1.seiten[0].profile[0].winkelRechts).toBe(115 / 2);
    expect(REFERENZ_R1.seiten[1].profile[0].winkelLinks).toBe(115 / 2);
  });
  it("Seitenlänge = Aussenlänge LPB2/ALP2 (Entscheid Aussenmass)", () => {
    for (const s of REFERENZ_R1.seiten) for (const p of s.profile) if (p.profil !== "AMP2") expect(p.aussen).toBe(s.laenge);
  });
  it("Innenlänge = Aussenlänge − Breite / tan(Schnittwinkel)", () => {
    for (const s of REFERENZ_R1.seiten)
      for (const p of s.profile) expect(Math.abs(innen(p.aussen, p.breite, p.winkelLinks, p.winkelRechts) - p.innen)).toBeLessThan(0.01);
  });
  it("Glasbestellung: Breite auf ganze mm, ab ,7 aufgerundet (Ci40-Vorgabe 81 = 0.7)", () => {
    const runden = (b: number) => (b - Math.floor(b) >= 0.7 ? Math.ceil(b) : Math.floor(b));
    for (const s of REFERENZ_R1.seiten) expect(runden(s.paneelBreite)).toBe(s.glasBestellt.breite);
  });
});
