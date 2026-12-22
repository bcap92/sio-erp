"use client";

import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { glasbestellungSichern, glasStatusSichern, type GlasMeldung } from "@/module/cover/glas-aktionen";

const leer: GlasMeldung = {};

export interface AnlageZeile {
  id: string;
  anlage: string;
  glastyp: string;
  scheiben: number;
  bestellt: number;
  bohrbilder: number;
  offen: string[];
}

/** Neue Glasbestellung: Lieferant und Anlagen wählen; es kommen alle noch nicht bestellten Scheiben. */
export function NeueGlasbestellung({ lieferanten, anlagen, zurueck, vorwahl = [] }: { lieferanten: { id: string; name: string }[]; anlagen: AnlageZeile[]; zurueck?: string; /** vorgewählte Anlagen (COVER-Maske: die offene Anlage) */ vorwahl?: string[] }) {
  const [status, aktion, laeuft] = useActionState(glasbestellungSichern, leer);
  const [lieferant, setLieferant] = useState("");
  const [gewaehlt, setGewaehlt] = useState<string[]>(() => anlagen.filter((a) => vorwahl.includes(a.id) && a.offen.length === 0).map((a) => a.id));
  const [termin, setTermin] = useState("");
  const [bemerkung, setBemerkung] = useState("");
  const umschalten = (id: string) => setGewaehlt((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));
  const anzahl = anlagen.filter((a) => gewaehlt.includes(a.id)).reduce((s, a) => s + a.scheiben - a.bestellt, 0);
  return (
    <form action={aktion} className="space-y-4">
      {zurueck && <input type="hidden" name="zurueck" value={zurueck} />}
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5"></th>
              <th className="pr-3">Anlage</th>
              <th className="pr-3">Glas</th>
              <th className="pr-3 text-right">Scheiben</th>
              <th className="pr-3 text-right">offen</th>
              <th className="pr-5">Hinweis</th>
            </tr>
          </thead>
          <tbody>
            {anlagen.map((a) => {
              const rest = a.scheiben - a.bestellt;
              const moeglich = rest > 0 && a.offen.length === 0;
              return (
                <tr key={a.id} className={moeglich ? "" : "text-neutral-500"}>
                  <td className="py-2 pr-3 pl-5">
                    <input type="checkbox" name="anlage" value={a.id} aria-label={a.anlage} disabled={!moeglich} checked={gewaehlt.includes(a.id)} onChange={() => umschalten(a.id)} />
                  </td>
                  <td className="pr-3 font-medium">{a.anlage}</td>
                  <td className="pr-3">{a.glastyp}</td>
                  <td className="pr-3 text-right tabular-nums">{a.scheiben}</td>
                  <td className="pr-3 text-right tabular-nums">{rest}</td>
                  <td className="pr-5 text-xs">
                    {a.offen.length ? <span className="text-red-700">{a.offen.join(" ")}</span> : rest === 0 ? "alles bestellt" : a.bohrbilder ? `${a.bohrbilder} Scheibe(n) mit Bohrbild` : ""}
                  </td>
                </tr>
              );
            })}
            {anlagen.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Keine COVER-Anlagen.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="karte flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">
          Glaslieferant
          <select name="lieferantId" value={lieferant} onChange={(e) => setLieferant(e.target.value)} required>
            <option value="">wählen …</option>
            {lieferanten.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-sm">
          Liefertermin
          <input type="date" name="liefertermin" value={termin} onChange={(e) => setTermin(e.target.value)} />
        </label>
        <label className="flex min-w-64 flex-1 flex-col text-sm">
          Bemerkung
          <input name="bemerkung" value={bemerkung} onChange={(e) => setBemerkung(e.target.value)} />
        </label>
        <button type="submit" disabled={laeuft || !lieferant || anzahl === 0}>Bestellung anlegen ({anzahl} Scheiben)</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function GlasStatusKnopf({ id, ziel, text, primaer = false }: { id: string; ziel: "bestellt" | "erledigt" | "storniert"; text: string; primaer?: boolean }) {
  const [status, aktion, laeuft] = useActionState(glasStatusSichern, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ziel" value={ziel} />
      <button type="submit" disabled={laeuft} {...(primaer ? {} : { "data-neutral": true })}>{text}</button>
      <Status s={status} />
    </form>
  );
}
