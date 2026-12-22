import type { AnlageEingabe } from "../anlage";
import type { ProfilBearbeitung, SeiteBearbeitungen } from "../anlage/bearbeitungen";
import type { SeiteGlas } from "../anlage/glas";
import { gehrungsAbzug, seiteEnden, type ProfilBreiten, type ProfilEnde, type SeiteZuschnitt } from "../anlage/profile";
import { zuschnittOptimieren, type ZuschnittStange } from "../zuschnitt/optimierung";

/**
 * Profilliste für die Werkstatt (Ci40 CBLProduction.SteeringProfileItemList): je Seite die Laufprofile oben und
 * unten, aufgeteilt in die Teillängen, mit Schnittwinkeln und den Bearbeitungen ab dem linken Ende des Stücks;
 * dazu die Glasrahmenprofile (GRP) je Scheibe oben und unten. Daraus die Sägeliste je Profil mit der
 * Zuschnittoptimierung (Stangenlänge aus dem Artikelstamm).
 *
 * Teillängen-Stösse werden gerade (90°) geschnitten; Bearbeitungen genau am Stoss gehören zum rechten Stück.
 * Ohne Teillängen ist das Laufprofil ein Stück; ist es länger als die Stange, wird das gemeldet (offene Frage 42).
 */

export type ProfilArt = "unten" | "oben" | "grp";
export const PROFIL_ART_TEXT: Record<ProfilArt, string> = { unten: "Laufprofil unten", oben: "Laufprofil oben", grp: "GRP" };

export interface ProfilStueck {
  art: ProfilArt;
  seite: number;
  /** Laufprofil: Nummer der Teillänge (0 = erste); GRP: Paneel */
  nr: number;
  /** Anzahl Stücke dieser Art im Profil der Seite (Teillängen) bzw. 2 beim GRP (oben und unten) */
  von: number;
  /** Bezeichnung wie auf dem Etikett, z. B. «S1 LU 1/2» oder «S1 P3 GRP» */
  name: string;
  /** Aussenlänge, Zehntelmillimeter */
  aussen: number;
  /** Innenlänge, Zehntelmillimeter; null = ohne Regel */
  innen: number | null;
  links: ProfilEnde | null;
  rechts: ProfilEnde | null;
  /** Bearbeitungen ab linkem Ende (Aussenkante) des Stücks */
  bearbeitungen: ProfilBearbeitung[];
  /** Menge (GRP: 2 je Scheibe, oben und unten; × Anzahl Anlagen) */
  menge: number;
}

const STOSS: ProfilEnde = { winkel: 900, art: "stoss" };
const KURZ: Record<"unten" | "oben", string> = { unten: "LU", oben: "LO" };

export function anlageProfilliste(
  a: AnlageEingabe,
  zuschnitt: SeiteZuschnitt[],
  breiten: ProfilBreiten,
  bearbeitungen: SeiteBearbeitungen[] | null,
  glas: SeiteGlas[] | null,
): { stuecke: ProfilStueck[]; offen: string[] } {
  const n = a.ausfuehrung.anzahl;
  const stuecke: ProfilStueck[] = [];
  const offen: string[] = [];
  a.seiten.forEach((s, i) => {
    const enden = seiteEnden(a, i);
    for (const lage of ["oben", "unten"] as const) {
      const z = zuschnitt[i]?.[lage];
      const breite = breiten[lage];
      if (!z || breite === null) {
        offen.push(`Seite ${i + 1}: ${PROFIL_ART_TEXT[lage]} ohne Zuschnitt.`);
        continue;
      }
      const teile = (lage === "unten" ? s.teillaengenUnten : s.teillaengenOben)?.length ? (lage === "unten" ? s.teillaengenUnten! : s.teillaengenOben!) : [z.aussen];
      const bearb = bearbeitungen?.[i]?.[lage] ?? [];
      const abz = (e: typeof enden.links) => (e.ende ? (e.innenKuerzer ? 1 : -1) * gehrungsAbzug(breite, e.ende.winkel) : null);
      const [aL, aR] = [abz(enden.links), abz(enden.rechts)];
      let ab = 0;
      teile.forEach((l, k) => {
        const erstes = k === 0;
        const letztes = k === teile.length - 1;
        const innen = (erstes && aL === null) || (letztes && aR === null) ? null : l - (erstes ? aL! : 0) - (letztes ? aR! : 0);
        stuecke.push({
          art: lage,
          seite: i,
          nr: k,
          von: teile.length,
          name: `S${i + 1} ${KURZ[lage]}${teile.length > 1 ? ` ${k + 1}/${teile.length}` : ""}`,
          aussen: l,
          innen,
          links: erstes ? z.links : STOSS,
          rechts: letztes ? z.rechts : STOSS,
          bearbeitungen: bearb.filter((b) => b.x >= ab && (b.x < ab + l || (letztes && b.x <= ab + l))).map((b) => ({ ...b, x: b.x - ab })),
          menge: n,
        });
        ab += l;
      });
    }
    const g = glas?.[i];
    if (!g?.paneele) offen.push(`Seite ${i + 1}: GRP ohne Glasmasse.`);
    else
      g.paneele.forEach((p, k) => {
        if (p.grp === null) {
          offen.push(`Seite ${i + 1}, Paneel ${k + 1}: GRP-Länge ohne Regel.`);
          return;
        }
        stuecke.push({
          art: "grp",
          seite: i,
          nr: k,
          von: 2,
          name: `S${i + 1} P${k + 1} GRP`,
          aussen: p.grpAussen ?? p.grp,
          innen: p.grp,
          links: p.grpLinks ? { winkel: p.grpLinks.winkel, art: p.grpLinks.winkel === 900 ? "gerade" : "ecke" } : null,
          rechts: p.grpRechts ? { winkel: p.grpRechts.winkel, art: p.grpRechts.winkel === 900 ? "gerade" : "ecke" } : null,
          bearbeitungen: [],
          menge: 2 * n,
        });
      });
  });
  return { stuecke, offen };
}

/** Schnittlänge eines Stücks für die Säge: längere Kante, auf ganze mm aufgerundet (in mm). */
export const saegeLaengeMm = (s: ProfilStueck) => Math.ceil(Math.max(s.aussen, s.innen ?? s.aussen) / 10);

export interface SaegeListe {
  art: ProfilArt;
  /** Stangenlänge in mm */
  stange: number;
  stangen: ZuschnittStange[] | null;
  /** Stücke länger als die Stange */
  zuLang: string[];
}

/** Sägeliste je Profilart mit der empfohlenen Lösung der Zuschnittoptimierung (Ci40 CuttingSolver). */
export function saegelisten(stuecke: ProfilStueck[], stangeMm: Record<ProfilArt, number | null>, zeitlimitMs = 2000): { listen: SaegeListe[]; offen: string[] } {
  const offen: string[] = [];
  const listen: SaegeListe[] = [];
  for (const art of ["unten", "oben", "grp"] as const) {
    const teile = stuecke.filter((s) => s.art === art);
    if (!teile.length) continue;
    const stange = stangeMm[art];
    if (!stange) {
      offen.push(`${PROFIL_ART_TEXT[art]}: Stangenlänge (Lagerlänge) fehlt im Artikelstamm.`);
      continue;
    }
    const zuLang = teile.filter((s) => saegeLaengeMm(s) > stange).map((s) => s.name);
    if (zuLang.length) offen.push(`${PROFIL_ART_TEXT[art]}: ${zuLang.join(", ")} länger als die Stange ${stange} mm – Teillängen erfassen.`);
    const passend = teile.filter((s) => saegeLaengeMm(s) <= stange);
    const r = passend.length ? zuschnittOptimieren([stange], passend.map((s) => ({ id: s.name, laenge: saegeLaengeMm(s), anzahl: s.menge })), { zeitlimitMs }) : null;
    listen.push({ art, stange, stangen: r?.empfehlung ?? [], zuLang });
  }
  return { listen, offen };
}
