"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { einheitSpeichern, einheitUmschalten, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "";

export function EinheitFormular() {
  const [status, aktion, laeuft] = useActionState(einheitSpeichern, leer);
  return (
    <form action={aktion} className="mt-4 flex flex-wrap items-end gap-3">
      <label className="flex flex-col text-sm">Kürzel<input name="kuerzel" required maxLength={10} placeholder="z. B. Set" className={`w-28`} /></label>
      <label className="flex flex-col text-sm">Bezeichnung<input name="bezeichnung" required placeholder="z. B. Beschlagset" className={`w-56`} /></label>
      <button type="submit" disabled={laeuft}>Einheit anlegen</button>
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
      <button data-neutral type="submit" disabled={laeuft}>{aktiv ? "Deaktivieren" : "Aktivieren"}</button>
      <Status s={status} />
    </form>
  );
}
