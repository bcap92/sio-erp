"use client";

import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { bearbeitungsartSichern, ci40BearbeitungsartenEinspielen, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};

export function Ci40BearbeitungenFormular() {
  const [status, aktion, laeuft] = useActionState(ci40BearbeitungsartenEinspielen, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-4">
      <button type="submit" data-neutral disabled={laeuft}>Bearbeitungsarten aus Ci40 übernehmen</button>
      <Status s={status} />
    </form>
  );
}

/** Werte der Eigenschaften einer Bearbeitungsart und aktiv. */
export function BearbeitungsartFormular({ id, aktiv, eigenschaften }: { id: string; aktiv: boolean; eigenschaften: { code: string; name: string; wert: string }[] }) {
  const [status, aktion, laeuft] = useActionState(bearbeitungsartSichern, leer);
  const [ak, setAk] = useState(aktiv);
  return (
    <form action={aktion} className="flex flex-wrap items-end gap-3" data-bearbeitungsart={id}>
      <input type="hidden" name="id" value={id} />
      {eigenschaften.map((e) => (
        <label key={e.code} className="flex flex-col gap-1 text-xs" title={e.code}>
          {e.name || e.code}
          <input name={`wert_${e.code}`} defaultValue={e.wert} className="w-32 text-sm" />
        </label>
      ))}
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="aktiv" value="1" checked={ak} onChange={(x) => setAk(x.target.checked)} />
        aktiv
      </label>
      <button type="submit" data-neutral disabled={laeuft} className="text-sm">Speichern</button>
      <Status s={status} />
    </form>
  );
}
