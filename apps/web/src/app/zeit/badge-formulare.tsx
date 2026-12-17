"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { badgeLoeschen, badgeSpeichern, pinSpeichern } from "@/module/zeit/terminal-aktionen";

const leer: ZeitStatus = {};

export function BadgeFormular({ benutzerId, vorhanden }: { benutzerId: string; vorhanden: boolean }) {
  const [status, aktion, laeuft] = useActionState(badgeSpeichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3" autoComplete="off">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <label className="flex flex-col gap-1 text-sm">Badge<input name="badge" required placeholder="Badge an den Leser halten" className="w-56" /></label>
      <label className="flex flex-col gap-1 text-sm">{vorhanden ? "Neue PIN" : "PIN"}<input name="pin" type="password" inputMode="numeric" pattern="\d{4,8}" required placeholder="4–8 Ziffern" className="w-32" /></label>
      <button type="submit" data-neutral disabled={laeuft}>{vorhanden ? "Badge ersetzen" : "Badge zuteilen"}</button>
      <Status s={status} />
    </form>
  );
}

export function BadgeEntfernen({ benutzerId }: { benutzerId: string }) {
  const [status, aktion, laeuft] = useActionState(badgeLoeschen, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <button type="submit" data-neutral disabled={laeuft} className="px-3 py-1 text-xs">Badge entfernen</button>
      <Status s={status} />
    </form>
  );
}

export function PinFormular() {
  const [status, aktion, laeuft] = useActionState(pinSpeichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3" autoComplete="off">
      <label className="flex flex-col gap-1 text-sm">Bisherige PIN<input name="alt" type="password" inputMode="numeric" required className="w-32" /></label>
      <label className="flex flex-col gap-1 text-sm">Neue PIN<input name="neu" type="password" inputMode="numeric" pattern="\d{4,8}" required placeholder="4–8 Ziffern" className="w-32" /></label>
      <button type="submit" data-neutral disabled={laeuft}>PIN ändern</button>
      <Status s={status} />
    </form>
  );
}
