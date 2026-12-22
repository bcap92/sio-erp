import type { Db } from "@sio/db";
import Link from "next/link";
import { Etikett, Karte } from "@/components/ui";
import { db } from "@/lib/db";
import { glasDerAnlagen } from "@/module/cover/glasbestellung";
import { BESTELL_STATUS_NAMEN } from "@/module/material/bestellung";
import { lieferantenAuswahl } from "@/module/kontakte/kontakte";
import { bestellungenZurAnlage, verschlussTeileDerAnlagen } from "@/module/cover/verschlussbestellung";
import { BESTELL_STATUS_TON } from "../material/bestellungen/anzeige";
import { NeueGlasbestellung } from "./glasbestellungen/formulare";
import { NeueVerschlussbestellung } from "./verschlussbestellungen/formulare";

const ART = { glas: "Glas", seil: "Seil", drehgriff: "Drehgriff" } as const;

/**
 * Bereich «Einkauf» der COVER-Maske (Ci40 «Einkauf»): Glas, Seil und Drehgriff der Anlagen dieses Projekts bestellen,
 * dazu die Bestellungen des Projekts. Nach dem Anlegen bleibt man in der Maske.
 */
export async function EinkaufInhalt({ projektId, anlageId, anlagen, bestellen }: { projektId: string; anlageId: string; anlagen: { id: string; bezeichnung: string }[]; bestellen: boolean }) {
  const d = db as unknown as Db;
  const ids = anlagen.map((a) => a.id);
  const [glas, teile, lieferanten, bestellt] = await Promise.all([
    glasDerAnlagen(d, ids),
    verschlussTeileDerAnlagen(d, ids),
    lieferantenAuswahl(d),
    Promise.all(anlagen.map(async (a) => ({ anlage: a.bezeichnung, liste: await bestellungenZurAnlage(d, a.id) }))),
  ]);
  const zurueck = `/projekte/${projektId}/cover/${anlageId}?bereich=einkauf`;
  const lief = lieferanten.map((l) => ({ id: l.id, name: l.ort ? `${l.name}, ${l.ort}` : l.name }));
  const glasAnlagen = glas.ok
    ? glas.anlagen.map((a) => ({ id: a.anlageId, anlage: a.anlage, glastyp: a.glastyp, scheiben: a.scheiben.length, bestellt: a.bestellt.size, bohrbilder: a.scheiben.filter((s) => s.bohrungen.length).length, offen: a.offen }))
    : [];
  const verschlussAnlagen = teile.ok
    ? teile.anlagen.map((a) => {
        const rest = (g: "seil" | "drehgriff") => a.teile.filter((t) => t.gruppe === g && !a.bestellt.has(`${t.seite}:${t.paneel}`)).length;
        return { id: a.anlageId, anlage: a.anlage, rest: { seil: rest("seil"), drehgriff: rest("drehgriff") }, offen: a.offen };
      })
    : [];
  // je Bestellung einmal, mit den Anlagen dieses Projekts
  const bestellungen = new Map<string, { id: string; art: keyof typeof ART; nummer: number; status: keyof typeof BESTELL_STATUS_NAMEN; anlagen: string[] }>();
  for (const { anlage, liste } of bestellt)
    for (const b of liste) {
      const x = bestellungen.get(b.id) ?? { ...b, anlagen: [] };
      x.anlagen.push(anlage);
      bestellungen.set(b.id, x);
    }

  return (
    <div className="flex flex-col gap-6">
      <Karte titel="Bestellungen dieses Projekts">
        {bestellungen.size === 0 ? (
          <p className="text-sm text-neutral-500">Noch nichts bestellt.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left"><th className="pr-3">Nummer</th><th className="pr-3">Was</th><th className="pr-3">Anlagen</th><th className="pr-3">Status</th><th>PDF</th></tr>
            </thead>
            <tbody>
              {[...bestellungen.values()].sort((a, b) => a.nummer - b.nummer).map((b) => {
                const pfad = b.art === "glas" ? `/cover/glasbestellungen/${b.id}` : `/cover/verschlussbestellungen/${b.id}`;
                return (
                  <tr key={b.id}>
                    <td className="py-1 pr-3 font-mono"><Link href={pfad}>{b.nummer}</Link></td>
                    <td className="pr-3">{ART[b.art]}</td>
                    <td className="pr-3">{b.anlagen.join(", ")}</td>
                    <td className="pr-3"><Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></td>
                    <td><a href={`${pfad}/pdf`} target="_blank" rel="noreferrer">PDF</a></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Karte>
      {!bestellen ? (
        <p className="text-sm text-neutral-500">Bestellen darf, wer Material bearbeiten darf.</p>
      ) : (
        <>
          <div>
            <h3 className="mb-2 font-semibold">Glas bestellen</h3>
            {glas.ok ? <NeueGlasbestellung lieferanten={lief} anlagen={glasAnlagen} zurueck={zurueck} vorwahl={glasAnlagen.filter((x) => x.id === anlageId && x.scheiben > x.bestellt).map((x) => x.id)} /> : <p className="karte text-sm text-red-700">Vorgabe fehlt: {glas.fehlt}.</p>}
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Seil und Drehgriff bestellen</h3>
            {teile.ok ? <NeueVerschlussbestellung lieferanten={lief} anlagen={verschlussAnlagen} zurueck={zurueck} vorwahl={[anlageId]} /> : <p className="karte text-sm text-red-700">Vorgabe fehlt: {teile.fehlt}.</p>}
          </div>
        </>
      )}
    </div>
  );
}
