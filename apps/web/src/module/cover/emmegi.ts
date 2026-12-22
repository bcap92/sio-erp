import { emmegiDateiname, emmegiJob, type EmmegiAnlage, type EmmegiProfil, type LaufprofilLage } from "@sio/cover";
import type { Db } from "@sio/db";
import { artikelLesen } from "../material/artikel";
import { projektLesen } from "../projekte/projekte";
import { anlagenZuProjekt } from "./anlage";
import { auswahlTexte } from "./auswahl";
import { bearbeitungsarten } from "./bearbeitungsarten";
import { anlageFertigung } from "./fertigung";
import { coverTeilLesen, systeme } from "./produktstamm";

export interface EmmegiDatei {
  dateiname: string;
  text: string;
  bloecke: number;
  anlagen: string[];
  offen: string[];
}

/**
 * Emmegi-Job (Ci40 «NC-Daten Emmegi»): Laufprofil-Stücke aller COVER-Anlagen des Projekts oder der gewählten, mit
 * den Emmegi-Vorlagen aus dem Bearbeitungsstamm. Auftragscode im Strichcode: Jahr (2 Stellen) + Laufnummer
 * (4 Stellen) der Projektnummer (offene Frage 54).
 */
export async function emmegiDatei(db: Db, projektId: string, anlageIds?: string[]): Promise<EmmegiDatei | null> {
  const p = await projektLesen(db, projektId);
  if (!p) return null;
  const alle = await anlagenZuProjekt(db, projektId);
  const gewaehlt = alle.map((a, i) => ({ a, nummer: i + 1 })).filter(({ a }) => !anlageIds?.length || anlageIds.includes(a.id));
  if (!gewaehlt.length) return null;
  const [sys, stamm] = await Promise.all([systeme(db), bearbeitungsarten(db)]);
  const offen: string[] = [];
  const anlagen: EmmegiAnlage[] = [];
  for (const { a, nummer } of gewaehlt) {
    const f = await anlageFertigung(db, a.id);
    const s = sys.find((x) => x.id === a.systemId);
    if (!f || !s) {
      offen.push(`${a.bezeichnung}: COVER-System fehlt.`);
      continue;
    }
    const texte = await auswahlTexte(db, a.eingabe);
    const w = a.eingabe.ausfuehrung;
    const oberflaeche = (id: string | null) => (id ? (texte.get(id) ?? "") : "");
    const profil = async (artikelId: string | undefined, ofl: string): Promise<EmmegiProfil | null> => {
      if (!artikelId) return null;
      const [art, teil] = await Promise.all([artikelLesen(db, artikelId), coverTeilLesen(db, artikelId)]);
      if (!art) return null;
      const e = teil?.eigenschaften ?? {};
      return { artikelnummer: art.nummer, kurzname: teil?.kurzname ?? null, ncProfil: e.emmegi_profil ?? null, hoehe: e.hoehe ?? null, breite: e.breite ?? null, oberflaeche: ofl };
    };
    if (!w.oberflaecheLpOben || !w.oberflaecheLpUnten) offen.push(`${a.bezeichnung}: Oberfläche der Laufprofile fehlt.`);
    const profile: Partial<Record<LaufprofilLage, EmmegiProfil | null>> = {
      unten: await profil(s.laufprofilUnten.artikelId, oberflaeche(w.oberflaecheLpUnten)),
      oben: await profil(s.laufprofilOben.artikelId, oberflaeche(w.oberflaecheLpOben)),
      oben2: await profil(s.laufprofilOben2?.artikelId, oberflaeche(w.oberflaecheLpOben)),
    };
    anlagen.push({ nummer, name: a.bezeichnung, stuecke: f.stuecke, profile });
  }
  const code = `${String(p.jahr % 100).padStart(2, "0")}${String(p.laufnummer).padStart(4, "0")}`;
  const job = emmegiJob(code, anlagen, stamm.filter((b) => b.aktiv));
  const zusatz = anlageIds?.length && gewaehlt.length < alle.length ? gewaehlt.map(({ a }) => a.bezeichnung).join("_") : undefined;
  return { dateiname: emmegiDateiname(p.nummer, zusatz), text: job.text, bloecke: job.bloecke, anlagen: gewaehlt.map(({ a }) => a.bezeichnung), offen: [...new Set([...offen, ...job.offen])] };
}
