"use client";

import { COVER_TEILARTEN, EINHEIT_TEXT, eigenschaftText } from "@sio/cover";
import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { coverTeilSichern, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};

/** Technische COVER-Eigenschaften eines Artikels (Glastyp, Glasleiste, Laufprofil). */
export function CoverTeilFormular({ artikelId, art, eigenschaften, kurzname }: { artikelId: string; art: string | null; eigenschaften: Record<string, number>; kurzname?: string | null }) {
  const [status, aktion, laeuft] = useActionState(coverTeilSichern, leer);
  const w = status.werte;
  const [gewaehlt, setGewaehlt] = useState(w?.teilart ?? art ?? "");
  const def = COVER_TEILARTEN.find((t) => t.art === gewaehlt);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-col gap-4">
      <input type="hidden" name="artikelId" value={artikelId} />
      <label className="flex flex-col gap-1 text-sm">
        COVER-Teil
        <select name="teilart" value={gewaehlt} onChange={(e) => setGewaehlt(e.target.value)} className="w-72">
          <option value="">kein COVER-Teil</option>
          {COVER_TEILARTEN.map((t) => <option key={t.art} value={t.art}>{t.name}</option>)}
        </select>
      </label>
      {def?.art === "laufprofil" && (
        <label className="flex flex-col gap-1 text-sm">
          <span>Kurzname für Maschinen (z. B. ALP2)</span>
          <input name="kurzname" defaultValue={w?.kurzname ?? (gewaehlt === art ? (kurzname ?? "") : "")} maxLength={20} className="w-40" />
        </label>
      )}
      {def && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {def.eigenschaften.map((e) => {
            const gespeichert = gewaehlt === art ? eigenschaften[e.schluessel] : undefined;
            return (
              <label key={e.schluessel} className="flex flex-col gap-1 text-sm">
                <span>{e.bezeichnung}{EINHEIT_TEXT[e.einheit] ? ` (${EINHEIT_TEXT[e.einheit]})` : ""}</span>
                <input name={`e:${e.schluessel}`} inputMode="decimal" defaultValue={w?.[`e:${e.schluessel}`] ?? (gespeichert === undefined ? "" : eigenschaftText(e.einheit, gespeichert))} className="w-40" />
              </label>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={laeuft}>Speichern</button>
        <Status s={status} />
      </div>
      {def && <p className="text-xs text-neutral-500">Die Eigenschaften stammen aus Ci40 und sind noch zu bestätigen. Leere Felder bleiben leer, es gibt keine Standardwerte. Masse auf 0,1 mm.</p>}
    </form>
  );
}
