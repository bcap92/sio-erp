"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { zaehlungSichern, type LagerStatus } from "@/module/material/lager-aktionen";

export interface ZaehlFeld {
  key: string;
  platz: string;
  nummer: string;
  bezeichnung: string;
  einheit: string;
  buch: string | null;
}

const leer: LagerStatus = {};

export function ZaehlFormular({ zeilen }: { zeilen: ZaehlFeld[] }) {
  const [status, aktion, laeuft] = useActionState(zaehlungSichern, leer);
  const w = status.werte ?? {};
  const mitBuch = zeilen.some((z) => z.buch !== null);
  return (
    <form key={status.versuch ?? 0} action={aktion}>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Platz</th>
              <th className="pr-3">Artikel</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Einheit</th>
              {mitBuch && <th className="pr-3 text-right">Buchbestand</th>}
              <th className="pr-5 text-right">Gezählt</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map((z, i) => (
              <tr key={z.key}>
                <td className="py-1.5 pr-3 pl-5 font-mono">{i === 0 || zeilen[i - 1]!.platz !== z.platz ? z.platz : ""}</td>
                <td className="pr-3 font-mono">{z.nummer}</td>
                <td className="pr-3">{z.bezeichnung}</td>
                <td className="pr-3">{z.einheit}</td>
                {mitBuch && <td className="pr-3 text-right tabular-nums">{z.buch}</td>}
                <td className="py-1 pr-5 text-right">
                  <input name={z.key} defaultValue={w[z.key] ?? ""} inputMode="decimal" aria-label={`Gezählt ${z.nummer} ${z.platz}`} className="w-24 text-right" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Bemerkung<input name="bemerkung" defaultValue={w.bemerkung ?? ""} placeholder="z. B. Inventur 2026" className="w-64" /></label>
        <button type="submit" disabled={laeuft}>Gezählte Mengen buchen</button>
        <Status s={status} />
      </div>
      <p className="mt-2 text-xs text-neutral-500">Nur ausgefüllte Zeilen werden gebucht; leere bleiben unverändert. Gebucht wird die Differenz zum Buchbestand als Korrektur. Ist eine Eingabe ungültig, wird nichts gebucht.</p>
    </form>
  );
}
