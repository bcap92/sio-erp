"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { badgeLoeschen, badgeSpeichern } from "@/module/zeit/terminal-aktionen";

const leer: ZeitStatus = {};

export function BadgeFormular({ benutzerId, vorhanden }: { benutzerId: string; vorhanden: boolean }) {
  const [status, aktion, laeuft] = useActionState(badgeSpeichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3" autoComplete="off">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <label className="flex flex-col gap-1 text-sm">Badge<input name="badge" required placeholder="Badge an den Leser halten" className="w-56" /></label>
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
