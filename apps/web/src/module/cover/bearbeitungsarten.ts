import { CI40_BEARBEITUNGSARTEN, eigenschaftWertPruefen, type BearbeitungEigenschaft, type BearbeitungNc, type BearbeitungZiel, type Bearbeitungsart } from "@sio/cover";
import { coverBearbeitungsart, protokoll, type Db } from "@sio/db";
import { asc, eq } from "drizzle-orm";
import type { Ausfuehrend, Ergebnis } from "../../lib/typen";
import { darfProduktstammBearbeiten } from "./produktstamm";

/**
 * Stamm der Bearbeitungsarten (C4): Startwerte aus Ci40, danach verwaltet SIO die Werte der Eigenschaften
 * (z. B. Abstände) und ob eine Art aktiv ist. Recht wie der Produktstamm («Material bearbeiten»).
 */
const KEIN_RECHT = { ok: false, fehler: "Keine Berechtigung für die Bearbeitungsarten." } as const;
const UUID = /^[0-9a-f-]{36}$/i;

export interface BearbeitungsartZeile extends Bearbeitungsart {
  id: string;
  aktiv: boolean;
}

type Angaben = Omit<Bearbeitungsart, "nummer" | "name" | "beschreibung" | "ziel" | "eigenschaften" | "nc">;

export async function bearbeitungsarten(db: Db): Promise<BearbeitungsartZeile[]> {
  const z = await db.select().from(coverBearbeitungsart).orderBy(asc(coverBearbeitungsart.ziel), asc(coverBearbeitungsart.nummer));
  return z
    .map((r) => ({
      id: r.id,
      nummer: r.nummer,
      name: r.name,
      beschreibung: r.beschreibung,
      ziel: r.ziel as BearbeitungZiel,
      ...(r.angaben as Angaben),
      eigenschaften: r.eigenschaften as BearbeitungEigenschaft[],
      nc: r.nc as BearbeitungNc[],
      aktiv: r.aktiv,
    }))
    .sort((a, b) => a.ziel.localeCompare(b.ziel) || Number(a.nummer) - Number(b.nummer) || a.nummer.localeCompare(b.nummer));
}

/** Übernimmt die Ci40-Bearbeitungsarten; vorhandene Nummern bleiben unverändert. */
export async function ci40BearbeitungsartenUebernehmen(db: Db, wer: Ausfuehrend): Promise<Ergebnis<{ angelegt: number; unveraendert: number }>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  const da = new Set((await db.select({ n: coverBearbeitungsart.nummer }).from(coverBearbeitungsart)).map((x) => x.n));
  const neu = CI40_BEARBEITUNGSARTEN.filter((b) => !da.has(b.nummer));
  if (neu.length)
    await db.insert(coverBearbeitungsart).values(
      neu.map(({ nummer, name, beschreibung, ziel, eigenschaften, nc, ...angaben }) => ({ nummer, name, beschreibung, ziel, angaben, eigenschaften, nc, geaendertVon: wer.id })),
    );
  const r = { angelegt: neu.length, unveraendert: CI40_BEARBEITUNGSARTEN.length - neu.length };
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_bearbeitungsarten_uebernommen", objektTyp: "cover_bearbeitungsart", details: r });
  return { ok: true, wert: r };
}

/** Werte der Eigenschaften und aktiv ändern; Eigenschaften selbst (Codes) bleiben wie übernommen. */
export async function bearbeitungsartSpeichern(db: Db, wer: Ausfuehrend, id: string, werte: Record<string, string>, aktiv: boolean): Promise<Ergebnis<null>> {
  if (!darfProduktstammBearbeiten(wer.rollen)) return KEIN_RECHT;
  if (!UUID.test(id)) return { ok: false, fehler: "Bearbeitungsart nicht gefunden." };
  const [alt] = await db.select().from(coverBearbeitungsart).where(eq(coverBearbeitungsart.id, id));
  if (!alt) return { ok: false, fehler: "Bearbeitungsart nicht gefunden." };
  const eig = (alt.eigenschaften as BearbeitungEigenschaft[]).map((e) => ({ ...e }));
  const geaendert: { code: string; von: string; zu: string }[] = [];
  for (const [code, w] of Object.entries(werte)) {
    const e = eig.find((x) => x.code === code);
    if (!e) return { ok: false, fehler: `Eigenschaft «${code}» gibt es nicht.` };
    const neu = w.trim();
    const f = eigenschaftWertPruefen(neu);
    if (f) return { ok: false, fehler: `${e.name}: ${f}` };
    if (neu !== e.wert) {
      geaendert.push({ code, von: e.wert, zu: neu });
      e.wert = neu;
    }
  }
  await db.update(coverBearbeitungsart).set({ eigenschaften: eig, aktiv, geaendertVon: wer.id, geaendertAm: new Date() }).where(eq(coverBearbeitungsart.id, id));
  await db.insert(protokoll).values({ benutzerId: wer.id, aktion: "cover_bearbeitungsart_geaendert", objektTyp: "cover_bearbeitungsart", objektId: id, details: { nummer: alt.nummer, aktiv, geaendert } });
  return { ok: true, wert: null };
}
