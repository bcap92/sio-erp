import type { AnlageEingabe } from "../anlage";
import type { SeiteGlas } from "../anlage/glas";
import type { SeiteZuschnitt } from "../anlage/profile";

/**
 * Mengengerüst einer COVER-Anlage für die Vorkalkulation (Ci40 CalculationPre: Profile, Glas, Teile).
 * Mengen in Tausendsteln der Einheit (m, m², Stk), für die Anzahl gleicher Anlagen (Ausführung «Anzahl»).
 * Preise kommen nicht von hier, sondern aus dem Artikelstamm (ADR 0007).
 *
 * Vorläufige Regeln (offene Frage 52): Laufprofile mit der Aussenlänge, GRP oben und unten je Scheibe mit der
 * grösseren von Innen-/Aussenlänge (wie Ci40), Dichtungen LP auf die Länge des Laufprofils, Rundschnur und
 * Bürstendichtungen auf die GRP-Länge, Glas mit Bestellbreite × Glashöhe.
 */

export type MengenEinheit = "m" | "m2" | "stk";

export interface MengenZeile {
  gruppe: "profil" | "glas" | "teil" | "dichtung";
  /** Artikel aus dem Artikelstamm; null = keiner hinterlegt (dann steht der Grund in offen) */
  artikelId: string | null;
  /** Herkunft für die Anzeige, z. B. «Laufprofil unten» */
  was: string;
  einheit: MengenEinheit;
  /** Tausendstel der Einheit */
  menge: number;
  /** nur Zusatzbauteile: Länge je Stück (Zehntelmillimeter), wenn angegeben */
  laengeJeStueck?: number | null;
}

export interface MengenQuelle {
  eingabe: AnlageEingabe;
  zuschnitt: SeiteZuschnitt[];
  glas: SeiteGlas[];
  /** Glashöhe in Zehntelmillimetern */
  glasHoehe: number;
  artikel: { laufprofilUnten: string; laufprofilOben: string; laufprofilOben2?: string | null; glasleiste: string; glastyp: string };
  /** Artikel eines Auswahllisten-Eintrags (Verschluss, Arretierung, Einlaufwinkel, Dichtungen); null = ohne Artikel */
  auswahlArtikel: (id: string) => string | null;
  /** Bezeichnung eines Auswahl-Eintrags für Meldungen */
  auswahlName: (id: string) => string;
}

const mmTausendstelMeter = (zehntel: number) => Math.round(zehntel / 10);

/** Mengen einer Anlage; gleiche Artikel derselben Gruppe und Einheit werden zusammengezählt. */
export function anlageMengen(q: MengenQuelle): { zeilen: MengenZeile[]; offen: string[] } {
  const { eingabe: e } = q;
  const n = e.ausfuehrung.anzahl;
  const offen: string[] = [];
  const zeilen: MengenZeile[] = [];
  const add = (z: MengenZeile) => {
    if (z.menge <= 0) return;
    const da = zeilen.find((x) => x.gruppe === z.gruppe && x.artikelId === z.artikelId && x.was === z.was && x.einheit === z.einheit && (x.laengeJeStueck ?? null) === (z.laengeJeStueck ?? null));
    if (da) da.menge += z.menge;
    else zeilen.push({ ...z });
  };
  const auswahl = (id: string | null | undefined, titel: string) => {
    if (!id) return null;
    const a = q.auswahlArtikel(id);
    if (!a) offen.push(`${titel} «${q.auswahlName(id)}» hat keinen Artikel.`);
    return a;
  };

  let lpUnten = 0;
  let lpOben = 0;
  let lpOben2 = 0;
  let grp = 0;
  let glasMm2x100 = 0;
  q.zuschnitt.forEach((s, i) => {
    if (s.unten) lpUnten += s.unten.aussen;
    if (s.oben) lpOben += s.oben.aussen;
    if (s.oben2) lpOben2 += s.oben2.aussen;
    if (!s.unten || !s.oben || (q.artikel.laufprofilOben2 && !s.oben2)) offen.push(`Seite ${i + 1}: Laufprofil nicht gerechnet.`);
  });
  q.glas.forEach((s, i) => {
    if (!s.paneele) {
      offen.push(`Seite ${i + 1}: Glas nicht gerechnet${s.offen.length ? ` (${s.offen.join(" ")})` : ""}.`);
      return;
    }
    s.paneele.forEach((p, k) => {
      glasMm2x100 += p.bestellt * q.glasHoehe;
      const l = p.grp === null ? null : Math.max(p.grp, p.grpAussen ?? p.grp);
      if (l === null) offen.push(`Seite ${i + 1}, Paneel ${k + 1}: GRP-Länge ohne Regel.`);
      else grp += 2 * l;
    });
  });

  const lp = (z: number, artikelId: string, was: string) => add({ gruppe: "profil", artikelId, was, einheit: "m", menge: mmTausendstelMeter(z) * n });
  lp(lpUnten, q.artikel.laufprofilUnten, "Laufprofil unten");
  lp(lpOben, q.artikel.laufprofilOben, "Laufprofil oben");
  if (q.artikel.laufprofilOben2) lp(lpOben2, q.artikel.laufprofilOben2, "Zweites Profil oben");
  lp(grp, q.artikel.glasleiste, "Glasrahmenprofil (GRP)");
  // Zehntelmillimeter² → m²-Tausendstel: / 100 (mm²) / 1000 (Tausendstel m² = 1000 mm²)
  add({ gruppe: "glas", artikelId: q.artikel.glastyp, was: "Glas", einheit: "m2", menge: Math.round(glasMm2x100 / 100_000) * n });

  const af = e.ausfuehrung;
  const dicht = (id: string | null, titel: string, laenge: number) => {
    const a = auswahl(id, titel);
    if (a) add({ gruppe: "dichtung", artikelId: a, was: titel, einheit: "m", menge: mmTausendstelMeter(laenge) * n });
  };
  dicht(af.dichtungLpUnten, "Dichtung LP unten", lpUnten);
  dicht(af.dichtungLpOben, "Dichtung LP oben", lpOben);
  dicht(af.rundschnurGrp, "Rundschnur GRP", grp);
  dicht(af.buersteGrpUnten, "Bürstendichtung GRP unten", grp / 2);
  dicht(af.buersteGrpOben, "Bürstendichtung GRP oben", grp / 2);

  const zusatz = (b: { artikelId: string; menge: number; laenge: number | null }) =>
    add({ gruppe: "teil", artikelId: b.artikelId, was: "Zusatzbauteil", einheit: "stk", menge: b.menge * 1000 * n, laengeJeStueck: b.laenge });
  e.seiten.forEach((s) => {
    s.zusatzbauteile?.forEach(zusatz);
    s.paneele.forEach((p) => {
      p.zusatzbauteile?.forEach(zusatz);
      for (const [feld, titel] of [["verschluss", "Verschluss"], ["arretierungOben", "Arretierung oben"], ["arretierungUnten", "Arretierung unten"], ["einlaufwinkel", "Einlaufwinkel"]] as const) {
        const a = auswahl(p[feld], titel);
        if (a) add({ gruppe: "teil", artikelId: a, was: titel, einheit: "stk", menge: 1000 * n });
      }
    });
  });
  return { zeilen, offen: [...new Set(offen)] };
}
