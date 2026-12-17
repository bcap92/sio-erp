"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { ci40VorgabenEinspielen, vorgabeSpeichern, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "";

export function VorgabeFormular({ schluessel, wert, heute }: { schluessel: string; wert: string | null; heute: string }) {
  const [status, aktion, laeuft] = useActionState(vorgabeSpeichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="schluessel" value={schluessel} />
      <input name="wert" defaultValue={wert ?? ""} required className={`w-24`} aria-label="Wert" />
      <input name="gueltigAb" type="date" defaultValue={heute}  aria-label="gültig ab" />
      <button data-neutral type="submit" disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}

export function EinspielenFormular() {
  const [status, aktion, laeuft] = useActionState(ci40VorgabenEinspielen, leer);
  return (
    <form action={aktion} className="mt-4 flex items-center gap-4">
      <button type="submit" disabled={laeuft}>Ci40-Startwerte einspielen</button>
      <Status s={status} />
    </form>
  );
}
