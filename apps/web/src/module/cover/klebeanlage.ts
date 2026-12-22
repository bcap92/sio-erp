import { anlageGlas, anlageHoehen, klebeanlageXml, klebeDateiname, type KlebeAnlage, type MontageScheibe } from "@sio/cover";
import type { Db } from "@sio/db";
import { artikelLesen } from "../material/artikel";
import { projektLesen } from "../projekte/projekte";
import { anlagenZuProjekt, glasRegeln, systemeFuerAnlage } from "./anlage";
import { auswahlTexte } from "./auswahl";
import { glasbestellungLesen, glasDerAnlagen } from "./glasbestellung";
import { systeme } from "./produktstamm";
import { bestellungenZurAnlage } from "./verschlussbestellung";

export interface KlebeDatei {
  dateiname: string;
  xml: string;
  scheiben: number;
  anlagen: string[];
  offen: string[];
  /** Montagebilder (Ci40 «XML Montage»): Scheiben mit Bohrungen, Nummer wie im XML */
  bilder: { nummer: number; name: string; scheibe: MontageScheibe }[];
}

/**
 * Glas-XML für die Klebeanlage (Ci40 «XML für NC»): alle COVER-Anlagen des Projekts oder nur die gewählten.
 * Laufnummer der Anlage = Reihenfolge im Projekt (wie Ci40 Positionsnummer).
 */
export async function klebeanlageDatei(db: Db, projektId: string, anlageIds?: string[]): Promise<KlebeDatei | null> {
  const p = await projektLesen(db, projektId);
  if (!p) return null;
  const alle = await anlagenZuProjekt(db, projektId);
  const gewaehlt = alle.map((a, i) => ({ a, nummer: i + 1 })).filter(({ a }) => !anlageIds?.length || anlageIds.includes(a.id));
  if (!gewaehlt.length) return null;
  const [gr, sys, masse, gd] = await Promise.all([glasRegeln(db), systeme(db), systemeFuerAnlage(db, true), glasDerAnlagen(db, gewaehlt.map(({ a }) => a.id))]);
  const scheibenJeAnlage = new Map(gd.ok ? gd.anlagen.map((x) => [x.anlageId, x.scheiben]) : []);
  const offen: string[] = gr.ok ? [] : [`Vorgabewert «${gr.fehlt}» fehlt.`];
  const anlagen: KlebeAnlage[] = [];
  for (const { a, nummer } of gewaehlt) {
    const s = sys.find((x) => x.id === a.systemId);
    const ms = masse.find((x) => x.id === a.systemId);
    const [glastyp, grp, texte, best] = await Promise.all([
      artikelLesen(db, a.glastypId),
      s ? artikelLesen(db, s.glasleiste.artikelId) : null,
      auswahlTexte(db, a.eingabe),
      bestellungenZurAnlage(db, a.id),
    ]);
    const glasBest = best.filter((b) => b.art === "glas").at(-1);
    const lieferant = glasBest ? ((await glasbestellungLesen(db, glasBest.id))?.lieferant ?? "") : "";
    const w = a.eingabe.ausfuehrung;
    const text = (id: string | null | undefined) => (id ? (texte.get(id) ?? "") : "");
    if (!gr.ok) continue;
    anlagen.push({
      nummer,
      name: a.bezeichnung,
      anzahl: a.eingabe.ausfuehrung.anzahl,
      seiten: a.eingabe.seiten,
      glas: anlageGlas(a.eingabe, gr.regeln),
      hoehe: anlageHoehen(a.eingabe.hoehe, gr.regeln),
      glasRundung: gr.regeln.glasRundung,
      glasstaerke: ms?.glastypen.find((g) => g.id === a.glastypId)?.glasstaerke ?? null,
      glastyp: glastyp?.bezeichnung ?? "",
      lieferant,
      grpProfil: grp?.bezeichnung ?? "",
      oberflaecheGrpOben: text(w.oberflaecheGrpOben),
      oberflaecheGrpUnten: text(w.oberflaecheGrpUnten),
      bohrungen: (seite, paneel) => scheibenJeAnlage.get(a.id)?.find((x) => x.seite === seite && x.paneel === paneel)?.bohrungen ?? [],
    });
    if (!lieferant) offen.push(`${a.bezeichnung}: Glas noch nicht bestellt, Lieferant bleibt leer.`);
  }
  const kopf = { auftrag: p.nummer, kunde: p.kontakte.endkunde?.name ?? "", objekt: p.bezeichnung };
  const r = klebeanlageXml(kopf, anlagen);
  const zusatz = anlageIds?.length && gewaehlt.length < alle.length ? gewaehlt.map(({ a }) => a.bezeichnung).join("_") : undefined;
  return { dateiname: klebeDateiname(kopf, zusatz), xml: r.xml, bilder: r.bilder, scheiben: r.scheiben, anlagen: gewaehlt.map(({ a }) => a.bezeichnung), offen: [...new Set([...offen, ...r.offen])] };
}
