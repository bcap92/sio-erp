import { formatChf, rappen } from "@sio/cover";
import { Karte } from "@/components/ui";
import type { Vorkalkulation } from "@/module/cover/vorkalkulation";
import { VorkalkUebernehmen } from "./vorkalk-knopf";

const chf = (r: number | null) => (r === null ? "–" : formatChf(rappen(r)));
const EINHEIT = { m: "m", m2: "m²", stk: "Stk" } as const;
const GRUPPE = { profil: "Profile", glas: "Glas", dichtung: "Dichtungen", teil: "Teile" } as const;
const menge = (t: number) => (t / 1000).toLocaleString("de-CH", { maximumFractionDigits: 3 });

/** Vorkalkulation der Anlage: Mengen × Kalkulationspreis aus dem Artikelstamm (nur mit Preisrecht). */
export function VorkalkKarte({ id, k, offerte }: { id: string; k: Vorkalkulation; offerte: boolean }) {
  return (
    <Karte titel={`Vorkalkulation (${k.anzahl} ${k.anzahl === 1 ? "Anlage" : "Anlagen"}, Preise vom ${k.stichtag.split("-").reverse().join(".")})`}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th className="pr-3">Gruppe</th>
              <th className="pr-3">Artikel</th>
              <th className="pr-3">Herkunft</th>
              <th className="pr-3 text-right">Menge</th>
              <th className="pr-3 text-right">Preis</th>
              <th className="text-right">Betrag</th>
            </tr>
          </thead>
          <tbody>
            {k.zeilen.map((z, i) => (
              <tr key={i} className="align-top">
                <td className="py-1 pr-3">{GRUPPE[z.gruppe]}</td>
                <td className="pr-3">{z.artikelNummer ? <><span className="font-mono">{z.artikelNummer}</span> {z.bezeichnung}</> : <span className="text-red-700">kein Artikel</span>}</td>
                <td className="pr-3 text-neutral-500">{z.was}</td>
                <td className="pr-3 text-right tabular-nums">{menge(z.menge)} {EINHEIT[z.einheit]}</td>
                <td className="pr-3 text-right tabular-nums">{z.preis === null ? <span className="text-red-700">fehlt</span> : `${chf(z.preis)} / ${z.artikelEinheit}`}</td>
                <td className="text-right tabular-nums">{chf(z.betrag)}</td>
              </tr>
            ))}
            <tr className="border-t border-linie font-semibold">
              <td colSpan={5} className="py-2 pr-3">{k.total === null ? "Teilsumme (unvollständig)" : "Total Material"}</td>
              <td className="text-right tabular-nums">{chf(k.total ?? k.teilsumme)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {k.offen.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm text-red-700">
          {k.offen.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <p className="mt-3 text-xs text-neutral-500">
        Material zu Kalkulationspreisen aus dem Artikelstamm. Ci40-Zuschläge (Erfolgsfaktoren, Pauschalen je Laufmeter, Beschichtung, Energie, Montage) folgen, sobald die Werte vorliegen.
      </p>
      {offerte && <div className="mt-3"><VorkalkUebernehmen id={id} bereit={k.total !== null} /></div>}
    </Karte>
  );
}
