import type { BearbeitungArt } from "../anlage/bearbeitungen";
import type { Bearbeitungsart } from "../bearbeitung";
import type { ProfilStueck } from "./profilliste";

/**
 * Emmegi-Job (Ci40 CBLMachining.WriteMillOperationsEmmegi, «NC-Daten Emmegi»): eine Textdatei je Auftrag mit allen
 * Laufprofil-Stücken der gewählten Anlagen, für die Emmegi Comet T5 (der SIO Agent legt sie in den Maschinenordner).
 *
 * Aufbau wie die Ci40-Dateien der Referenzanlagen R1/R2 (98313_1.txt, 98277_1.txt):
 * - Kopf «;Datei für JOB …» und «C;Bearbeitungen;»
 * - je Stück und Aufspannung ein Block: «S;CI;<NC-Profil><A|C>;<Oberfläche>;<Kurzname>;<Höhe>;<Breite>;…»,
 *   «P;<Strichcode>;<Menge>;<Länge>;<Kopfwinkel L>;<Kopfwinkel R>;…;<Sägewinkel L>;<Sägewinkel R>;<Strichcode>», «;»,
 *   dann je Bearbeitung die Emmegi-Vorlage aus dem Bearbeitungsstamm («M;<Artikelnr> - <Makro>», «X;X;<Lage>», «;»).
 * - Aufspannung A (Ausgangslage) und C (um die Längsachse gedreht): aus der Profillage der Vorlage, sonst C für die
 *   Bearbeitungsebenen 3, 6 und 7 (Ci40-Regel).
 * - Laufprofil unten: Lagen gespiegelt (Länge − Lage), Winkel nach Ci40 (Kopf bzw. Säge, 180° − Gehrung).
 * - Lagen im neuen System sind Endlagen (die Vorgaben enthalten die Ci40-Versätze, z. B. Eckwinkel 53.1); die
 *   Ci40-Zusätze «§-+§53.1» in den Vorlagen entfallen deshalb.
 * - Strichcode wie Ci40: 12 Stellen = Auftragscode + Anlage (2) + Stück (3), vorne mit 0 aufgefüllt (offene Frage 54).
 */

export type LaufprofilLage = "unten" | "oben" | "oben2";

/**
 * Welche Bearbeitungsart(en) des Stamms eine Bearbeitung im Job ist (Ci40-Nummer), je Profil. Aus den Job-Dateien
 * R1/R2: am Laufprofil oben gibt der Ausschnitt das Leitteil (A) und den Ausschnitt innen oben (C), unten den
 * Ausschnitt im Boden versenkt (C); Montagelöcher heissen oben und unten «MoLo».
 */
export const EMMEGI_BEARBEITUNGSART: Record<BearbeitungArt, Partial<Record<LaufprofilLage, string[]>>> = {
  wasserschlitz: { unten: ["14"] },
  modul: { oben: ["18"] },
  // Alu-Modul oben: Modulbohrung und Markierung (R2: «Modul» und «Alu-Modul» an derselben Lage), AMP2 nur Markierung
  alu_modul: { oben: ["18", "147"], oben2: ["147"] },
  montageloch: { oben: ["19"], oben2: ["19"], unten: ["26"] },
  scharnierbohrung: { oben: ["21"], unten: ["21"] },
  oeffnung_anschlag: { oben: ["12"], unten: ["12"] },
  ausschnitt: { oben: ["9", "3"], unten: ["8"] },
  eckwinkel: { oben: ["34"], oben2: ["34"], unten: ["34"] },
  eckniete: { oben: ["37"], unten: ["37"] },
};

export interface EmmegiProfil {
  /** Artikelnummer (Ci40 §lpItemnumber§) */
  artikelnummer: string;
  /** Kurzname wie ALP2 (Ci40 LpSf.Name) */
  kurzname: string | null;
  /** NC-Profilnummer ohne Aufspannung, z. B. 100001 (Ci40 EMMEGI_3 = 100001A, EMMEGI_1 = 100001C) */
  ncProfil: number | null;
  /** Querschnitt, Zehntelmillimeter */
  hoehe: number | null;
  breite: number | null;
  oberflaeche: string;
}

export interface EmmegiAnlage {
  /** Laufnummer der Anlage im Auftrag (1, 2, …) */
  nummer: number;
  name: string;
  stuecke: ProfilStueck[];
  profile: Partial<Record<LaufprofilLage, EmmegiProfil | null>>;
}

export interface EmmegiJob {
  text: string;
  /** Anzahl Blöcke (Stück × Aufspannung) */
  bloecke: number;
  offen: string[];
}

const zahl = (zehntel: number) => String(Math.round(zehntel) / 10);
const grad = (zehntel: number) => String(Math.round(zehntel) / 10);
const LAGEN: LaufprofilLage[] = ["unten", "oben2", "oben"];

/** Aufspannung einer Vorlage: 1 = A (Ausgangslage), 2 = C (gedreht). */
export function emmegiAufspannung(profilLage: string | null, ebene: number): 1 | 2 {
  if (profilLage === "A") return 1;
  if (profilLage === "C") return 2;
  return ebene === 3 || ebene === 6 || ebene === 7 ? 2 : 1;
}

/** Strichcode wie Ci40: Auftragscode + Anlage (2 Stellen) + Stück (3 Stellen), auf 12 Stellen mit 0 aufgefüllt. */
export function emmegiStrichcode(auftragscode: string, anlage: number, stueck: number): string {
  return `${auftragscode}${String(anlage).padStart(2, "0")}${String(stueck).padStart(3, "0")}`.padStart(12, "0");
}

/** Winkel für die P-Zeile (Ci40): oben Säge = Gehrung (gedreht 180° − Gehrung); unten Kopf bzw. Säge gespiegelt. */
export function emmegiWinkel(lage: LaufprofilLage, aufspannung: 1 | 2, links: number, rechts: number) {
  const w = { kopfL: 900, kopfR: 900, saegeL: 900, saegeR: 900 };
  if (lage !== "unten") {
    w.saegeL = aufspannung === 2 ? 1800 - links : links;
    w.saegeR = aufspannung === 2 ? 1800 - rechts : rechts;
  } else if (aufspannung === 1) {
    w.kopfR = 1800 - links;
    w.kopfL = 1800 - rechts;
  } else {
    w.saegeR = 1800 - links;
    w.saegeL = 1800 - rechts;
  }
  return w;
}

/** Vorlage füllen: Artikelnummer und Lage; Ci40-Zusätze «§-+§n» / «§+-§n» entfallen (Lagen sind Endlagen). */
export function emmegiVorlageFuellen(code: string, artikelnummer: string, lage: number): { zeilen: string[] } | { fehler: string } {
  const text = code
    .replace(/§LocationX§(§(?:-\+|\+-)§[0-9.]+)?/g, zahl(lage))
    .replaceAll("§lpItemnumber§", artikelnummer);
  const rest = text.match(/§[^§]*§/);
  if (rest) return { fehler: `Platzhalter ${rest[0]} wird im Emmegi-Job nicht unterstützt` };
  return { zeilen: text.split("|") };
}

export function emmegiJob(auftragscode: string, anlagen: EmmegiAnlage[], stamm: Bearbeitungsart[]): EmmegiJob {
  const offen = new Set<string>();
  const zeilen = [";Datei für JOB erzeugt von SIO ERP", "C;Bearbeitungen;"];
  let bloecke = 0;
  if (!/^[0-9]{1,7}$/.test(auftragscode)) offen.add(`Auftragscode «${auftragscode}» passt nicht in den Strichcode (höchstens 7 Ziffern).`);
  const nachNummer = new Map(stamm.map((b) => [b.nummer, b]));

  for (const a of anlagen) {
    // Stücknummer im Strichcode: je Seite unten, zweites Profil oben, oben (Ci40-Reihenfolge); Ausgabe oben zuerst
    const laufprofile = a.stuecke.filter((s): s is ProfilStueck & { art: LaufprofilLage } => s.art !== "grp");
    const nummer = new Map<ProfilStueck, number>();
    const seiten = [...new Set(laufprofile.map((s) => s.seite))];
    let n = 0;
    for (const seite of seiten) for (const lage of LAGEN) for (const s of laufprofile.filter((x) => x.seite === seite && x.art === lage)) nummer.set(s, ++n);

    for (const s of laufprofile) {
      if (!s.bearbeitungen.length) continue;
      const p = a.profile[s.art];
      const wo = `${a.name}, ${s.name}`;
      if (!p) {
        offen.add(`${a.name}: Profil «${s.art}» fehlt im System.`);
        continue;
      }
      const fehlt = [p.ncProfil === null && "Emmegi-Profilnummer", !p.kurzname && "Kurzname", p.hoehe === null && "Höhe", p.breite === null && "Breite"].filter(Boolean);
      if (fehlt.length) {
        offen.add(`Laufprofil ${p.artikelnummer}: ${fehlt.join(", ")} fehlt im Produktstamm.`);
        continue;
      }
      const bloeckeStueck: Record<1 | 2, string[]> = { 1: [], 2: [] };
      for (const b of s.bearbeitungen) {
        const nummern = EMMEGI_BEARBEITUNGSART[b.art]?.[s.art];
        if (!nummern) {
          offen.add(`${wo}: Bearbeitung «${b.art}» hat keine Emmegi-Zuordnung.`);
          continue;
        }
        const lage = s.art === "unten" ? s.aussen - b.x : b.x;
        for (const nr of nummern) {
          const art = nachNummer.get(nr);
          const ncs = art?.nc.filter((x) => x.maschine === "EMMEGI") ?? [];
          if (!art || !ncs.length) {
            offen.add(`Bearbeitungsart ${nr}${art ? ` «${art.name}»` : ""}: keine Emmegi-Vorlage im Bearbeitungsstamm.`);
            continue;
          }
          for (const nc of ncs) {
            const r = emmegiVorlageFuellen(nc.code, p.artikelnummer, lage);
            if ("fehler" in r) {
              offen.add(`Bearbeitungsart ${nr} «${art.name}»: ${r.fehler}.`);
              continue;
            }
            bloeckeStueck[emmegiAufspannung(nc.profilLage, art.ebene)].push(...r.zeilen);
          }
        }
      }
      const code = emmegiStrichcode(auftragscode, a.nummer, nummer.get(s)!);
      for (const auf of [1, 2] as const) {
        if (!bloeckeStueck[auf].length) continue;
        const w = emmegiWinkel(s.art, auf, s.links?.winkel ?? 900, s.rechts?.winkel ?? 900);
        zeilen.push(
          ["S", "CI", `${p.ncProfil}${auf === 1 ? "A" : "C"}`, p.oberflaeche, p.kurzname, zahl(p.hoehe!), zahl(p.breite!), ...Array(13).fill("")].join(";"),
          ["P", code, String(s.menge), zahl(s.aussen), grad(w.kopfL), grad(w.kopfR), ...Array(8).fill(""), grad(w.saegeL), grad(w.saegeR), code].join(";"),
          ";",
          ...bloeckeStueck[auf],
        );
        bloecke++;
      }
    }
  }
  return { text: zeilen.join("\r\n") + "\r\n", bloecke, offen: [...offen] };
}

/** Dateiname wie Ci40 («<Auftrag>_<Liste>.txt»): Projektnummer, wahlweise mit Anlagen. */
export function emmegiDateiname(auftrag: string, zusatz?: string): string {
  const sauber = (t: string) => t.replace(/[^A-Za-z0-9äöüÄÖÜ._-]+/g, "");
  return `${sauber(auftrag)}_Emmegi${zusatz ? `_${sauber(zusatz)}` : ""}.txt`;
}
