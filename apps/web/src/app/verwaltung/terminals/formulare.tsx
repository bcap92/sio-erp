"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { terminalEinrichten, terminalUmschalten } from "@/module/zeit/terminal-aktionen";

const leer: ZeitStatus = {};

export function EinrichtenFormular() {
  const [status, aktion, laeuft] = useActionState(terminalEinrichten, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" required defaultValue={w.bezeichnung ?? ""} placeholder="z. B. Eingang oder Säge 1" className="w-64" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Art
        <select name="art" defaultValue={w.art ?? "terminal"}>
          <option value="terminal">Badge-Terminal (nur Stempeln)</option>
          <option value="tablet">Tablet am Arbeitsplatz (Stempeln und Arbeitsgänge)</option>
        </select>
      </label>
      <button type="submit" disabled={laeuft}>Dieses Gerät einrichten</button>
      <Status s={status} />
    </form>
  );
}

export function UmschaltenFormular({ id, aktiv }: { id: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(terminalUmschalten, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="aktiv" value={aktiv ? "0" : "1"} />
      <button type="submit" data-neutral disabled={laeuft} className="px-3 py-1 text-xs">{aktiv ? "Sperren" : "Wieder freigeben"}</button>
      <Status s={status} />
    </form>
  );
}
