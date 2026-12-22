import liste from "./ci40-vorgabewerte.json";

export interface Ci40Vorgabewert {
  schluessel: string;
  bereich: "cover_technik";
  bezeichnung: string;
  einheit: string | null;
  herkunft: string;
  /** Exakte Dezimalzahl als Text */
  wert: string;
}

/**
 * Technische COVER-Vorgabewerte, wie Ci40 sie am 24.10.2026 verwendet hat (aus dem Ci40-Protokoll), ergänzt um die
 * Zahlenwerte aus dem Export der Ci40-Datenbank vom 17.12.2026 (offene Frage 38).
 * Nur Startwerte für den Vorgabestamm: ungeprüft, im neuen System verwaltbar (ADR 0007).
 */
export const CI40_VORGABEWERTE = liste as Ci40Vorgabewert[];

/**
 * COVER-Vorgaben, die SIO für das neue System festgelegt hat (nicht aus Ci40). Werden wie die Ci40-Werte
 * eingespielt und sind danach im Vorgabestamm verwaltbar.
 */
export const COVER_VORGABEN: Ci40Vorgabewert[] = [
  {
    schluessel: "cover.paneel_max_breite",
    bereich: "cover_technik",
    bezeichnung: "Paneelbreite höchstens (automatische Aufteilung)",
    einheit: "mm",
    herkunft: "Burak 17.12.2026",
    wert: "800",
  },
  {
    schluessel: "cover.korrektur_je_stoss",
    bereich: "cover_technik",
    bezeichnung: "Korrektur Länge je Elementstoss (wird vor dem Aufteilen abgezogen)",
    einheit: "mm",
    herkunft: "Burak 17.12.2026 (Referenzanlage R1: 1 × 0.3 bei 2, 7 × 0.3 bei 8 Paneelen)",
    wert: "0.3",
  },
  {
    schluessel: "cover.grp_ueberstand",
    bezeichnung: "Überstand GRP über das Glas, je Ende (GRP = Glas + 2 × Überstand)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 17.12.2026 (GRP an den Enden bündig); 1.0 mm aus Glas-XML R2 (GRP = Glas + 2.0)",
    wert: "1.0",
  },
  {
    schluessel: "cover.luft_wandende",
    bezeichnung: "Luft am Ende der Anlage zwischen Laufprofil-Ende und GRP (je Ende, nicht an Ecken)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (wie Ci40; Glas-XML R2 V1/V2)",
    wert: "1.5",
  },
  {
    schluessel: "cover.abzug_ecke_mass",
    bezeichnung: "Eckmass Glasabzug an einer Ecke nach innen (Abzug je Seite = Wert / tan Gehrung + Glasabstand / sin Gehrung − Glasabstand)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Regel (Abstand Systemlinie + GRP-Mitte bis Innenseite Glas − Fase), Burak 18.12.2026; R2 90°-Ecke: Abzug 27.5",
    wert: "26.7",
  },
  {
    schluessel: "cover.glas_fase",
    bezeichnung: "Fasenbreite Glas (für den Glasabzug an Ecken nach aussen)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Vorgabe 9 «Fasenbreite Glas»; Burak 18.12.2026 (Ci40-Formel für Ecken)",
    wert: "1.2",
  },
  {
    schluessel: "cover.glas_rundung",
    bezeichnung: "Glas bestellt: ab diesem Nachkommawert auf ganze mm aufrunden, sonst abrunden",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Vorgabe 81; bestätigt durch R1 und R2 (alle Glasbreiten)",
    wert: "0.7",
  },
  {
    schluessel: "cover.abzug_element_hoehe",
    bezeichnung: "Elementhöhe = eingegebene Höhe (wie Ci40) minus diesen Wert",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (R1: 2190 → 2182, R2 V1: 2246 → 2238)",
    wert: "8",
  },
  {
    schluessel: "cover.abzug_glas_hoehe",
    bezeichnung: "Glashöhe = Elementhöhe minus diesen Wert",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (R1 und R2: Element − 35, Glas 8 und 10 mm)",
    wert: "35",
  },
  {
    schluessel: "cover.grp_fluegel_winkel",
    bezeichnung: "GRP-Schnitt am Öffnungsflügel zur schrägen Fuge (Nachbar = 180° minus Wert)",
    bereich: "cover_technik",
    einheit: "grad",
    herkunft: "Burak 18.12.2026 (R2: alle Flügel 95°/85°)",
    wert: "95",
  },
  {
    schluessel: "cover.grp_fluegel_ueberstand",
    bezeichnung: "Überstand GRP über das Glas am Flügel, Ende zur schrägen Fuge (innen gemessen)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (R2: 1.74, auf 0.1 mm)",
    wert: "1.7",
  },
  {
    schluessel: "cover.grp_fluegel_nachbar_ueberstand",
    bezeichnung: "Überstand GRP über das Glas am Nachbarn des Flügels, Ende zur schrägen Fuge (innen gemessen)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (R2: 0.26, auf 0.1 mm)",
    wert: "0.3",
  },
  {
    schluessel: "cover.ecke_glasabstand",
    bezeichnung: "Glasabstand an der Ecke (Ci40 «Glasabstand Ecke»): für Glasabzug und GRP-Ende an Ecken nach innen",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Regel (Ecke), nachgerechnet R2 L1 45° und R1 57.5° (Burak 18.12.2026)",
    wert: "2.0",
  },
  {
    schluessel: "cover.grp_ecke_rueckmass",
    bezeichnung: "GRP an der Ecke: Rückmass (Abstand hinten GRP 3.1 + Fase Glas 1.2)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40 GRP 2 DistanceBack 3.13 + Fasenbreite Glas 1.2 (Burak 18.12.2026)",
    wert: "4.3",
  },
  {
    schluessel: "cover.oben2_versatz",
    bezeichnung: "Zweites Profil oben (AMP2): Versatz aussen vor dem Laufprofil oben (Länge aussen + Versatz / tan Gehrung je Gehrungsende)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Zuschnitt R1/R2: AMP2 an der Gehrung 3.4 / tan(Gehrung) länger als ALP2 (R1 57.5°: +2.17, R2 45°: +3.4); offene Frage 44a",
    wert: "3.4",
  },
  {
    schluessel: "cover.oben2_eckwinkel_abstand",
    bezeichnung: "Zweites Profil oben (AMP2), 90°-Ecke: Eckwinkel ab Profilende an der Ecke",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R2 Emmegi-Job: AMP2 an allen 90°-Ecken 56.4 mm (ALP2 53.1); Ci40-Bearbeitungsart 33 «Eckwinkel» 56.4",
    wert: "56.4",
  },
  {
    schluessel: "cover.grp_schnitt_tiefe",
    bezeichnung: "GRP: Tiefe am Gehrungsschnitt (Länge aussen = innen + Tiefe / tan Schnittwinkel)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026: wie Ci40 (R2 L1 Paneel 9R: innen 683.45, aussen 706.95 → 23.5)",
    wert: "23.5",
  },
  {
    schluessel: "cover.wasserschlitz_start",
    bezeichnung: "Wasserschlitze seitlich: Abstand erster und letzter Schlitz ab Ende Laufprofil unten",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Job-Dateien R1 und R2 (alle 12 Laufprofile unten: 140 mm); Ci40-Bearbeitung 14/28/29 «Anfangsabstand» 140",
    wert: "140",
  },
  {
    schluessel: "cover.wasserschlitz_abstand_max",
    bezeichnung: "Wasserschlitze seitlich: grösster Abstand zwischen zwei Schlitzen (gleichmässig verteilt)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Bearbeitung 14/28/29 «Zwischenabstand» 800 (Export 18.12.2026); R1/R2 verlangen 765.7–839.9",
    wert: "800",
  },
  {
    schluessel: "cover.wasserschlitz_abstand_stoss",
    bezeichnung: "Wasserschlitze seitlich: Abstand zum Stoss zweier Teillängen des Laufprofils unten",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Bearbeitung 14/28/29 «Abstand Verbindung» 140 (Export 18.12.2026)",
    wert: "140",
  },
  {
    schluessel: "cover.modul_abstand_kante",
    bezeichnung: "Modul oben bei Schiebepaneelen: Abstand nach der Glaskante in Schieberichtung",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (Ci40-Regel, R1-Front)",
    wert: "26",
  },
  {
    schluessel: "cover.modul_abstand_ende",
    bezeichnung: "Modul oben am Seitenende, von dem die Paneele wegschieben: Abstand ab Ende",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (Ci40-Regel, R1-Front)",
    wert: "200",
  },
  {
    schluessel: "cover.montageloch_versatz",
    bezeichnung: "Montageloch oben: Versatz neben dem Modul zur Paneelmitte hin",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Burak 18.12.2026 (Ci40-Regel, R1-Front)",
    wert: "40",
  },
  {
    schluessel: "cover.modul_abstand_wandende",
    bezeichnung: "Modul oben am Wandende, von dem die Paneele wegschieben: Abstand ab Ende (an einer Ecke gilt «Modul ab Seitenende»)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "Ci40-Regel (130 am Wandende, 200 an der Ecke); R2 V1/V2 130 mm",
    wert: "130",
  },
  {
    schluessel: "cover.drehpunkt_abstand_ende",
    bezeichnung: "Öffnungsflügel am Wandende: Drehpunkt (Scharnierverschluss) ab Seitenende, wenn AVOR keinen Drehpunkt eingibt",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R2 alle 8 Flügel 130 mm (R1 113.5 von Hand verschoben, Burak 18.12.2026)",
    wert: "130",
  },
  {
    schluessel: "cover.modul2_abstand_drehpunkt",
    bezeichnung: "Öffnungsflügel: 2. Modul ab Drehpunkt zur Seitenmitte hin",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R1 und R2 149 mm (Ci40-Code 296.4, offene Frage 47)",
    wert: "149",
  },
  {
    schluessel: "cover.modul2_ab_paneele",
    bezeichnung: "Öffnungsflügel: 2. Modul nur, wenn die Öffnungseinheit mindestens so viele Paneele hat (Flügel mitgezählt)",
    bereich: "cover_technik",
    einheit: null,
    herkunft: "Ci40-Regel (mehr als 3 Paneele); R2 3 Paneele ohne, 9 Paneele mit",
    wert: "4",
  },
  {
    schluessel: "cover.ausschnitt_abstand_glaskante",
    bezeichnung: "Öffnungsflügel: Ausschnitt/Leitteil im Leitprofil ab innerer Glaskante des Flügels zum Seitenende hin",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R1 und R2 alle 9 Flügel 24.0 mm",
    wert: "24",
  },
  {
    schluessel: "cover.modul3_abstand_ausschnitt",
    bezeichnung: "Öffnungsflügel: Alu-Modul beim Ausschnitt, Abstand ab Ausschnitt zum Seitenende hin",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R1 und R2 64.7 mm (Ci40-Code 65)",
    wert: "64.7",
  },
  {
    schluessel: "cover.scharnier_bohrung_abstand",
    bezeichnung: "Öffnungsflügel: Abstand zwischen den Bohrungen Scharnierverschluss (ab Drehpunkt zur Seitenmitte)",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R1 und R2 180 mm",
    wert: "180",
  },
  {
    schluessel: "cover.scharnier_paneele_je_bohrung",
    bezeichnung: "Öffnungsflügel: Paneele der Öffnungseinheit je Bohrung Scharnierverschluss (Anzahl aufgerundet)",
    bereich: "cover_technik",
    einheit: null,
    herkunft: "Ci40-Regel (6-/3-teilige Scharnierverschlüsse); R2 3 Paneele 1, R1/R2 8–9 Paneele 2 Bohrungen",
    wert: "6",
  },
  {
    schluessel: "cover.oeffnung_anschlag_abstand",
    bezeichnung: "Öffnungsflügel: Öffnungs-Anschlag ab Drehpunkt zum Seitenende hin",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R1 und R2 90 mm",
    wert: "90",
  },
  {
    schluessel: "cover.eckwinkel_abstand",
    bezeichnung: "90°-Ecke: Eckwinkel im Laufprofil oben und unten ab Profilende an der Ecke",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R2 alle 90°-Ecken 53.1 mm; Burak 18.12.2026 nur an 90°-Ecken",
    wert: "53.1",
  },
  {
    schluessel: "cover.eckniete_abstand",
    bezeichnung: "90°-Ecke: Niete zur Eckverbindung ab Profilende an der Ecke",
    bereich: "cover_technik",
    einheit: "mm",
    herkunft: "R2 alle 90°-Ecken 13.0 mm",
    wert: "13",
  },
];

/** Schlüssel der Vorgaben für Module und Montagelöcher bei Schiebepaneelen. */
export const MODUL_ABSTAND_KANTE = "cover.modul_abstand_kante";
export const MODUL_ABSTAND_ENDE = "cover.modul_abstand_ende";
export const MONTAGELOCH_VERSATZ = "cover.montageloch_versatz";
export const MODUL_ABSTAND_WANDENDE = "cover.modul_abstand_wandende";

/** Schlüssel der Vorgaben für Module am Öffnungsflügel. */
export const DREHPUNKT_ABSTAND_ENDE = "cover.drehpunkt_abstand_ende";
export const MODUL2_ABSTAND_DREHPUNKT = "cover.modul2_abstand_drehpunkt";
export const MODUL2_AB_PANEELE = "cover.modul2_ab_paneele";
export const AUSSCHNITT_ABSTAND_GLASKANTE = "cover.ausschnitt_abstand_glaskante";
export const MODUL3_ABSTAND_AUSSCHNITT = "cover.modul3_abstand_ausschnitt";

/** Schlüssel der Vorgaben für Scharnierverschluss und Öffnungs-Anschlag. */
export const SCHARNIER_BOHRUNG_ABSTAND = "cover.scharnier_bohrung_abstand";
export const SCHARNIER_PANEELE_JE_BOHRUNG = "cover.scharnier_paneele_je_bohrung";
export const OEFFNUNG_ANSCHLAG_ABSTAND = "cover.oeffnung_anschlag_abstand";

/** Schlüssel der Vorgaben für Eckwinkel und Niete an 90°-Ecken. */
export const ECKWINKEL_ABSTAND = "cover.eckwinkel_abstand";
export const ECKNIETE_ABSTAND = "cover.eckniete_abstand";

/** Schlüssel der Vorgaben für seitliche Wasserschlitze. */
export const WASSERSCHLITZ_START = "cover.wasserschlitz_start";
export const WASSERSCHLITZ_ABSTAND_MAX = "cover.wasserschlitz_abstand_max";
export const WASSERSCHLITZ_ABSTAND_STOSS = "cover.wasserschlitz_abstand_stoss";

/** Schlüssel der Vorgaben für die Höhen: Element = Höhe − Abzug Element, Glas = Element − Abzug Glas. */
export const ABZUG_ELEMENT_HOEHE = "cover.abzug_element_hoehe";
export const ABZUG_GLAS_HOEHE = "cover.abzug_glas_hoehe";

/** Schlüssel der Vorgaben für die schräge Fuge zwischen Öffnungsflügel und Nachbar. */
export const GRP_FLUEGEL_WINKEL = "cover.grp_fluegel_winkel";
export const GRP_FLUEGEL_UEBERSTAND = "cover.grp_fluegel_ueberstand";
export const GRP_FLUEGEL_NACHBAR_UEBERSTAND = "cover.grp_fluegel_nachbar_ueberstand";

/** Schlüssel der Vorgaben «GRP an der Ecke»: Glasabstand und Rückmass für das Ende innen bei beliebiger Gehrung. */
export const ECKE_GLASABSTAND = "cover.ecke_glasabstand";
export const GRP_ECKE_RUECKMASS = "cover.grp_ecke_rueckmass";

/** Schlüssel der Vorgabe «Zweites Profil oben: Versatz aussen». */
export const OBEN2_VERSATZ = "cover.oben2_versatz";
/** Schlüssel der Vorgabe «Zweites Profil oben: Eckwinkel ab Ecke». */
export const OBEN2_ECKWINKEL_ABSTAND = "cover.oben2_eckwinkel_abstand";

/** Schlüssel der Vorgabe «GRP: Tiefe am Gehrungsschnitt» (Differenz aussen–innen bei 45°). */
export const GRP_SCHNITT_TIEFE = "cover.grp_schnitt_tiefe";

/** Schlüssel der Vorgabe «Rundungswert Glas bestellt». */
export const GLAS_RUNDUNG = "cover.glas_rundung";

/** Schlüssel der Vorgabe «Eckmass Glasabzug» (Ecke nach innen, je Seite, siehe eckAbzug). */
export const ABZUG_ECKE_MASS = "cover.abzug_ecke_mass";

/** Schlüssel der Vorgabe «Fasenbreite Glas» (Glasabzug an Ecken nach aussen). */
export const GLAS_FASE = "cover.glas_fase";

/** Schlüssel der Vorgabe «Luft am Wandende» (je Ende einer Anlage, nicht an Ecken). */
export const LUFT_WANDENDE = "cover.luft_wandende";

/** Schlüssel der Vorgabe «Überstand GRP» je Ende. */
export const GRP_UEBERSTAND = "cover.grp_ueberstand";

/** Schlüssel der Vorgabe «Korrektur Länge je Elementstoss». */
export const KORREKTUR_JE_STOSS = "cover.korrektur_je_stoss";

/** Schlüssel der Vorgabe für die automatische Paneelaufteilung. */
export const PANEEL_MAX_BREITE = "cover.paneel_max_breite";
