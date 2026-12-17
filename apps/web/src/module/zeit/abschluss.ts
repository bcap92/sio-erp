import { monatsabschluss, protokoll, type Db } from "@sio/db";
import { and, eq } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { benutzerNamen, mitarbeitendeAuswahl } from "../verwaltung/benutzer";
import { darfAbsenzFreigeben } from "./absenzen";
import { tagVon } from "./berechnung";
import { darfZeitVerwalten, saldoBis, zeitraumAuswerten } from "./zeit";

/**
 * Monatsabschluss: Person bestätigt (frühestens nach Monatsende, ohne Tage «zu prüfen»), Geschäftsleitung oder
 * Buchhaltung/Personal gibt frei (nicht den eigenen Monat). Ab der Bestätigung ist der Monat gesperrt.
 * Personal kann einen Monat mit Grund wieder öffnen.
 */

const MONAT = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monatGrenzen(monat: string): { von: string; bis: string } {
  const [j, m] = monat.split("-").map(Number) as [number, number];
  const letzter = new Date(Date.UTC(j, m, 0)).getUTCDate();
  return { von: `${monat}-01`, bis: `${monat}-${String(letzter).padStart(2, "0")}` };
}

export interface MonatWerte {
  sollMinuten: number;
  istMinuten: number;
  saldoMonat: number;
  saldoKumuliert: number;
  absenzTage: Record<string, number>;
  auszahlungMinuten: number;
  zuPruefen: number;
}

/** Werte eines Monats aus der Tagesauswertung (bewilligte Absenzen an Tagen mit Soll, in Zehnteltagen). */
export async function monatWerte(db: Db, benutzerId: string, monat: string, jetzt = new Date()): Promise<MonatWerte> {
  const { von, bis } = monatGrenzen(monat);
  const tage = await zeitraumAuswerten(db, benutzerId, von, bis, jetzt);
  const absenzTage: Record<string, number> = {};
  for (const t of tage) {
    if (t.absenz?.status === "bewilligt" && t.soll > 0) absenzTage[t.absenz.art] = (absenzTage[t.absenz.art] ?? 0) + (t.absenz.halbtag ? 5 : 10);
  }
  return {
    sollMinuten: tage.reduce((s, t) => s + t.soll, 0),
    istMinuten: tage.reduce((s, t) => s + t.ist, 0),
    saldoMonat: tage.reduce((s, t) => s + t.saldo, 0),
    saldoKumuliert: await saldoBis(db, benutzerId, bis < tagVon(jetzt) ? bis : tagVon(jetzt), jetzt),
    absenzTage,
    auszahlungMinuten: -tage.flatMap((t) => t.korrekturen).filter((k) => k.art === "auszahlung" && k.status === "bewilligt").reduce((x, k) => x + k.minuten, 0),
    zuPruefen: tage.filter((t) => t.fehler.length > 0).length,
  };
}

export async function abschlussVon(db: Db, benutzerId: string, monat: string) {
  const [r] = await db.select().from(monatsabschluss).where(and(eq(monatsabschluss.benutzerId, benutzerId), eq(monatsabschluss.monat, monat))).limit(1);
  return r ?? null;
}

/** Eigenen Monat bestätigen. */
export async function monatBestaetigen(db: Db, wer: Ausfuehrend, monat: string, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!MONAT.test(monat)) return { ok: false, fehler: "Ungültiger Monat." };
  if (monat >= tagVon(jetzt).slice(0, 7)) return { ok: false, fehler: "Ein Monat lässt sich erst nach seinem Ende bestätigen." };
  const w = await monatWerte(db, wer.id, monat, jetzt);
  if (w.zuPruefen > 0) return { ok: false, fehler: `${w.zuPruefen} Tag(e) mit unpassenden Stempelungen. Bitte zuerst von der Personalabteilung korrigieren lassen.` };
  return db.transaction(async (tx) => {
    if (await abschlussVon(tx as unknown as Db, wer.id, monat)) return { ok: false, fehler: "Der Monat ist schon bestätigt." } as const;
    const { zuPruefen: _, ...werte } = w;
    await tx.insert(monatsabschluss).values({ benutzerId: wer.id, monat, status: "bestaetigt", ...werte, bestaetigtVon: wer.id, bestaetigtAm: jetzt });
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "monat_bestaetigt", objektTyp: "benutzer", objektId: wer.id, details: { monat, ...werte } });
    return { ok: true, wert: null } as const;
  });
}

/** Bestätigten Monat freigeben (GL oder Personal, nicht den eigenen). Werte werden neu festgehalten. */
export async function monatFreigeben(db: Db, wer: Ausfuehrend, benutzerId: string, monat: string, jetzt = new Date()): Promise<Ergebnis<null>> {
  if (!darfAbsenzFreigeben(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung zum Freigeben." };
  if (!MONAT.test(monat)) return { ok: false, fehler: "Ungültiger Monat." };
  if (benutzerId === wer.id) return { ok: false, fehler: "Den eigenen Monat gibt eine andere Person frei." };
  const w = await monatWerte(db, benutzerId, monat, jetzt);
  return db.transaction(async (tx) => {
    const a = await abschlussVon(tx as unknown as Db, benutzerId, monat);
    if (!a) return { ok: false, fehler: "Der Monat ist noch nicht bestätigt." } as const;
    if (a.status === "freigegeben") return { ok: false, fehler: "Der Monat ist schon freigegeben." } as const;
    const { zuPruefen: _, ...werte } = w;
    await tx
      .update(monatsabschluss)
      .set({ status: "freigegeben", ...werte, freigegebenVon: wer.id, freigegebenAm: jetzt })
      .where(and(eq(monatsabschluss.benutzerId, benutzerId), eq(monatsabschluss.monat, monat)));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "monat_freigegeben", objektTyp: "benutzer", objektId: benutzerId, details: { monat, ...werte } });
    return { ok: true, wert: null } as const;
  });
}

/** Monat wieder öffnen (Personal), mit Grund; Bestätigung und Freigabe fallen weg. */
export async function monatOeffnen(db: Db, wer: Ausfuehrend, benutzerId: string, monat: string, grund: string): Promise<Ergebnis<null>> {
  if (!darfZeitVerwalten(wer.rollen)) return { ok: false, fehler: "Keine Berechtigung für die Zeitverwaltung." };
  const g = grund.trim();
  if (!g) return { ok: false, fehler: "Grund für das Öffnen angeben." };
  return db.transaction(async (tx) => {
    const a = await abschlussVon(tx as unknown as Db, benutzerId, monat);
    if (!a) return { ok: false, fehler: "Der Monat ist nicht abgeschlossen." } as const;
    // Monate danach bleiben gültig; ihr kumulierter Saldo kann sich durch Korrekturen ändern und wird bei der nächsten Freigabe neu festgehalten.
    await tx.delete(monatsabschluss).where(and(eq(monatsabschluss.benutzerId, benutzerId), eq(monatsabschluss.monat, monat)));
    await tx.insert(protokoll).values({ benutzerId: wer.id, aktion: "monat_geoeffnet", objektTyp: "benutzer", objektId: benutzerId, details: { monat, grund: g, vorher: a.status } });
    return { ok: true, wert: null } as const;
  });
}

/** Übersicht eines Monats für GL/Personal: alle Personen mit Werten und Status. */
export async function monatsuebersicht(db: Db, monat: string, jetzt = new Date()) {
  const personen = await mitarbeitendeAuswahl(db);
  const abschluesse = await db.select().from(monatsabschluss).where(eq(monatsabschluss.monat, monat));
  const namen = await benutzerNamen(db, abschluesse.flatMap((a) => [a.bestaetigtVon, a.freigegebenVon].filter((x): x is string => !!x)));
  return Promise.all(
    personen.map(async (p) => {
      const a = abschluesse.find((x) => x.benutzerId === p.id) ?? null;
      const werte = a ?? (await monatWerte(db, p.id, monat, jetzt));
      return {
        id: p.id,
        name: p.name,
        status: a?.status ?? ("offen" as const),
        freigegebenVon: a?.freigegebenVon ? (namen.get(a.freigegebenVon) ?? null) : null,
        sollMinuten: werte.sollMinuten,
        istMinuten: werte.istMinuten,
        saldoMonat: werte.saldoMonat,
        saldoKumuliert: werte.saldoKumuliert,
        absenzTage: werte.absenzTage,
        auszahlungMinuten: werte.auszahlungMinuten,
        zuPruefen: a ? 0 : (werte as MonatWerte).zuPruefen,
      };
    }),
  );
}
