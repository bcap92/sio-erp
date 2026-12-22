import { anlageBearbeitungen, anlageGlas, anlageProfilliste, anlageZuschnitt, saegelisten, type ProfilArt, type ProfilStueck, type SaegeListe } from "@sio/cover";
import type { Db } from "@sio/db";
import { artikelLesen } from "../material/artikel";
import { projektLesen } from "../projekte/projekte";
import { anlageLesen, anlageRegeln, profilBreiten, eckRegeln, glasRegeln, modulRegeln, scharnierRegeln, systemeFuerAnlage, wasserschlitzRegeln } from "./anlage";
import { entwaesserungMitWasserschlitzen } from "./auswahl";
import { systeme } from "./produktstamm";

/** Profilliste und Sägeliste einer Anlage für die Werkstatt (Ci40 Werkauftrag COVER, Profile). */
export interface AnlageFertigung {
  anlageId: string;
  projektId: string;
  projekt: string;
  anlage: string;
  anzahl: number;
  profile: Record<ProfilArt, { nummer: string; bezeichnung: string; stange: number | null } | null>;
  stuecke: ProfilStueck[];
  listen: SaegeListe[];
  offen: string[];
}

export async function anlageFertigung(db: Db, anlageId: string): Promise<AnlageFertigung | null> {
  const a = await anlageLesen(db, anlageId);
  if (!a) return null;
  const [p, sys, masse, wr, mw, r, m, sch, eck, gr] = await Promise.all([
    projektLesen(db, a.projektId),
    systeme(db),
    systemeFuerAnlage(db, true),
    wasserschlitzRegeln(db),
    entwaesserungMitWasserschlitzen(db),
    anlageRegeln(db),
    modulRegeln(db),
    scharnierRegeln(db),
    eckRegeln(db),
    glasRegeln(db),
  ]);
  const s = sys.find((x) => x.id === a.systemId);
  const ms = masse.find((x) => x.id === a.systemId);
  const breiten = await profilBreiten(db, ms);
  const glasstaerke = ms?.glastypen.find((g) => g.id === a.glastypId)?.glasstaerke ?? null;
  const bearb = anlageBearbeitungen(a.eingabe, breiten, wr, (id) => mw.has(id), r.ok && m ? { regeln: { ...r.regeln, glasstaerke }, modul: m, scharnier: sch } : null, eck);
  const zs = anlageZuschnitt(a.eingabe, breiten);
  const pl = anlageProfilliste(a.eingabe, zs, breiten, bearb, gr.ok ? anlageGlas(a.eingabe, gr.regeln) : null);
  const artikel = async (id: string | undefined) => {
    const x = id ? await artikelLesen(db, id) : null;
    return x ? { nummer: x.nummer, bezeichnung: x.bezeichnung, stange: x.lagerlaengeMm } : null;
  };
  const profile = { unten: await artikel(s?.laufprofilUnten.artikelId), oben: await artikel(s?.laufprofilOben.artikelId), oben2: await artikel(s?.laufprofilOben2?.artikelId), grp: await artikel(s?.glasleiste.artikelId) };
  const sl = saegelisten(pl.stuecke, { unten: profile.unten?.stange ?? null, oben: profile.oben?.stange ?? null, oben2: profile.oben2?.stange ?? null, grp: profile.grp?.stange ?? null });
  const offen = [...(gr.ok ? [] : [`Vorgabewert «${gr.fehlt}» fehlt.`]), ...zs.flatMap((z, i) => z.offen.map((o) => `Seite ${i + 1}: ${o}`)), ...pl.offen, ...bearb.flatMap((b, i) => b.offen.map((o) => `Seite ${i + 1}: ${o}`)), ...sl.offen];
  return {
    anlageId: a.id,
    projektId: a.projektId,
    projekt: p ? `${p.nummer} ${p.bezeichnung}` : "",
    anlage: a.bezeichnung,
    anzahl: a.eingabe.ausfuehrung.anzahl,
    profile,
    stuecke: pl.stuecke,
    listen: sl.listen,
    offen: [...new Set(offen)],
  };
}
