"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { gangWoche, werkauftragAusAb, type FormStatus } from "@/module/planung/aktionen";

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

export function WocheFormular({ werkauftragId, gangId, woche, optionen }: { werkauftragId: string; gangId: string; woche: string | null; optionen: { wert: string; text: string }[] }) {
  const [status, aktion, laeuft] = useActionState(gangWoche, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="werkauftragId" value={werkauftragId} />
      <input type="hidden" name="gangId" value={gangId} />
      <select
        name="woche"
        defaultValue={woche ?? ""}
        disabled={laeuft}
        aria-label="Geplante Woche"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={woche ? "" : "text-neutral-500"}
      >
        <option value="">nicht eingeplant</option>
        {optionen.map((o) => (
          <option key={o.wert} value={o.wert}>{o.text}</option>
        ))}
      </select>
      <Status s={status} />
    </form>
  );
}
