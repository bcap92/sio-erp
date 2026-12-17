/**
 * Referenzanlage R1 (von Burak am 17.12.2026 geliefert, aus Ci40 gerechnet und gefertigt; Kunde anonymisiert).
 * Balkon mit zwei Seiten: Seitenteil links an der Wand, Vorderfront, Leitprofil unten im Boden versenkt.
 * Quelle: Werkauftrag, Job-Datei Emmegi, Glas-XML, Ci40-Screenshots. Masse in mm, wie Ci40 sie ausgibt
 * (Hundertstel); die neue Berechnung muss diese Werte treffen (Toleranz siehe Tests).
 * Was davon als Regel bestätigt ist, steht in docs/cover/referenzanlagen.md.
 */
export const REFERENZ_R1 = {
  system: { laufprofilUnten: "LPB2", laufprofilOben: "AMP2 + ALP2", glasrahmenprofil: "GRP 2 (10 mm)", glasstaerke: 10 },
  hoehen: { lpoAussen: 2358, leitprofilOben: 110, leitprofilUnten: 58, lp: 2190, element: 2182, glas: 2147 },
  /** Ci40-Winkel zwischen den Seiten: 115° (Innenwinkel); Gehrung je Seite 57.5° */
  seiten: [
    {
      name: "Seitenteil links",
      laenge: 1293,
      paneele: 2,
      /** Ci40 «zus. Korrekturwert Länge» */
      korrektur: 0.3,
      paneelBreite: 635.63,
      glasBestellt: { breite: 635, hoehe: 2147 },
      profile: [
        { profil: "LPB2", breite: 41, aussen: 1293, innen: 1266.88, winkelLinks: 90, winkelRechts: 57.5 },
        { profil: "ALP2", breite: 41, aussen: 1293, innen: 1266.88, winkelLinks: 90, winkelRechts: 57.5 },
        { profil: "AMP2", breite: 48, aussen: 1295.17, innen: 1264.59, winkelLinks: 90, winkelRechts: 57.5 },
      ],
      grpLaengeInnen: [637.63, 636.24],
    },
    {
      name: "Vorderfront",
      laenge: 6405,
      paneele: 8,
      korrektur: 2.1,
      paneelBreite: 795.91,
      glasBestellt: { breite: 796, hoehe: 2147 },
      profile: [
        { profil: "LPB2", breite: 41, aussen: 6405, innen: 6378.88, winkelLinks: 57.5, winkelRechts: 90 },
        { profil: "ALP2", breite: 41, aussen: 6405, innen: 6378.88, winkelLinks: 57.5, winkelRechts: 90 },
        { profil: "AMP2", breite: 48, aussen: 6407.17, innen: 6376.59, winkelLinks: 57.5, winkelRechts: 90 },
      ],
    },
  ],
  /** Stangenlänge 6600; je Profil 2 Stangen (Sägeliste) */
  stangenlaenge: 6600,
} as const;
