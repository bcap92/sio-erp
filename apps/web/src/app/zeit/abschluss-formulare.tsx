"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { bestaetigenSichern, freigebenSichern, oeffnenSichern } from "@/module/zeit/abschluss-aktionen";
import type { ZeitStatus } from "@/module/zeit/aktionen";

const leer: ZeitStatus = {};

export function Bestaetigen({ monat }: { monat: string }) {
  const [status, aktion, laeuft] = useActionState(bestaetigenSichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="monat" value={monat} />
      <button type="submit" disabled={laeuft}>Monat bestätigen</button>
      <Status s={status} />
    </form>
  );
}

export function Freigeben({ benutzerId, monat }: { benutzerId: string; monat: string }) {
  const [status, aktion, laeuft] = useActionState(freigebenSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input type="hidden" name="monat" value={monat} />
      <button type="submit" disabled={laeuft} className="px-3 py-1 text-xs">Freigeben</button>
      <Status s={status} />
    </form>
  );
}

export function Oeffnen({ benutzerId, monat }: { benutzerId: string; monat: string }) {
  const [status, aktion, laeuft] = useActionState(oeffnenSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input type="hidden" name="monat" value={monat} />
      <input name="grund" required placeholder="Grund" className="w-32 py-0.5 text-xs" aria-label="Grund für das Öffnen" />
      <button type="submit" data-neutral disabled={laeuft} className="px-2.5 py-0.5 text-xs">Öffnen</button>
      <Status s={status} />
    </form>
  );
}
