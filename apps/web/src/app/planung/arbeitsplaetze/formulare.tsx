"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { arbeitsplatzSichern, arbeitsplatzUmschalten, type FormStatus } from "@/module/planung/aktionen";

const leer: FormStatus = {};

export interface ArbeitsplatzWerte {
  id?: string;
  kuerzel: string;
  bezeichnung: string;
  maschine: boolean;
  stunden: string;
}

export function ArbeitsplatzFormular({ start }: { start?: ArbeitsplatzWerte }) {
  const [status, aktion, laeuft] = useActionState(arbeitsplatzSichern, leer);
  const w = status.werte;
  const wert = (k: keyof ArbeitsplatzWerte) => (w ? (w[k] ?? "") : String(start?.[k] ?? ""));
  const maschine = w ? w.maschine === "ja" : (start?.maschine ?? false);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      {start?.id && <input type="hidden" name="id" value={start.id} />}
      <label className="flex flex-col gap-1 text-sm">Kürzel<input name="kuerzel" required maxLength={10} defaultValue={wert("kuerzel")} placeholder="z. B. ZUS" className="w-28" /></label>
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" required defaultValue={wert("bezeichnung")} placeholder="z. B. Zuschnitt" className="w-64" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Art
        <select name="maschine" defaultValue={maschine ? "ja" : "nein"}>
          <option value="nein">Arbeitsplatz</option>
          <option value="ja">Maschine</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Kapazität Std./Woche<input name="stunden" required inputMode="decimal" defaultValue={wert("stunden")} placeholder="z. B. 40" className="w-36" /></label>
      <button type="submit" disabled={laeuft}>{start?.id ? "Speichern" : "Arbeitsplatz anlegen"}</button>
      <Status s={status} />
    </form>
  );
}

export function UmschaltenFormular({ id, aktiv }: { id: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(arbeitsplatzUmschalten, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="aktiv" value={aktiv ? "nein" : "ja"} />
      <button data-neutral type="submit" disabled={laeuft}>{aktiv ? "Deaktivieren" : "Aktivieren"}</button>
      <Status s={status} />
    </form>
  );
}
