/**
 * Referenzanlage R2 (von Burak am 17.12.2026 geliefert: Emmegi-Job, Ci40-Export, Werkauftrag; gefertigt, Kunde
 * anonymisiert). Ein Auftrag mit sechs Anlagen, Glas 8 mm, Leitprofil unten im Boden versenkt, oben AMP2 + ALP2.
 * L1–L4: zwei Seiten mit 90°-Ecke (Seitenteil 3 Paneele, Front 9 Paneele), am anderen Ende je ein Öffnungsflügel.
 * V1, V2: gerade, 9 Paneele, Öffnungsflügel links (V1) bzw. rechts (V2).
 * Masse in mm wie Ci40 sie ausgibt. Seitenlänge = Aussenlänge LPB2.
 * Ci40-Seiteneingaben V1/V2 (Screenshots Burak 17.12.): Abstand Wand 0/0, Winkel zur Wand 0/0, zus. Korrekturwert Länge 2.4;
 * L1 (Screenshots 17.12.): Seitenteil Korrektur 0.6, Front 2.4, Wand 0/0; Flügel je am Wandende (1L bzw. 1R).
 * V1 Teillänge oben «zus. Länge rechts» 8 mm (daher ALP2/AMP2 6395 bei Seite 6387).
 */
export interface R2Seite {
  name: string;
  /** Lage der Ecke: Gehrung 45° an diesem Ende, sonst 90° */
  ecke: "links" | "rechts" | null;
  laenge: number;
  paneele: number;
  /** Ci40 «zus. Korrekturwert Länge», wo bekannt */
  korrektur?: number;
  /** Zusatzlänge der oberen Profile (Ci40 Teillänge oben, zus. Länge links + rechts) */
  zusOben?: number;
  /** Ci40 width_theo (gleich für alle Paneele der Seite) */
  paneelBreite: number;
  /** Aussen/Innen der Profile laut Emmegi-Job */
  lpb2: { aussen: number; innen: number };
  amp2: { aussen: number; innen: number };
}

export const REFERENZ_R2: { anlage: string; seiten: R2Seite[] }[] = [
  {
    anlage: "L1",
    seiten: [
      { name: "Seitenteil links", ecke: "rechts", laenge: 1625, korrektur: 0.6, paneele: 3, paneelBreite: 529.8, lpb2: { aussen: 1625, innen: 1584 }, amp2: { aussen: 1628.4, innen: 1580.4 } },
      { name: "Front", ecke: "links", laenge: 6205, korrektur: 2.4, paneele: 9, paneelBreite: 683.96, lpb2: { aussen: 6205, innen: 6164 }, amp2: { aussen: 6208.4, innen: 6160.4 } },
    ],
  },
  {
    anlage: "L2",
    seiten: [
      { name: "Front", ecke: "rechts", laenge: 6200, paneele: 9, paneelBreite: 683.4, lpb2: { aussen: 6200, innen: 6159 }, amp2: { aussen: 6203.4, innen: 6155.4 } },
      { name: "Seitenteil rechts", ecke: "links", laenge: 1635, paneele: 3, paneelBreite: 533.13, lpb2: { aussen: 1635, innen: 1594 }, amp2: { aussen: 1638.4, innen: 1590.4 } },
    ],
  },
  {
    anlage: "L3",
    seiten: [
      { name: "Seitenteil links", ecke: "rechts", laenge: 1645, paneele: 3, paneelBreite: 536.47, lpb2: { aussen: 1645, innen: 1604 }, amp2: { aussen: 1648.4, innen: 1600.4 } },
      { name: "Front", ecke: "links", laenge: 6160, paneele: 9, paneelBreite: 678.96, lpb2: { aussen: 6160, innen: 6119 }, amp2: { aussen: 6163.4, innen: 6115.4 } },
    ],
  },
  {
    anlage: "L4",
    seiten: [
      { name: "Front", ecke: "rechts", laenge: 6225, paneele: 9, paneelBreite: 686.18, lpb2: { aussen: 6225, innen: 6184 }, amp2: { aussen: 6228.4, innen: 6180.4 } },
      { name: "Seitenteil rechts", ecke: "links", laenge: 1665, paneele: 3, paneelBreite: 543.13, lpb2: { aussen: 1665, innen: 1624 }, amp2: { aussen: 1668.4, innen: 1620.4 } },
    ],
  },
  {
    anlage: "V1",
    seiten: [{ name: "Front", ecke: null, laenge: 6387, korrektur: 2.4, zusOben: 8, paneele: 9, paneelBreite: 707.07, lpb2: { aussen: 6387, innen: 6387 }, amp2: { aussen: 6395, innen: 6395 } }],
  },
  {
    anlage: "V2",
    seiten: [{ name: "Front", ecke: null, laenge: 6304, korrektur: 2.4, paneele: 9, paneelBreite: 697.84, lpb2: { aussen: 6304, innen: 6304 }, amp2: { aussen: 6304, innen: 6304 } }],
  },
];
