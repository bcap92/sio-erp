"use client";

import { useActionState, useEffect, useState } from "react";
import { Status } from "@/components/status";
import { auswahlSichern, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};

/** Neuer Eintrag in einer Liste; nach dem Hinzufügen wird das Feld geleert. */
export function NeuerEintrag({ kategorie }: { kategorie: string }) {
  const [status, aktion, laeuft] = useActionState(auswahlSichern, leer);
  const [bezeichnung, setBezeichnung] = useState("");
  const [reihenfolge, setReihenfolge] = useState("");
  useEffect(() => {
    if (status.meldung) {
      setBezeichnung("");
      setReihenfolge("");
    }
  }, [status]);
  return (
    <form action={aktion} className="flex flex-wrap items-end gap-2" data-neu={kategorie}>
      <input type="hidden" name="kategorie" value={kategorie} />
      <label className="flex flex-col gap-1 text-sm">
        Neuer Eintrag
        <input name="bezeichnung" required value={bezeichnung} onChange={(e) => setBezeichnung(e.target.value)} className="w-64" />
      </label>
      <label className="flex flex-col gap-1 text-sm" title="Kleinere Zahl steht weiter oben; leer = 0">
        Reihenfolge
        <input name="reihenfolge" inputMode="numeric" value={reihenfolge} onChange={(e) => setReihenfolge(e.target.value)} className="w-20" />
      </label>
      <button type="submit" disabled={laeuft}>Hinzufügen</button>
      <Status s={status} />
    </form>
  );
}

/** Bestehender Eintrag: Bezeichnung, Reihenfolge und aktiv ändern. */
export function Eintrag({ e }: { e: { id: string; kategorie: string; bezeichnung: string; reihenfolge: number; aktiv: boolean } }) {
  const [status, aktion, laeuft] = useActionState(auswahlSichern, leer);
  const [bezeichnung, setBezeichnung] = useState(e.bezeichnung);
  const [reihenfolge, setReihenfolge] = useState(String(e.reihenfolge));
  const [aktiv, setAktiv] = useState(e.aktiv);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2 py-1">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="kategorie" value={e.kategorie} />
      <input name="bezeichnung" aria-label="Bezeichnung" required value={bezeichnung} onChange={(x) => setBezeichnung(x.target.value)} className={`w-64 ${aktiv ? "" : "text-neutral-400"}`} />
      <input name="reihenfolge" aria-label="Reihenfolge" inputMode="numeric" value={reihenfolge} onChange={(x) => setReihenfolge(x.target.value)} className="w-20" />
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="aktiv" value="1" checked={aktiv} onChange={(x) => setAktiv(x.target.checked)} />
        aktiv
      </label>
      <button type="submit" data-neutral disabled={laeuft} className="text-sm">Speichern</button>
      <Status s={status} />
    </form>
  );
}
