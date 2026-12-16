/**
 * Zuschnittoptimierung für Profilstangen (eindimensionales Zuschnittproblem).
 *
 * Fachliche Vorlage: Ci40 «COVERInnovator_CuttingSolver» (CuttingStock.Solve). Der Ablauf ist derselbe,
 * der Code ist neu geschrieben:
 *   1. Schranke: «First Fit» über die längste Stange, Teile absteigend sortiert, danach Stangen verkleinern
 *      (DownSize) und Teile in weniger volle Stangen umlagern (Qualify).
 *   2. Branch & Bound: alle Kombinationen von Stangenlängen, deren Summe zwischen Teilesumme und Schranke liegt,
 *      aufsteigend nach Gesamtlänge mit «Best Fit» belegt; die erste passende Kombination gewinnt.
 *   3. Bei höchstens 12 Teilen: Permutationssuche («Next Fit») nach der absolut kürzesten Lösung, mit Zeitlimit.
 *
 * Masse in ganzen Millimetern. Schnittbreite und Restlängen sind wie in Ci40 nicht berücksichtigt
 * (offene Frage, siehe docs/offene-fragen.md).
 */

export interface ZuschnittTeil {
  id: string;
  laenge: number;
  anzahl: number;
}

export interface ZuschnittStange {
  /** Verwendete Stangenlänge in mm */
  stange: number;
  /** Summe der Teile in mm */
  belegt: number;
  /** Rest in mm */
  rest: number;
  teile: { id: string; laenge: number }[];
}

export type LoesungsArt = "schranke" | "beste_kosten" | "beste_laenge" | "absolut_beste_laenge";

export interface ZuschnittErgebnis {
  /** Alle gefundenen Lösungen wie in Ci40 (null = Verfahren ohne Ergebnis) */
  loesungen: Partial<Record<LoesungsArt, ZuschnittStange[] | null>>;
  /** Empfohlene Lösung: die kürzeste Gesamtlänge, bei Gleichstand die zuletzt gefundene (genaueste) */
  empfehlung: ZuschnittStange[] | null;
}

export interface ZuschnittOptionen {
  /** Zeitlimit für Schritt 3 in Millisekunden (Ci40: 60 s) */
  zeitlimitMs?: number;
  /** Kosten je Stangenlänge (Ci40 setzt keine Kosten; dann entfällt die Kostenlösung) */
  kosten?: Record<number, number>;
}

interface Teil {
  id: string;
  laenge: number;
}

interface Bin {
  stange: number;
  kosten: number;
  belegt: number;
  rest: number;
  teile: Teil[];
  abfragbar: boolean;
}

interface Zweig {
  laenge: number;
  kosten: number;
  stangen: number[];
  stangenKosten: number[];
}

interface Lager {
  laenge: number;
  kosten: number;
}

const MAX_STANGENARTEN = 7; // Ci40 rechnet Branch & Bound für höchstens 7 verschiedene Stangenlängen

function neuerBin(stange: number, kosten: number): Bin {
  return { stange, kosten, belegt: 0, rest: stange, teile: [], abfragbar: true };
}

function zuteilen(bin: Bin, teil: Teil) {
  bin.teile.push(teil);
  bin.belegt += teil.laenge;
  bin.rest -= teil.laenge;
}

function entfernen(bin: Bin, teil: Teil) {
  bin.belegt -= teil.laenge;
  bin.rest += teil.laenge;
  const i = bin.teile.indexOf(teil);
  if (i >= 0) bin.teile.splice(i, 1);
}

/** Bester Bin nach «Best Fit»: kleinster Rest, der das Teil noch aufnimmt; bei Gleichstand der erste. */
function besterBin(bins: Bin[], laenge: number, nurAbfragbare = false): Bin | undefined {
  let best: Bin | undefined;
  for (const b of bins) {
    if (nurAbfragbare && !b.abfragbar) continue;
    if (b.rest >= laenge && (best === undefined || b.rest < best.rest)) best = b;
  }
  return best;
}

function verkleinern(loesung: Bin[], lagerAbsteigend: Lager[]) {
  for (const bin of loesung) {
    if (bin.rest <= 0) continue;
    for (let i = lagerAbsteigend.length - 1; i >= 0; i--) {
      const l = lagerAbsteigend[i]!;
      if (bin.belegt <= l.laenge) {
        bin.stange = l.laenge;
        bin.kosten = l.kosten;
        bin.rest = bin.stange - bin.belegt;
        break;
      }
    }
  }
}

/** Teile von hinten nach vorne in vollere Stangen umlagern, leere Stangen entfernen. */
function qualifizieren(loesung: Bin[]): Bin[] {
  for (let i = loesung.length - 1; i > 0; i--) {
    const quelle = loesung[i]!;
    quelle.abfragbar = false;
    for (let j = 0; j < quelle.teile.length; j++) {
      const teil = quelle.teile[j]!;
      const ziel = besterBin(loesung, teil.laenge, true);
      if (ziel) {
        zuteilen(ziel, teil);
        entfernen(quelle, teil);
        j--;
      }
    }
  }
  return loesung.filter((b) => b.teile.length > 0);
}

function summeStangen(l: Bin[] | null | undefined): number {
  return l ? l.reduce((s, b) => s + b.stange, 0) : 0;
}

function firstFit(teile: Teil[], lager: Lager[]): Bin[] {
  const groesste = lager[0]!;
  let loesung: Bin[] = [neuerBin(groesste.laenge, groesste.kosten)];
  for (const teil of teile) {
    const letzte = loesung[loesung.length - 1]!;
    if (teil.laenge <= letzte.rest) {
      zuteilen(letzte, teil);
      continue;
    }
    const erste = loesung.find((b) => b.rest >= teil.laenge);
    if (erste) zuteilen(erste, teil);
    else {
      const neu = neuerBin(groesste.laenge, groesste.kosten);
      loesung.push(neu);
      zuteilen(neu, teil);
    }
  }
  verkleinern(loesung, lager);
  loesung = qualifizieren(loesung);
  verkleinern(loesung, lager);
  return loesung;
}

function zweige(lager: Lager[], untergrenze: number, schranke: number): Zweig[] {
  if (lager.length > MAX_STANGENARTEN) return [];
  const max = lager.map((l) => Math.ceil(schranke / l.laenge));
  const ergebnis: Zweig[] = [];
  const anzahl = new Array<number>(lager.length).fill(0);
  const rekursiv = (k: number) => {
    if (k === lager.length) {
      const laenge = anzahl.reduce((s, c, i) => s + c * lager[i]!.laenge, 0);
      if (laenge >= untergrenze && laenge < schranke) {
        const stangen: number[] = [];
        const stangenKosten: number[] = [];
        anzahl.forEach((c, i) => {
          for (let n = 0; n < c; n++) {
            stangen.push(lager[i]!.laenge);
            stangenKosten.push(lager[i]!.kosten);
          }
        });
        ergebnis.push({ laenge, kosten: anzahl.reduce((s, c, i) => s + c * lager[i]!.kosten, 0), stangen, stangenKosten });
      }
      return;
    }
    for (let c = 0; c <= max[k]!; c++) {
      anzahl[k] = c;
      rekursiv(k + 1);
    }
  };
  rekursiv(0);
  return ergebnis;
}

function bestFit(zweigliste: Zweig[], teile: Teil[]): Bin[] | null {
  for (const zweig of zweigliste) {
    let k = 0;
    const loesung: Bin[] = [neuerBin(zweig.stangen[0]!, zweig.stangenKosten[0]!)];
    let zugeteilt = 0;
    for (const teil of teile) {
      const letzte = loesung[loesung.length - 1]!;
      if (teil.laenge <= letzte.rest) {
        zuteilen(letzte, teil);
        zugeteilt++;
        continue;
      }
      const ziel = besterBin(loesung, teil.laenge);
      if (ziel) {
        zuteilen(ziel, teil);
        zugeteilt++;
        continue;
      }
      k++;
      if (k === zweig.stangen.length || teil.laenge > zweig.stangen[k]!) break;
      const neu = neuerBin(zweig.stangen[k]!, zweig.stangenKosten[k]!);
      loesung.push(neu);
      zuteilen(neu, teil);
      zugeteilt++;
    }
    if (zugeteilt === teile.length) return qualifizieren(loesung);
  }
  return null;
}

function naechstePermutation(p: number[]): boolean {
  let i = p.length - 1;
  while (i > 0 && p[i - 1]! >= p[i]!) i--;
  if (i === 0) return false;
  let j = p.length - 1;
  while (p[j]! <= p[i - 1]!) j--;
  [p[i - 1], p[j]] = [p[j]!, p[i - 1]!];
  for (let a = i, b = p.length - 1; a < b; a++, b--) [p[a], p[b]] = [p[b]!, p[a]!];
  return true;
}

/** Schritt 3: alle Reihenfolgen der Teile durchprobieren («Next Fit»), bis eine in die Stangen des Zweigs passt. */
function nextFit(zweig: Zweig, teileAufsteigend: Teil[], deadline: number): Bin[] | null | "zeit" {
  const stangen = [...zweig.stangen].sort((a, b) => a - b);
  if (teileAufsteigend[teileAufsteigend.length - 1]!.laenge > stangen[stangen.length - 1]!) return null;
  const reihenfolge = teileAufsteigend.map((_, i) => i);
  for (;;) {
    if (Date.now() > deadline) return "zeit";
    const loesung = stangen.map((s, i) => neuerBin(s, zweig.stangenKosten[i]!));
    let k = 0;
    let passt = true;
    for (const idx of reihenfolge) {
      const teil = teileAufsteigend[idx]!;
      if (loesung[k]!.rest >= teil.laenge) zuteilen(loesung[k]!, teil);
      else if (k <= loesung.length - 2 && loesung[k + 1]!.rest >= teil.laenge) zuteilen(loesung[++k]!, teil);
      else {
        passt = false;
        break;
      }
    }
    if (passt) return qualifizieren(loesung);
    if (!naechstePermutation(reihenfolge)) return null;
  }
}

function ausgabe(l: Bin[] | null): ZuschnittStange[] | null {
  return l
    ? l.map((b) => ({ stange: b.stange, belegt: b.belegt, rest: b.rest, teile: b.teile.map((t) => ({ id: t.id, laenge: t.laenge })) }))
    : null;
}

export function zuschnittOptimieren(stangenlaengen: number[], teileEingabe: ZuschnittTeil[], optionen: ZuschnittOptionen = {}): ZuschnittErgebnis {
  for (const x of [...stangenlaengen, ...teileEingabe.map((t) => t.laenge)]) {
    if (!Number.isSafeInteger(x)) throw new RangeError(`Längen in ganzen Millimetern erwartet, erhalten: ${x}`);
  }
  const lager: Lager[] = stangenlaengen
    .filter((s) => s > 0)
    .map((laenge) => ({ laenge, kosten: optionen.kosten?.[laenge] ?? 0 }))
    .sort((a, b) => b.laenge - a.laenge);
  const teile: Teil[] = [];
  for (const t of teileEingabe) {
    const teil = { id: t.id, laenge: t.laenge };
    for (let n = 0; n < t.anzahl; n++) if (t.laenge > 0) teile.push(teil);
  }
  // Ci40 verwendet als untere Grenze die Summe der Teillängen OHNE Anzahl (übernommen, schränkt nur weniger ein).
  const untergrenze = teileEingabe.reduce((s, t) => s + t.laenge, 0);

  const loesungen: ZuschnittErgebnis["loesungen"] = {};
  if (teile.length === 0 || lager.length === 0) return { loesungen, empfehlung: null };

  teile.sort((a, b) => b.laenge - a.laenge);
  if (teile[0]!.laenge > lager[0]!.laenge) return { loesungen, empfehlung: null };

  const schranke = firstFit(teile, lager);
  loesungen.schranke = ausgabe(schranke);
  const schrankenLaenge = summeStangen(schranke);

  const liste = zweige(lager, untergrenze, schrankenLaenge);
  if (liste.length > 0) {
    liste.sort((a, b) => a.kosten - b.kosten);
    if (liste[0]!.kosten > 0) loesungen.beste_kosten = ausgabe(bestFit(liste, teile));
    liste.sort((a, b) => a.laenge - b.laenge);
    const besteLaenge = bestFit(liste, teile);
    loesungen.beste_laenge = ausgabe(besteLaenge);
    const absolutBeste = liste[0]!.laenge;
    const kandidat = summeStangen(besteLaenge);
    if (!((kandidat > 0 && absolutBeste >= kandidat) || teile.length > 12)) {
      const deadline = Date.now() + (optionen.zeitlimitMs ?? 60_000);
      const aufsteigend = [...teile].sort((a, b) => a.laenge - b.laenge);
      for (const zweig of liste.filter((z) => z.laenge <= absolutBeste)) {
        const r = nextFit(zweig, aufsteigend, deadline);
        if (r === "zeit") break;
        if (r) {
          loesungen.absolut_beste_laenge = ausgabe(r);
          break;
        }
      }
    }
  }

  const kandidaten = [loesungen.schranke, loesungen.beste_laenge, loesungen.absolut_beste_laenge].filter(
    (l): l is ZuschnittStange[] => Array.isArray(l),
  );
  const empfehlung = kandidaten.reduce<ZuschnittStange[] | null>(
    (best, l) => (best === null || l.reduce((s, b) => s + b.stange, 0) <= best.reduce((s, b) => s + b.stange, 0) ? l : best),
    null,
  );
  return { loesungen, empfehlung };
}
