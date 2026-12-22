import type { CoverTeilArt } from "./index";

/**
 * COVER-Teile aus den Ci40-Stammdaten (Export der Datenbank C2025Innovator, 17.12.2026, nur aktive Einträge).
 * Ci40 ist nur Ideenquelle: Die Werte sind ein Startpunkt, den SIO prüft (offene Frage 37). Nicht übernommen:
 * kombinierte Leitprofile («AMP2+ALP2», «AMP2+ALP2+BP»), Testgläser. Werte feiner als 0,1 mm auf 0,1 mm gerundet
 * (Entscheid Burak 17.12.2026: GRP 2 Abstand hinten 3.13 -> 3.1, Mittellinie bis Glas innen 5.37 -> 5.4 mm).
 * Emmegi-Profilnummer (Ci40 LpSf EMMEGI_3/EMMEGI_1, nicht im Export) aus dem Emmegi-Job R2 (100001A/C, 100002A, 100003A/C).
 * Masse der Eigenschaften in Zehntelmillimetern, Winkel in Zehntelgrad, Gewicht in g/m.
 */
export interface Ci40Teil {
  art: CoverTeilArt;
  ci40Id: number;
  nummer: string;
  bezeichnung: string;
  einheit: "m" | "m²";
  beschaffung: "lagergefuehrt" | "auftragsbezogen";
  lagerlaengeMm: number | null;
  abwicklungMm: number | null;
  abwicklungEloxiertMm: number | null;
  lage: "unten" | "oben" | null;
  standard: boolean;
  glasstaerke?: number;
  /** Kurzname für Maschinen und Etiketten (Ci40 LpSf.Name), nur Laufprofile */
  kurzname?: string;
  eigenschaften: Record<string, number>;
  /** Werte in mm, die feiner als 0,1 mm sind und deshalb nicht übernommen werden */
  ungenau?: Record<string, number>;
}

export const CI40_TEILE: readonly Ci40Teil[] = [
  {
    "art": "laufprofil",
    "ci40Id": 1,
    "nummer": "100003",
    "bezeichnung": "Leitprofil LPB2 (unten)",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 496,
    "abwicklungEloxiertMm": 205,
    "lage": "unten",
    "standard": true,
    "kurzname": "LPB2",
    "eigenschaften": {
      "emmegi_profil": 100003,
      "breite": 410,
      "breite2": 0,
      "hoehe": 580,
      "hoehe2": 580,
      "versatz_x": 0,
      "versatz_y": 0,
      "versatz_z": 0,
      "anschlag_gruppe": 1,
      "gewicht": 1890
    }
  },
  {
    "art": "laufprofil",
    "ci40Id": 2,
    "nummer": "100002",
    "bezeichnung": "Leitprofil AMP2",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 391,
    "abwicklungEloxiertMm": 229,
    "lage": null,
    "standard": false,
    "kurzname": "AMP2",
    "eigenschaften": {
      "emmegi_profil": 100002,
      "breite": 480,
      "hoehe": 590,
      "hoehe2": 590,
      "versatz_x": 0,
      "versatz_y": 0,
      "versatz_z": 0,
      "gewicht": 1370
    }
  },
  {
    "art": "laufprofil",
    "ci40Id": 3,
    "nummer": "100001",
    "bezeichnung": "Leitprofil ALP2 (oben)",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 677,
    "abwicklungEloxiertMm": 269,
    "lage": "oben",
    "standard": false,
    "kurzname": "ALP2",
    "eigenschaften": {
      "emmegi_profil": 100001,
      "breite": 410,
      "breite2": 0,
      "hoehe": 920,
      "hoehe2": 920,
      "versatz_x": 0,
      "versatz_y": 0,
      "versatz_z": 0,
      "anschlag_gruppe": 1,
      "gewicht": 2580
    }
  },
  {
    "art": "laufprofil",
    "ci40Id": 4,
    "nummer": "100004",
    "bezeichnung": "Leitprofil BP",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 396,
    "abwicklungEloxiertMm": 150,
    "lage": null,
    "standard": false,
    "kurzname": "BP",
    "eigenschaften": {
      "breite": 120,
      "breite2": 0,
      "hoehe": 500,
      "hoehe2": 500,
      "versatz_x": 0,
      "versatz_y": 0,
      "versatz_z": 0,
      "anschlag_gruppe": 2,
      "gewicht": 1250
    }
  },
  {
    "art": "glasleiste",
    "ci40Id": 1,
    "nummer": "40860-10",
    "bezeichnung": "Glasrahmenprofil GRP 2 für 10 mm Glas",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 156,
    "abwicklungEloxiertMm": 120,
    "lage": null,
    "standard": true,
    "glasstaerke": 100,
    "eigenschaften": {
      "breite": 235,
      "hoehe": 335,
      "glastiefe": 160,
      "abstand_hinten": 31,
      "abstand_mitte_glas_innen": 54,
      "abstand_referenzlinie": 20,
      "schnittwinkel": 50,
      "gewicht": 572
    }
  },
  {
    "art": "glasleiste",
    "ci40Id": 3,
    "nummer": "40860-8",
    "bezeichnung": "Glasrahmenprofil GRP 2 für 8 mm Glas",
    "einheit": "m",
    "beschaffung": "lagergefuehrt",
    "lagerlaengeMm": 6600,
    "abwicklungMm": 156,
    "abwicklungEloxiertMm": 120,
    "lage": null,
    "standard": true,
    "glasstaerke": 80,
    "eigenschaften": {
      "breite": 235,
      "hoehe": 335,
      "glastiefe": 160,
      "abstand_hinten": 31,
      "abstand_mitte_glas_innen": 54,
      "abstand_referenzlinie": 20,
      "schnittwinkel": 50,
      "gewicht": 546
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 1,
    "nummer": "CI40-GLAS-1",
    "bezeichnung": "Bird protect 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 2,
    "nummer": "CI40-GLAS-2",
    "bezeichnung": "Extraweiss 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 3,
    "nummer": "CI40-GLAS-3",
    "bezeichnung": "Klarglas 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": true,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 5,
    "nummer": "CI40-GLAS-5",
    "bezeichnung": "Spiegelrohglas 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 6,
    "nummer": "CI40-GLAS-6",
    "bezeichnung": "Klarglas 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": true,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 7,
    "nummer": "CI40-GLAS-7",
    "bezeichnung": "Spiegelrohglas 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 8,
    "nummer": "CI40-GLAS-8",
    "bezeichnung": "Satinato extraweiss 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 9,
    "nummer": "CI40-GLAS-9",
    "bezeichnung": "Mastercarre 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 10,
    "nummer": "CI40-GLAS-10",
    "bezeichnung": "Satinato extraweiss 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 11,
    "nummer": "CI40-GLAS-11",
    "bezeichnung": "Masterpoint 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 12,
    "nummer": "CI40-GLAS-12",
    "bezeichnung": "Mastercarre 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 13,
    "nummer": "CI40-GLAS-13",
    "bezeichnung": "Masterpoint 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 14,
    "nummer": "CI40-GLAS-14",
    "bezeichnung": "Satinato 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 15,
    "nummer": "CI40-GLAS-15",
    "bezeichnung": "Extraweiss 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 16,
    "nummer": "CI40-GLAS-16",
    "bezeichnung": "Satinato 10 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 100,
      "randabstand": 20,
      "randabstand_reduziert": 20,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  },
  {
    "art": "glastyp",
    "ci40Id": 17,
    "nummer": "CI40-GLAS-17",
    "bezeichnung": "Bird protect 8 mm",
    "einheit": "m²",
    "beschaffung": "auftragsbezogen",
    "lagerlaengeMm": null,
    "abwicklungMm": null,
    "abwicklungEloxiertMm": null,
    "lage": null,
    "standard": false,
    "eigenschaften": {
      "glasstaerke": 80,
      "randabstand": 20,
      "randabstand_reduziert": 10,
      "spalt_oeffnungsfluegel": 10,
      "ueberstand_glasleiste": 10
    }
  }
];
