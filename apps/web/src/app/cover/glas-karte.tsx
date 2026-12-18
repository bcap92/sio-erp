import { anlageGlas, anlageHoehen, eckAbzug, eckenOhneRegel, eigenschaftText, type AnlageEingabe, type GlasRegeln } from "@sio/cover";
import { Karte } from "@/components/ui";

const mm = (v: number | null) => (v === null ? "–" : eigenschaftText("mm", v));

/** Glas- und GRP-Masse je Paneel (C3, bestätigte Regeln, Referenzanlagen R1/R2). */
export function GlasKarte({ eingabe, regeln: geladen, glasstaerke }: { eingabe: AnlageEingabe; regeln: { ok: true; regeln: GlasRegeln } | { ok: false; fehlt: string }; glasstaerke: number | null }) {
  const regeln = geladen.ok ? { ok: true as const, regeln: { ...geladen.regeln, glasstaerke } } : geladen;
  if (!regeln.ok) {
    return (
      <Karte titel="Glas und GRP (vorläufig)">
        <p className="text-sm text-amber-700">{`Vorgabe fehlt: ${regeln.fehlt}. Vorgaben im Vorgabestamm einspielen.`}</p>
      </Karte>
    );
  }
  const glas = anlageGlas(eingabe, regeln.regeln);
  const h = anlageHoehen(eingabe.hoehe, regeln.regeln);
  const offen = [...eckenOhneRegel(eingabe.seiten, regeln.regeln), ...glas.flatMap((s, i) => s.offen.map((o) => `Seite ${i + 1}, ${o}`))];
  return (
    <Karte titel="Glas und GRP (vorläufig)">
      <p className="mb-3 text-sm" data-hoehen>{`Höhe ${mm(eingabe.hoehe)} mm · Element ${mm(h.element)} mm · Glas ${mm(h.glas)} mm`}</p>
      <table className="w-full text-sm" data-glas>
        <thead>
          <tr className="text-left">
            <th className="pr-4">Seite</th>
            <th className="pr-4">Paneel</th>
            <th className="pr-4 text-right">Glas gerechnet (mm)</th>
            <th className="pr-4 text-right">Glas bestellt (mm)</th>
            <th className="pr-4 text-right">GRP innen (mm)</th>
            <th>Schnitt GRP</th>
          </tr>
        </thead>
        <tbody>
          {glas.flatMap((s, i) =>
            (s.paneele ?? []).map((p, k) => (
              <tr key={`${i}-${k}`}>
                <td className="pr-4">{i + 1}</td>
                <td className="pr-4">{k + 1}</td>
                <td className="pr-4 text-right">{mm(p.breite)}</td>
                <td className="pr-4 text-right">{mm(p.bestellt)}</td>
                <td className="pr-4 text-right">{p.grp === null ? "offen" : mm(p.grp)}</td>
                <td>{[p.grpLinks, p.grpRechts].map((e) => (e ? `${eigenschaftText("grad", e.winkel)}°` : "offen")).join(" / ")}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
      {offen.length > 0 && (
        <ul className="mt-2 text-xs text-amber-700">
          {offen.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-neutral-500">
        {`Glas = (Seite − ${mm(regeln.regeln.luftWandende)} Luft je Wandende − Eckabzug je Ecke (${mm(regeln.regeln.abzugEckeMass)} / tan Gehrung + ${mm(regeln.regeln.eckeGlasabstand)} / sin − ${mm(regeln.regeln.eckeGlasabstand)}; 90° = ${mm(eckAbzug(900, regeln.regeln) ?? 0)}) − Korrektur je Stoss − Paneele × 2 × ${mm(regeln.regeln.grpUeberstand)} Überstand GRP) / Paneele. Bestellt ab ${mm(regeln.regeln.glasRundung)} aufgerundet. GRP = Glas + ${mm(regeln.regeln.grpUeberstand)} je Ende; schräge Fuge Flügel/Nachbar ${eigenschaftText("grad", regeln.regeln.grpFluegelWinkel)}° +${mm(regeln.regeln.grpFluegelUeberstand)} / ${eigenschaftText("grad", 1800 - regeln.regeln.grpFluegelWinkel)}° +${mm(regeln.regeln.grpFluegelNachbarUeberstand)}; Ecke: Gehrung (180° − Knick) / 2, Ende innen = ${mm(regeln.regeln.eckeGlasabstand)} / sin − ${mm(regeln.regeln.grpEckeRueckmass)} / tan, aussen + ${mm(regeln.regeln.grpSchnittTiefe)} / tan. Element = Höhe − ${mm(regeln.regeln.abzugElementHoehe)}, Glas = Element − ${mm(regeln.regeln.abzugGlasHoehe)}.`}
      </p>
    </Karte>
  );
}
