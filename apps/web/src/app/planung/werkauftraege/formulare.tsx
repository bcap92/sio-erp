"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { werkauftragAusAb, type FormStatus } from "@/module/planung/aktionen";

const leer: FormStatus = {};

export function WerkauftragFormular({ abId }: { abId: string }) {
  const [status, aktion, laeuft] = useActionState(werkauftragAusAb, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="abId" value={abId} />
      <button type="submit" data-primaer disabled={laeuft}>Werkauftrag erstellen</button>
      <Status s={status} />
    </form>
  );
}
