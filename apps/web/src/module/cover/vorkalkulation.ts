import { anlageGlas, anlageHoehen, anlageMengen, anlageZuschnitt, type MengenEinheit, type MengenZeile } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { belegeZuProjekt, offerteAnlegen, positionHinzufuegen } from "../belege/belege";
import { aktuellerPreis, artikelLesen, heute } from "../material/artikel";
import { anlageLesen, glasRegeln, profilBreiten, systemeFuerAnlage } from "./anlage";
import { auswahlListe } from "./auswahl";
import { systeme } from "./produktstamm";

/**
 * Vorkalkulation einer COVER-Anlage (Ci40 «Vorkalkulation»): Mengengerüst aus der Anlage × Kalkulationspreis
 * des Artikels am Stichtag (Artikelstamm, ADR 0007). Ci40-Zuschläge (Erfolgsfaktoren, Pauschalen je Laufmeter,
 * Beschichtung, Energie, Montage) fehlen noch als Daten (Liste «COVER: fehlende Daten» Nr. 8, Fragen 10 und 13)
 * und werden nicht still angenommen.
 */

const EINHEITEN: Record<MengenEinheit, string[]> = { m: ["m", "lfm", "m1"], m2: ["m²", "m2", "qm"], stk: ["stk", "stk.", "st", "st.", "stück", "pce"] };
const passt = (e: MengenEinheit, kuerzel: string) => EINHEITEN[e].includes(kuerzel.trim().toLowerCase());

export interface VorkalkZeile extends MengenZeile {
  artikelNummer: string | null;
  bezeichnung: string;
  /** Einheit des Artikels (Kürzel aus dem Artikelstamm) */
  artikelEinheit: string | null;
  /** Kalkulationspreis Rappen je Artikeleinheit; null = fehlt */
  preis: number | null;
  /** Rappen; null = nicht rechenbar */
  betrag: number | null;
}

export interface Vorkalkulation {
  stichtag: string;
  anzahl: number;
  zeilen: VorkalkZeile[];
  /** Gründe, warum die Kalkulation nicht vollständig ist */
  offen: string[];
  /** Summe Rappen aller Anlagen (Anzahl); null, solange etwas offen ist */
  total: number | null;
  /** Summe der berechenbaren Zeilen (Teilsumme, auch wenn etwas offen ist) */
  teilsumme: number;
}

export async function anlageVorkalkulation(db: Db, anlageId: string, stichtag: string = heute()): Promise<Vorkalkulation | null> {
  const a = await anlageLesen(db, anlageId);
  if (!a) return null;
  const [sys, sysMasse, gr, auswahl] = await Promise.all([systeme(db), systemeFuerAnlage(db, true), glasRegeln(db), auswahlListe(db)]);
  const s = sys.find((x) => x.id === a.systemId);
  const m = sysMasse.find((x) => x.id === a.systemId);
  const offen: string[] = [];
  if (!s || !m) return { stichtag, anzahl: a.eingabe.ausfuehrung.anzahl, zeilen: [], offen: ["System nicht gefunden."], total: null, teilsumme: 0 };
  if (!gr.ok) offen.push(`Vorgabewert «${gr.fehlt}» fehlt.`);
  const nachId = new Map(auswahl.map((x) => [x.id, x]));
  const mengen = gr.ok
    ? anlageMengen({
        eingabe: a.eingabe,
        zuschnitt: anlageZuschnitt(a.eingabe, await profilBreiten(db, m)),
        glas: anlageGlas(a.eingabe, gr.regeln),
        glasHoehe: anlageHoehen(a.eingabe.hoehe, gr.regeln).glas,
        artikel: { laufprofilUnten: s.laufprofilUnten.artikelId, laufprofilOben: s.laufprofilOben.artikelId, laufprofilOben2: s.laufprofilOben2?.artikelId ?? null, glasleiste: s.glasleiste.artikelId, glastyp: a.glastypId },
        auswahlArtikel: (id) => nachId.get(id)?.artikel?.id ?? null,
        auswahlName: (id) => nachId.get(id)?.bezeichnung ?? "?",
      })
    : { zeilen: [], offen: [] };
  offen.push(...mengen.offen);

  const zeilen: VorkalkZeile[] = [];
  for (const z of mengen.zeilen) {
    const art = z.artikelId ? await artikelLesen(db, z.artikelId) : null;
    const preis = art ? await aktuellerPreis(db, art.id, "kalkulation", stichtag) : null;
    const name = art ? `${art.nummer} ${art.bezeichnung}` : z.was;
    // Zusatzbauteil mit Länge an einem Meter-Artikel: Stück × Länge
    let menge = z.menge;
    let einheit = z.einheit;
    if (art && z.einheit === "stk" && z.laengeJeStueck && passt("m", art.einheit)) {
      menge = Math.round((z.menge / 1000) * (z.laengeJeStueck / 10));
      einheit = "m";
    }
    let betrag: number | null = null;
    if (!art) offen.push(`${z.was}: Artikel fehlt.`);
    else if (!passt(einheit, art.einheit)) offen.push(`${name}: Einheit «${art.einheit}» passt nicht zur Menge in ${einheit === "m2" ? "m²" : einheit === "stk" ? "Stück" : "m"}.`);
    else if (preis === null) offen.push(`${name}: kein Kalkulationspreis am ${stichtag.split("-").reverse().join(".")}.`);
    else betrag = Math.round((menge * preis) / 1000);
    zeilen.push({ ...z, menge, einheit, artikelNummer: art?.nummer ?? null, bezeichnung: art?.bezeichnung ?? z.was, artikelEinheit: art?.einheit ?? null, preis, betrag });
  }
  const teilsumme = zeilen.reduce((x, z) => x + (z.betrag ?? 0), 0);
  return { stichtag, anzahl: a.eingabe.ausfuehrung.anzahl, zeilen, offen: [...new Set(offen)], total: offen.length ? null : teilsumme, teilsumme };
}

export function darfVorkalkulationSehen(rollen: Ausfuehrend["rollen"]): boolean {
  return darfPreiseSehen(rollen);
}

/**
 * Übernimmt die Vorkalkulation als Position in die Offerte des Projekts (Ci40 «Preis in Offerte übernehmen»):
 * in den jüngsten Offert-Entwurf, sonst in eine neue Offerte. Menge = Anzahl, Einzelpreis = Total / Anzahl.
 */
export async function vorkalkulationInOfferte(db: Db, wer: Ausfuehrend, anlageId: string): Promise<Ergebnis<{ belegId: string; nummer: number; neu: boolean }>> {
  if (!darfVorkalkulationSehen(wer.rollen) || !darf(wer.rollen, "belege", "bearbeiten")) return { ok: false, fehler: "Keine Berechtigung für Offerten." };
  const a = await anlageLesen(db, anlageId);
  if (!a) return { ok: false, fehler: "Anlage nicht gefunden." };
  const k = await anlageVorkalkulation(db, anlageId);
  if (!k || k.total === null) return { ok: false, fehler: `Vorkalkulation unvollständig: ${k?.offen.join(" ") ?? ""}` };
  const entwurf = (await belegeZuProjekt(db, a.projektId)).find((b) => b.art === "offerte" && b.status === "entwurf");
  let ziel = entwurf ? { id: entwurf.id, nummer: entwurf.nummer, neu: false } : null;
  if (!ziel) {
    const r = await offerteAnlegen(db, wer, a.projektId);
    if (!r.ok) return r;
    ziel = { ...r.wert, neu: true };
  }
  const p = await positionHinzufuegen(db, wer, ziel.id, {
    text: `COVER-Anlage ${a.bezeichnung}: ${a.kurztext}`,
    einheit: "Stk",
    mengeTausendstel: k.anzahl * 1000,
    einzelpreisRappen: Math.round(k.total / k.anzahl),
  });
  if (!p.ok) return p;
  return { ok: true, wert: { belegId: ziel.id, nummer: ziel.nummer, neu: ziel.neu } };
}
