"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { einheitSpeichern, einheitUmschalten, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export function EinheitFormular() {
  const [status, aktion, laeuft] = useActionState(einheitSpeichern, leer);
  return (
    <form action={aktion} className="mt-4 flex flex-wrap items-end gap-3">
      <label className="flex flex-col text-sm">Kürzel<input name="kuerzel" required maxLength={10} placeholder="z. B. Set" className={`${feld} w-28`} /></label>
      <label className="flex flex-col text-sm">Bezeichnung<input name="bezeichnung" required placeholder="z. B. Beschlagset" className={`${feld} w-56`} /></label>
      <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Einheit anlegen</button>
      <Status s={status} />
    </form>
  );
}

export function UmschaltenFormular({ kuerzel, aktiv }: { kuerzel: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(einheitUmschalten, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="kuerzel" value={kuerzel} />
      <input type="hidden" name="aktiv" value={aktiv ? "nein" : "ja"} />
      <button type="submit" disabled={laeuft} className="rounded-md border px-2 py-1 text-sm">{aktiv ? "Deaktivieren" : "Aktivieren"}</button>
      <Status s={status} />
    </form>
  );
}
