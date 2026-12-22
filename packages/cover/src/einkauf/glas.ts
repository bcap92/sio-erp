/**
 * Glasbestellung (Ci40 «Einkauf → Glas»): Scheiben je Anlage mit Bestellmass, Bohrbildern der Verschlüsse und
 * Gruppierung gleicher Scheiben zu Positionen (wie Ci40: gleiche Breite, Höhe, Glastyp und Wärmebehandlung;
 * zusätzlich gleiche Bohrbilder, damit jede Position genau eine Zeichnung hat).
 * Bohrbilder macht der Glaslieferant (Burak 18.12.2026); sie stehen mit Zeichnung in der Bestellung.
 * Lage X: «am Griff» = Griff X des Öffnungsflügels, «fest» = festes Mass; Z: Griffhöhe oder 0.
 * Bezugskanten (ab welcher Glaskante) sind noch offen (offene Frage 49): Zeichnung misst ab linker und unterer Glaskante.
 */
import { glasBestellt, type SeiteGlas } from "../anlage/glas";
import type { AnlageEingabe } from "../anlage/index";
import type { VerschlussBearbeitung } from "../bearbeitung/verschluss";

export interface GlasBohrung {
  /** Nummer der Bearbeitungsart (Ziel Glas) */
  nummer: string;
  name: string;
  /**
   * Abstand ab der Glaskante «kante» bzw. ab Unterkante Glas, Zehntelmillimeter; null = Mass fehlt (z. B. Griff X nicht
   * erfasst). Kante = Seite, zu der der Flügel schiebt (Ci40-Montagebilder R2: 1L ab linker, 1R 75 mm ab rechter Kante,
   * Höhe 1000 ab Unterkante Glas).
   */
  x: number | null;
  kante: "links" | "rechts";
  z: number | null;
}

export interface GlasScheibe {
  /** 1-basiert */
  seite: number;
  paneel: number;
  /** Kurzname für Zeichnung und Etikett, z. B. «S1-P3» */
  name: string;
  /** Bestellmass in Zehntelmillimetern (ganze mm) */
  breite: number;
  hoehe: number;
  fluegel: boolean;
  /** Name des Verschlusses, wenn die Scheibe Bohrungen dafür hat */
  verschluss: string | null;
  bohrungen: GlasBohrung[];
}

export interface VerschlussDaten {
  name: string;
  bearbeitungen: VerschlussBearbeitung[];
}

export interface ScheibenQuelle {
  eingabe: AnlageEingabe;
  glas: SeiteGlas[];
  /** Glashöhe gerechnet (Zehntelmillimeter), aus anlageHoehen */
  glasHoehe: number;
  glasRundung: number;
  /** Verschluss-Eintrag (Auswahlliste) nach Id */
  verschluss: (id: string) => VerschlussDaten | null;
  /** Name der Bearbeitungsart nach Nummer */
  bearbeitungName: (nummer: string) => string;
}

export const scheibenName = (seite: number, paneel: number) => `S${seite}-P${paneel}`;

/** Alle Scheiben einer Anlage; Seiten ohne gerechnete Glasmasse werden als offen gemeldet und fehlen in der Liste. */
export function anlageScheiben(q: ScheibenQuelle): { scheiben: GlasScheibe[]; offen: string[] } {
  const offen: string[] = [];
  const scheiben: GlasScheibe[] = [];
  const hoehe = glasBestellt(q.glasHoehe, q.glasRundung);
  q.eingabe.seiten.forEach((s, i) => {
    const g = q.glas[i];
    if (!g?.paneele) {
      offen.push(`Seite ${i + 1}: Glasmasse nicht gerechnet (${g?.offen.join(" ") || "Aufteilung geht nicht auf"}).`);
      return;
    }
    // Bohrungen je Paneel sammeln: Öffnungsflügel bekommt die Zeilen ohne «2. Flügel», sein Nachbar die übrigen
    const bohr = new Map<number, { verschluss: string; liste: GlasBohrung[] }>();
    s.paneele.forEach((p, k) => {
      if (!p.fluegel || !p.verschluss) return;
      const v = q.verschluss(p.verschluss);
      if (!v) return void offen.push(`${scheibenName(i + 1, k + 1)}: Verschluss nicht gefunden.`);
      const nachbar = p.bewegung === "links" ? k + 1 : p.bewegung === "rechts" ? k - 1 : -1;
      for (const b of v.bearbeitungen) {
        const ziel = b.zweiterFluegel ? nachbar : k;
        if (ziel < 0 || ziel >= s.paneele.length) {
          offen.push(`${scheibenName(i + 1, k + 1)}: 2. Flügel für ${q.bearbeitungName(b.nummer)} fehlt.`);
          continue;
        }
        const x = b.x === "fest" ? b.xMass : (p.griffX ?? null);
        const z = b.z === "null" ? 0 : (p.griffZ ?? null);
        if (x === null || z === null) offen.push(`${scheibenName(i + 1, k + 1)}: Griff X/Z fehlt für ${q.bearbeitungName(b.nummer)}.`);
        const e = bohr.get(ziel) ?? { verschluss: v.name, liste: [] };
        e.liste.push({ nummer: b.nummer, name: q.bearbeitungName(b.nummer), x, z, kante: p.bewegung === "rechts" ? "rechts" : "links" });
        bohr.set(ziel, e);
      }
    });
    g.paneele.forEach((pg, k) => {
      const b = bohr.get(k);
      scheiben.push({
        seite: i + 1,
        paneel: k + 1,
        name: scheibenName(i + 1, k + 1),
        breite: pg.bestellt,
        hoehe,
        fluegel: s.paneele[k]!.fluegel,
        verschluss: b?.verschluss ?? null,
        bohrungen: b?.liste ?? [],
      });
    });
  });
  return { scheiben, offen };
}

export interface GlasEintrag {
  /** Anzeige der Anlage, z. B. Projektnummer + Bezeichnung */
  anlage: string;
  glastyp: string;
  glasstaerke: number | null;
  waermebehandlung: string | null;
  scheibe: GlasScheibe;
}

export interface GlasPosition {
  pos: number;
  breite: number;
  hoehe: number;
  glastyp: string;
  glasstaerke: number | null;
  waermebehandlung: string | null;
  bohrungen: GlasBohrung[];
  scheiben: { anlage: string; name: string; fluegel: boolean; verschluss: string | null }[];
}

const bohrSchluessel = (b: GlasBohrung[]) =>
  b
    .map((x) => `${x.nummer}@${x.kante}${x.x ?? "?"}/${x.z ?? "?"}`)
    .sort()
    .join(";");

/**
 * Fasst gleiche Scheiben zu Positionen zusammen. Reihenfolge: Glastyp, Wärmebehandlung, Höhe, Breite absteigend,
 * Scheiben ohne Bohrungen vor solchen mit Bohrungen.
 */
export function glasPositionen(eintraege: GlasEintrag[]): GlasPosition[] {
  const gruppen = new Map<string, GlasPosition>();
  for (const e of eintraege) {
    const s = e.scheibe;
    const key = [e.glastyp, e.waermebehandlung ?? "", s.hoehe, s.breite, bohrSchluessel(s.bohrungen)].join("|");
    let g = gruppen.get(key);
    if (!g) {
      g = { pos: 0, breite: s.breite, hoehe: s.hoehe, glastyp: e.glastyp, glasstaerke: e.glasstaerke, waermebehandlung: e.waermebehandlung, bohrungen: s.bohrungen, scheiben: [] };
      gruppen.set(key, g);
    }
    g.scheiben.push({ anlage: e.anlage, name: s.name, fluegel: s.fluegel, verschluss: s.verschluss });
  }
  const liste = [...gruppen.values()].sort(
    (a, b) =>
      a.glastyp.localeCompare(b.glastyp) ||
      (a.waermebehandlung ?? "").localeCompare(b.waermebehandlung ?? "") ||
      b.hoehe - a.hoehe ||
      b.breite - a.breite ||
      a.bohrungen.length - b.bohrungen.length ||
      bohrSchluessel(a.bohrungen).localeCompare(bohrSchluessel(b.bohrungen)),
  );
  liste.forEach((p, i) => (p.pos = i + 1));
  return liste;
}

/** Zehntelmillimeter als mm-Text (ganze mm ohne Nachkomma), z. B. 7070 → «707», 6355 → «635.5» */
export const mmText = (z: number) => (z % 10 === 0 ? String(z / 10) : (z / 10).toFixed(1));
