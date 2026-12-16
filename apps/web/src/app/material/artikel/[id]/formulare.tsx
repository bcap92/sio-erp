"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { lieferantLoeschen, lieferantSpeichern, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export function LieferantFormular({ artikelId, lieferanten, mitPreis }: { artikelId: string; lieferanten: { id: string; nummer: number; name: string; ort: string | null }[]; mitPreis: boolean }) {
  const [status, aktion, laeuft] = useActionState(lieferantSpeichern, leer);
  return (
    <form action={aktion} className="grid max-w-3xl grid-cols-3 gap-3 rounded-lg border border-neutral-200 p-4">
      <input type="hidden" name="artikelId" value={artikelId} />
      <label className="col-span-3 flex flex-col text-sm">
        Lieferant
        <select name="lieferantId" required className={feld} defaultValue="">
          <option value="" disabled>– wählen –</option>
          {lieferanten.map((l) => (
            <option key={l.id} value={l.id}>{`${l.name}${l.ort ? `, ${l.ort}` : ""} (${l.nummer})`}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col text-sm">Bestellnummer<input name="bestellnummer" className={feld} /></label>
      {mitPreis && <label className="flex flex-col text-sm">Einkaufspreis CHF / Einheit<input name="preis" inputMode="decimal" className={feld} /></label>}
      <label className="flex flex-col text-sm">Lieferzeit (Arbeitstage)<input name="lieferzeitTage" inputMode="numeric" className={feld} /></label>
      <label className="flex flex-col text-sm">Mindestmenge<input name="mindestmenge" inputMode="numeric" className={feld} /></label>
      <label className="flex flex-col text-sm">Verpackungseinheit<input name="verpackungseinheit" inputMode="numeric" className={feld} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="bevorzugt" value="ja" /> bevorzugter Lieferant</label>
      <div className="col-span-3 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Lieferant speichern</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function EntfernenFormular({ artikelId, lieferantId }: { artikelId: string; lieferantId: string }) {
  const [status, aktion, laeuft] = useActionState(lieferantLoeschen, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="artikelId" value={artikelId} />
      <input type="hidden" name="lieferantId" value={lieferantId} />
      <button type="submit" disabled={laeuft} className="rounded-md border px-2 py-0.5 text-xs">Entfernen</button>
      <Status s={status} />
    </form>
  );
}
