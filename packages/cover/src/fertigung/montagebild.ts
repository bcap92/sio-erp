/**
 * Montagebild je Scheibe für die Klebeanlage (Ci40 Reiter «XML Montage»: CreateGlassView2D, Datei
 * «Auftrag_Scheibennummer.bmp» neben dem Glas-XML). Ci40 schreibt ein Bild nur für Scheiben mit Bearbeitung
 * (Bohrbild, Eckausschnitt). Wie Ci40: 950 × 2200 Pixel, schwarz auf weiss, Glas mit Breite unten, Höhe rechts,
 * je Bohrung Abstand ab der Kante (oben) und ab Unterkante (senkrecht). Im Unterschied zu Ci40 massstäblich.
 * Ohne Bibliothek gezeichnet (Linien und Ziffern als Striche), damit es auf jedem Server gleich aussieht.
 */
import type { GlasBohrung } from "../einkauf/glas";

export const BILD_BREITE = 950;
export const BILD_HOEHE = 2200;

export interface MontageScheibe {
  /** Bestellmass, Zehntelmillimeter */
  breite: number;
  hoehe: number;
  bohrungen: GlasBohrung[];
}

type P = [number, number];

/** Ziffern als Linienzüge im Feld 1 × 1 (y nach oben). */
const ZIFFERN: Record<string, P[][]> = {
  "0": [[[0, 0.15], [0, 0.85], [0.15, 1], [0.85, 1], [1, 0.85], [1, 0.15], [0.85, 0], [0.15, 0], [0, 0.15]]],
  "1": [[[0.2, 0.75], [0.55, 1], [0.55, 0]], [[0.2, 0], [0.9, 0]]],
  "2": [[[0, 0.8], [0.15, 1], [0.85, 1], [1, 0.85], [1, 0.6], [0, 0], [1, 0]]],
  "3": [[[0, 0.85], [0.15, 1], [0.85, 1], [1, 0.85], [1, 0.62], [0.85, 0.5], [0.35, 0.5]], [[0.85, 0.5], [1, 0.38], [1, 0.15], [0.85, 0], [0.15, 0], [0, 0.15]]],
  "4": [[[0.75, 0], [0.75, 1], [0, 0.3], [1, 0.3]]],
  "5": [[[1, 1], [0.05, 1], [0, 0.55], [0.8, 0.58], [1, 0.42], [1, 0.15], [0.85, 0], [0.15, 0], [0, 0.15]]],
  "6": [[[0.9, 1], [0.35, 1], [0, 0.65], [0, 0.15], [0.15, 0], [0.85, 0], [1, 0.15], [1, 0.42], [0.85, 0.57], [0, 0.57]]],
  "7": [[[0, 1], [1, 1], [0.35, 0]]],
  "8": [[[0.15, 0.52], [0, 0.66], [0, 0.86], [0.15, 1], [0.85, 1], [1, 0.86], [1, 0.66], [0.85, 0.52], [0.15, 0.52], [0, 0.37], [0, 0.15], [0.15, 0], [0.85, 0], [1, 0.15], [1, 0.37], [0.85, 0.52]]],
  "9": [[[1, 0.43], [0.15, 0.43], [0, 0.58], [0, 0.85], [0.15, 1], [0.85, 1], [1, 0.85], [1, 0.35], [0.65, 0], [0.1, 0]]],
  ".": [[[0.45, 0], [0.55, 0], [0.55, 0.1], [0.45, 0.1], [0.45, 0]]],
};

class Leinwand {
  readonly px: Uint8Array;
  constructor(
    readonly b: number,
    readonly h: number,
  ) {
    this.px = new Uint8Array(b * h).fill(1);
  }
  punkt(x: number, y: number, r: number) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const xx = Math.round(x + dx);
        const yy = Math.round(y + dy);
        if (xx >= 0 && yy >= 0 && xx < this.b && yy < this.h) this.px[yy * this.b + xx] = 0;
      }
  }
  linie(a: P, e: P, dicke = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1])));
    const r = Math.max(0, Math.floor(dicke / 2));
    for (let i = 0; i <= n; i++) this.punkt(a[0] + ((e[0] - a[0]) * i) / n, a[1] + ((e[1] - a[1]) * i) / n, r);
  }
  kreis(m: P, r: number, dicke = 2) {
    const n = Math.ceil(2 * Math.PI * r);
    for (let i = 0; i < n; i++) this.punkt(m[0] + r * Math.cos((2 * Math.PI * i) / n), m[1] + r * Math.sin((2 * Math.PI * i) / n), Math.floor(dicke / 2));
  }
  /** Text mittig um m; senkrecht = um 90° gedreht (von unten nach oben lesbar). */
  text(t: string, m: P, groesse: number, senkrecht = false) {
    const zb = groesse * 0.6;
    const abstand = groesse * 0.25;
    const gesamt = t.length * zb + (t.length - 1) * abstand;
    [...t].forEach((c, i) => {
      const x0 = -gesamt / 2 + i * (zb + abstand);
      for (const zug of ZIFFERN[c] ?? []) {
        const pts = zug.map(([x, y]): P => {
          const lx = x0 + x * zb;
          const ly = groesse / 2 - y * groesse;
          return senkrecht ? [m[0] + ly, m[1] - lx] : [m[0] + lx, m[1] + ly];
        });
        for (let k = 1; k < pts.length; k++) this.linie(pts[k - 1]!, pts[k]!, 3);
      }
    });
  }
}

const mmText = (z: number) => (z % 10 === 0 ? String(z / 10) : (z / 10).toFixed(1));

/** Masslinie von a nach e mit Schrägstrichen an den Enden und Mass in der Mitte (Text auf der Seite «seite»). */
function masslinie(l: Leinwand, a: P, e: P, mass: string, seite: -1 | 1, senkrecht = a[0] === e[0] && a[1] !== e[1]) {
  l.linie(a, e, 1);
  for (const p of [a, e]) l.linie([p[0] - 10, p[1] + 10], [p[0] + 10, p[1] - 10], 2);
  const m: P = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
  const g = 40;
  if (senkrecht) l.text(mass, [m[0] + seite * (g * 0.5 + 12), m[1]], g, true);
  else l.text(mass, [m[0], m[1] + seite * (g * 0.5 + 12)], g);
}

/** Montagebild als Pixel (0 = schwarz, 1 = weiss), Zeile für Zeile von oben. */
export function montagebildPixel(s: MontageScheibe): { breite: number; hoehe: number; px: Uint8Array } {
  const l = new Leinwand(BILD_BREITE, BILD_HOEHE);
  const rand = { links: 90, rechts: 170, oben: 70, unten: 230 };
  const f = Math.min((BILD_BREITE - rand.links - rand.rechts) / s.breite, (BILD_HOEHE - rand.oben - rand.unten) / s.hoehe);
  const gb = s.breite * f;
  const gh = s.hoehe * f;
  const x0 = rand.links + (BILD_BREITE - rand.links - rand.rechts - gb) / 2;
  const y0 = rand.oben;
  const y1 = y0 + gh;
  const x1 = x0 + gb;
  l.linie([x0, y0], [x1, y0], 5);
  l.linie([x1, y0], [x1, y1], 5);
  l.linie([x1, y1], [x0, y1], 5);
  l.linie([x0, y1], [x0, y0], 5);
  // Breite unten, Höhe rechts (wie Ci40)
  l.linie([x0, y1 + 10], [x0, y1 + 140], 1);
  l.linie([x1, y1 + 10], [x1, y1 + 140], 1);
  masslinie(l, [x0, y1 + 120], [x1, y1 + 120], mmText(s.breite), 1);
  l.linie([x1 + 10, y0], [x1 + 130, y0], 1);
  l.linie([x1 + 10, y1], [x1 + 130, y1], 1);
  masslinie(l, [x1 + 110, y0], [x1 + 110, y1], mmText(s.hoehe), -1);
  s.bohrungen.forEach((b, i) => {
    if (b.x === null || b.z === null) return;
    const kx = b.kante === "rechts" ? x1 : x0;
    const bx = b.kante === "rechts" ? x1 - b.x * f : x0 + b.x * f;
    const by = y1 - b.z * f;
    l.kreis([bx, by], 9, 2);
    l.linie([bx - 16, by], [bx + 16, by], 1);
    l.linie([bx, by - 16], [bx, by + 16], 1);
    // Abstand ab Kante: kurze Masslinie über der Bohrung
    const my = by - 45 - i * 60;
    l.linie([bx, by - 12], [bx, my - 10], 1);
    masslinie(l, [Math.min(kx, bx), my], [Math.max(kx, bx), my], mmText(b.x), -1, false);
    // Höhe ab Unterkante: senkrechte Masslinie neben der Bohrung zur Glasmitte hin
    if (b.z > 0) {
      const mx = b.kante === "rechts" ? bx - 70 : bx + 70;
      l.linie([bx + (mx > bx ? 12 : -12), by], [mx + (mx > bx ? 10 : -10), by], 1);
      masslinie(l, [mx, by], [mx, y1], mmText(b.z), mx > bx ? -1 : 1, true);
    }
  });
  return { breite: BILD_BREITE, hoehe: BILD_HOEHE, px: l.px };
}

/** Windows-Bitmap 32 Bit (wie die Ci40-Dateien), unten beginnend. */
export function bmpKodieren(p: { breite: number; hoehe: number; px: Uint8Array }): Uint8Array {
  const zeile = p.breite * 4;
  const daten = zeile * p.hoehe;
  const out = new Uint8Array(54 + daten);
  const v = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, p.breite, true);
  v.setInt32(22, p.hoehe, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 32, true);
  v.setUint32(34, daten, true);
  v.setInt32(38, 3780, true);
  v.setInt32(42, 3780, true);
  for (let y = 0; y < p.hoehe; y++) {
    const ziel = 54 + (p.hoehe - 1 - y) * zeile;
    for (let x = 0; x < p.breite; x++) {
      const c = p.px[y * p.breite + x] ? 255 : 0;
      const i = ziel + x * 4;
      out[i] = c;
      out[i + 1] = c;
      out[i + 2] = c;
      out[i + 3] = 255;
    }
  }
  return out;
}

/** Ci40 schreibt ein Montagebild nur für Scheiben mit Bearbeitung. */
export const brauchtMontagebild = (s: MontageScheibe) => s.bohrungen.length > 0;

export const montagebildDateiname = (auftrag: string, scheibe: number) => `${auftrag.replace(/[^\w-]/g, "")}_${scheibe}.bmp`;
