"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { ci40VorgabenEinspielen, vorgabeSpeichern, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export function VorgabeFormular({ schluessel, wert, heute }: { schluessel: string; wert: string | null; heute: string }) {
  const [status, aktion, laeuft] = useActionState(vorgabeSpeichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="schluessel" value={schluessel} />
      <input name="wert" defaultValue={wert ?? ""} required className={`${feld} w-24`} aria-label="Wert" />
      <input name="gueltigAb" type="date" defaultValue={heute} className={feld} aria-label="gültig ab" />
      <button type="submit" disabled={laeuft} className="rounded-md border px-2 py-1 text-sm">Speichern</button>
      <Status s={status} />
    </form>
  );
}

export function EinspielenFormular() {
  const [status, aktion, laeuft] = useActionState(ci40VorgabenEinspielen, leer);
  return (
    <form action={aktion} className="mt-4 flex items-center gap-4">
      <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Ci40-Startwerte einspielen</button>
      <Status s={status} />
    </form>
  );
}
