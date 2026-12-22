"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { vorkalkulationUebernehmen, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};

/** Übernimmt die Vorkalkulation als Position in den Offert-Entwurf des Projekts (oder eine neue Offerte). */
export function VorkalkUebernehmen({ id, bereit }: { id: string; bereit: boolean }) {
  const [status, aktion, laeuft] = useActionState(vorkalkulationUebernehmen, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={laeuft || !bereit} title={bereit ? undefined : "Erst wenn alle Preise da sind"}>In Offerte übernehmen</button>
      <Status s={status} />
    </form>
  );
}
