"use client";

import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { verschlussbestellungSichern, verschlussStatusSichern, type GlasMeldung } from "@/module/cover/glas-aktionen";

const leer: GlasMeldung = {};

export interface VerschlussAnlageZeile {
  id: string;
  anlage: string;
  /** noch nicht bestellte Teile je Gruppe */
  rest: { seil: number; drehgriff: number };
  offen: string[];
}

/** Neue Bestellung Seil oder Drehgriff: Gruppe, Lieferant und Anlagen wählen; es kommen alle noch nicht bestellten Teile. */
export function NeueVerschlussbestellung({ lieferanten, anlagen, zurueck, vorwahl = [] }: { lieferanten: { id: string; name: string }[]; anlagen: VerschlussAnlageZeile[]; zurueck?: string; /** vorgewählte Anlagen (COVER-Maske: die offene Anlage) */ vorwahl?: string[] }) {
  const [status, aktion, laeuft] = useActionState(verschlussbestellungSichern, leer);
  const [gruppe, setGruppe] = useState<"seil" | "drehgriff">("seil");
  const [lieferant, setLieferant] = useState("");
  const [gewaehlt, setGewaehlt] = useState<string[]>(() => anlagen.filter((a) => vorwahl.includes(a.id) && a.offen.length === 0).map((a) => a.id));
  const [termin, setTermin] = useState("");
  const [bemerkung, setBemerkung] = useState("");
  const umschalten = (id: string) => setGewaehlt((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));
  const moeglich = (a: VerschlussAnlageZeile) => a.offen.length === 0 && a.rest[gruppe] > 0;
  const anzahl = anlagen.filter((a) => gewaehlt.includes(a.id) && moeglich(a)).reduce((s, a) => s + a.rest[gruppe], 0);
  return (
    <form action={aktion} className="space-y-4">
      {zurueck && <input type="hidden" name="zurueck" value={zurueck} />}
      <div className="flex gap-2" role="radiogroup" aria-label="Was bestellen">
        {(["seil", "drehgriff"] as const).map((g) => (
          <label key={g} className="flex items-center gap-1 text-sm">
            <input type="radio" name="gruppe" value={g} checked={gruppe === g} onChange={() => setGruppe(g)} /> {g === "seil" ? "Seil" : "Drehgriff"}
          </label>
        ))}
      </div>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5"></th>
              <th className="pr-3">Anlage</th>
              <th className="pr-3 text-right">Seil offen</th>
              <th className="pr-3 text-right">Drehgriff offen</th>
              <th className="pr-5">Hinweis</th>
            </tr>
          </thead>
          <tbody>
            {anlagen.map((a) => (
              <tr key={a.id} className={moeglich(a) ? "" : "text-neutral-500"}>
                <td className="py-2 pr-3 pl-5">
                  <input type="checkbox" name="anlage" value={a.id} aria-label={a.anlage} disabled={!moeglich(a)} checked={moeglich(a) && gewaehlt.includes(a.id)} onChange={() => umschalten(a.id)} />
                </td>
                <td className="pr-3 font-medium">{a.anlage}</td>
                <td className="pr-3 text-right tabular-nums">{a.rest.seil}</td>
                <td className="pr-3 text-right tabular-nums">{a.rest.drehgriff}</td>
                <td className="pr-5 text-xs">{a.offen.length ? <span className="text-red-700">{a.offen.join(" ")}</span> : ""}</td>
              </tr>
            ))}
            {anlagen.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Keine Anlagen mit offenen Seil- oder Drehgriff-Teilen.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="karte flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">
          Lieferant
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
        <button type="submit" disabled={laeuft || !lieferant || anzahl === 0}>Bestellung anlegen ({anzahl} Teile)</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function VerschlussStatusKnopf({ id, ziel, text, primaer = false }: { id: string; ziel: "bestellt" | "erledigt" | "storniert"; text: string; primaer?: boolean }) {
  const [status, aktion, laeuft] = useActionState(verschlussStatusSichern, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ziel" value={ziel} />
      <button type="submit" disabled={laeuft} {...(primaer ? {} : { "data-neutral": true })}>{text}</button>
      <Status s={status} />
    </form>
  );
}
