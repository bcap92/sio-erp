"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { projektNeu, projektSpeichern, statusSpeichern, type ProjektStatusMeldung } from "@/module/projekte/aktionen";

const leer: ProjektStatusMeldung = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export interface Auswahl {
  id: string;
  nummer: number;
  name: string;
  ort: string | null;
}

const ROLLEN: { rolle: string; titel: string; hinweis?: string }[] = [
  { rolle: "endkunde", titel: "Endkunde *" },
  { rolle: "besteller", titel: "Besteller (Fachpartner)" },
  { rolle: "rechnung", titel: "Rechnungsempfänger", hinweis: "leer = Besteller" },
  { rolle: "lieferung", titel: "Lieferadresse", hinweis: "leer = Endkunde" },
  { rolle: "architekt", titel: "Architekt" },
];

export function ProjektFormular({
  id,
  start,
  kontakte,
  fachpartner,
  mitarbeitende,
}: {
  id?: string;
  start: Record<string, string>;
  kontakte: Auswahl[];
  fachpartner: Auswahl[];
  mitarbeitende: { id: string; name: string }[];
}) {
  const [status, aktion, laeuft] = useActionState(id ? projektSpeichern : projektNeu, leer);
  const w = status.werte ?? start;
  const text = (k: Auswahl) => `${k.name}${k.ort ? `, ${k.ort}` : ""} (${k.nummer})`;
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-3xl grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4">
      {id && <input type="hidden" name="id" value={id} />}
      <label className="col-span-2 flex flex-col text-sm">
        Bezeichnung *
        <input name="bezeichnung" required defaultValue={w.bezeichnung ?? ""} placeholder="z. B. Balkonverglasung Haus B" className={feld} />
      </label>
      {ROLLEN.map((r) => (
        <label key={r.rolle} className="flex flex-col text-sm">
          {r.titel}
          {r.hinweis && <span className="text-xs text-neutral-500">{r.hinweis}</span>}
          <select name={`rolle_${r.rolle}`} defaultValue={w[`rolle_${r.rolle}`] ?? ""} className={feld}>
            <option value="">–</option>
            {(r.rolle === "besteller" ? fachpartner : kontakte).map((k) => (
              <option key={k.id} value={k.id}>{text(k)}</option>
            ))}
          </select>
        </label>
      ))}
      <label className="flex flex-col text-sm">
        Zuständig
        <select name="verantwortlichId" defaultValue={w.verantwortlichId ?? ""} className={feld}>
          <option value="">–</option>
          {mitarbeitende.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </label>
      <fieldset className="col-span-2 grid grid-cols-3 gap-3 text-sm">
        <legend className="mb-1">Liegenschaft (Montageort)</legend>
        <label className="col-span-3 flex flex-col">Strasse<input name="liegenschaftStrasse" defaultValue={w.liegenschaftStrasse ?? ""} className={feld} /></label>
        <label className="flex flex-col">PLZ<input name="liegenschaftPlz" defaultValue={w.liegenschaftPlz ?? ""} className={feld} /></label>
        <label className="col-span-2 flex flex-col">Ort<input name="liegenschaftOrt" defaultValue={w.liegenschaftOrt ?? ""} className={feld} /></label>
      </fieldset>
      <label className="col-span-2 flex flex-col text-sm">
        Notiz
        <textarea name="notiz" rows={3} defaultValue={w.notiz ?? ""} className={feld} />
      </label>
      <div className="col-span-2 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">{id ? "Speichern" : "Projekt anlegen"}</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function StatusFormular({ id, status: aktuell, optionen }: { id: string; status: string; optionen: [string, string][] }) {
  const [status, aktion, laeuft] = useActionState(statusSpeichern, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={aktuell} className={feld} aria-label="Status">
        {optionen.map(([w, t]) => (
          <option key={w} value={w}>{t}</option>
        ))}
      </select>
      <button type="submit" disabled={laeuft} className="rounded-md border px-3 py-1 text-sm">Status setzen</button>
      <Status s={status} />
    </form>
  );
}
