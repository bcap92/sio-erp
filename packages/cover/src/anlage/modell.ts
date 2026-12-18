import { anlageSkizze, paneelBreiten, type AnlageEingabe, type PaneelBewegung } from "./index";

/**
 * 3D-Darstellung einer COVER-Anlage aus den Eingaben (vorgezogen aus C7, Wunsch Burak 17.12.2026).
 *
 * NUR DARSTELLUNG: Profile laufen über die ganze Seitenlänge, Paneele nach paneelBreiten (ohne Abzüge), Ecken werden
 * nicht korrigiert. Die echten Masse (Teillängen, Paneelbreiten, Glasmasse) rechnet erst C3 nach bestätigten
 * Regeln. Fehlen Profil- oder Glasmasse im Produktstamm, nimmt die Darstellung die Werte aus DARSTELLUNG_ERSATZ
 * und meldet das in `ersatz` – diese Werte fliessen nie in eine Berechnung.
 *
 * Koordinaten in Millimetern: x/y wie die Skizze von oben, z nach oben, 0 = Unterkante Laufprofil unten.
 */

export interface DarstellungsMasse {
  /** Laufprofil unten/oben: Breite und Höhe in Zehntelmillimetern (Produktstamm), null = unbekannt */
  untenBreite: number | null;
  untenHoehe: number | null;
  obenBreite: number | null;
  obenHoehe: number | null;
  /** Glasstärke in Zehntelmillimetern (Produktstamm), null = unbekannt */
  glasstaerke: number | null;
}

/** Ersatzwerte nur fürs Bild (mm), wenn der Produktstamm nichts hat. */
export const DARSTELLUNG_ERSATZ = { profilBreite: 60, profilHoehe: 50, glasstaerke: 10, fuge: 4, grpHoehe: 60, grpTiefe: 16 } as const;

export type KoerperArt = "laufprofil_unten" | "laufprofil_oben" | "glas" | "fluegel" | "grp" | "wand";

/** Glasrahmenprofil (GRP) oben oder unten am Paneel */
export type GrpLage = "oben" | "unten";

export interface Koerper {
  art: KoerperArt;
  /** Seite (1-basiert), bei Glas auch Paneel */
  seite: number;
  paneel?: number;
  /** nur GRP: oben oder unten am Paneel */
  lage?: GrpLage;
  /** Mittelpunkt in mm */
  mitte: { x: number; y: number; z: number };
  /** Länge entlang der Seite, Tiefe quer dazu, Höhe – in mm */
  laenge: number;
  tiefe: number;
  hoehe: number;
  /** Drehung um die senkrechte Achse (Bogenmass), 0 = entlang x */
  drehung: number;
}

export interface Pfeil {
  seite: number;
  paneel: number;
  von: { x: number; y: number; z: number };
  bis: { x: number; y: number; z: number };
}

export interface AnlageModell {
  koerper: Koerper[];
  /** Schieberichtung je beweglichem Paneel (wie die blauen Pfeile in Ci40) */
  pfeile: Pfeil[];
  /** welche Masse aus DARSTELLUNG_ERSATZ stammen */
  ersatz: string[];
  groesse: { x: number; y: number; z: number };
  mitte: { x: number; y: number; z: number };
}

const mmAus = (zehntel: number | null, ersatz: number, name: string, liste: string[]) => {
  if (zehntel !== null && zehntel > 0) return zehntel / 10;
  liste.push(name);
  return ersatz;
};

export function anlageModell(a: AnlageEingabe, m: DarstellungsMasse): AnlageModell {
  const ersatz: string[] = [];
  const E = DARSTELLUNG_ERSATZ;
  const ub = mmAus(m.untenBreite, E.profilBreite, "Breite Laufprofil unten", ersatz);
  const uh = mmAus(m.untenHoehe, E.profilHoehe, "Höhe Laufprofil unten", ersatz);
  const ob = mmAus(m.obenBreite, E.profilBreite, "Breite Laufprofil oben", ersatz);
  const oh = mmAus(m.obenHoehe, E.profilHoehe, "Höhe Laufprofil oben", ersatz);
  const gs = mmAus(m.glasstaerke, E.glasstaerke, "Glasstärke", ersatz);
  const H = a.hoehe / 10;
  const sk = anlageSkizze(a);
  const koerper: Koerper[] = [];
  const pfeile: Pfeil[] = [];

  sk.seiten.forEach((s, i) => {
    const vx = (s.bis.x - s.von.x) / 10;
    const vy = (s.bis.y - s.von.y) / 10;
    const L = Math.hypot(vx, vy);
    if (!(L > 0)) return;
    const d = Math.atan2(vy, vx);
    const ux = vx / L;
    const uy = vy / L;
    const auf = (t: number) => ({ x: s.von.x / 10 + ux * t, y: s.von.y / 10 + uy * t });
    const mitte = auf(L / 2);
    koerper.push({ art: "laufprofil_unten", seite: i + 1, mitte: { ...mitte, z: uh / 2 }, laenge: L, tiefe: ub, hoehe: uh, drehung: d });
    koerper.push({ art: "laufprofil_oben", seite: i + 1, mitte: { ...mitte, z: uh + H + oh / 2 }, laenge: L, tiefe: ob, hoehe: oh, drehung: d });
    const paneele = a.seiten[i]?.paneele ?? [];
    const n = paneele.length;
    if (n === 0) return;
    const breiten = (paneelBreiten(a.seiten[i]!.laenge, paneele) ?? paneele.map(() => (L * 10) / n)).map((b) => b / 10);
    let start = 0;
    paneele.forEach((p, j) => {
      const breite = breiten[j]!;
      const c = auf(start + breite / 2);
      start += breite;
      const w = Math.max(breite - E.fuge, breite * 0.5);
      koerper.push({ art: p.fluegel ? "fluegel" : "glas", seite: i + 1, paneel: j + 1, mitte: { ...c, z: uh + H / 2 }, laenge: w, tiefe: gs, hoehe: H, drehung: d });
      // GRP oben und unten am Paneel, nur zum Anwählen (Masse dazu aus anlageGlas)
      const gh = Math.min(E.grpHoehe, H / 4);
      for (const lage of ["unten", "oben"] as const) {
        const z = lage === "unten" ? uh + gh / 2 : uh + H - gh / 2;
        koerper.push({ art: "grp", seite: i + 1, paneel: j + 1, lage, mitte: { ...c, z }, laenge: w, tiefe: gs + E.grpTiefe, hoehe: gh, drehung: d });
      }
      if (p.bewegung !== "fest") {
        const richtung = p.bewegung === ("links" as PaneelBewegung) ? -1 : 1;
        const halb = w * 0.35 * richtung;
        const z = uh + H * 0.45;
        pfeile.push({
          seite: i + 1,
          paneel: j + 1,
          von: { x: c.x - ux * halb, y: c.y - uy * halb, z },
          bis: { x: c.x + ux * halb, y: c.y + uy * halb, z },
        });
      }
    });
  });

  for (const w of sk.waende) {
    const vx = (w.bis.x - w.von.x) / 10;
    const vy = (w.bis.y - w.von.y) / 10;
    const L = Math.hypot(vx, vy);
    if (!(L > 0)) continue;
    koerper.push({
      art: "wand",
      seite: 0,
      mitte: { x: (w.von.x + w.bis.x) / 20, y: (w.von.y + w.bis.y) / 20, z: (uh + H + oh) / 2 },
      laenge: L,
      tiefe: 120,
      hoehe: uh + H + oh,
      drehung: Math.atan2(vy, vx),
    });
  }

  const gx = (sk.max.x - sk.min.x) / 10;
  const gy = (sk.max.y - sk.min.y) / 10;
  const gz = uh + H + oh;
  return {
    koerper,
    pfeile,
    ersatz,
    groesse: { x: gx, y: gy, z: gz },
    mitte: { x: (sk.min.x + sk.max.x) / 20, y: (sk.min.y + sk.max.y) / 20, z: gz / 2 },
  };
}
