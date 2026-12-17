"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { feiertagLoeschen, feiertagSichern, modellSichern, nachtragSichern, stempelnSichern, stornoSichern, type ZeitStatus } from "@/module/zeit/aktionen";

const leer: ZeitStatus = {};

/** Grosse Stempel-Knöpfe; angeboten wird nur, was im aktuellen Zustand erlaubt ist. */
export function StempelKnoepfe({ zustand }: { zustand: "aus" | "anwesend" | "pause" }) {
  const [status, aktion, laeuft] = useActionState(stempelnSichern, leer);
  const knoepfe: { art: string; text: string; primaer?: boolean }[] =
    zustand === "aus"
      ? [{ art: "kommen", text: "Kommen", primaer: true }]
      : zustand === "anwesend"
        ? [{ art: "pause_beginn", text: "Pause" }, { art: "gehen", text: "Gehen", primaer: true }]
        : [{ art: "pause_ende", text: "Pause beenden", primaer: true }, { art: "gehen", text: "Gehen" }];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        {knoepfe.map((k) => (
          <form key={k.art} action={aktion}>
            <input type="hidden" name="art" value={k.art} />
            <button type="submit" disabled={laeuft} className="min-w-40 px-8 py-3 text-base" {...(k.primaer ? { "data-primaer": true } : { "data-neutral": true })}>{k.text}</button>
          </form>
        ))}
      </div>
      <Status s={status} />
    </div>
  );
}

export function ModellFormular({ benutzerId, heute }: { benutzerId: string; heute: string }) {
  const [status, aktion, laeuft] = useActionState(modellSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <label className="flex flex-col gap-1 text-sm">Gültig ab<input name="gueltigAb" type="date" required defaultValue={w.gueltigAb ?? heute} /></label>
      <label className="flex flex-col gap-1 text-sm">Wochenstunden bei 100 %<input name="wochenstunden" required inputMode="decimal" defaultValue={w.wochenstunden ?? ""} placeholder="z. B. 40" className="w-28" /></label>
      <label className="flex flex-col gap-1 text-sm">Pensum %<input name="pensum" required inputMode="decimal" defaultValue={w.pensum ?? ""} placeholder="z. B. 100" className="w-24" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}

export function NachtragFormular({ benutzerId, heute }: { benutzerId: string; heute: string }) {
  const [status, aktion, laeuft] = useActionState(nachtragSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <label className="flex flex-col gap-1 text-sm">Datum<input name="tag" type="date" required defaultValue={w.tag ?? heute} /></label>
      <label className="flex flex-col gap-1 text-sm">Uhrzeit<input name="zeit" required placeholder="HH:MM" defaultValue={w.zeit ?? ""} className="w-24" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Stempelung
        <select name="art" defaultValue={w.art ?? "gehen"}>
          <option value="kommen">Kommen</option>
          <option value="pause_beginn">Pause</option>
          <option value="pause_ende">Pause Ende</option>
          <option value="gehen">Gehen</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Grund<input name="grund" required defaultValue={w.grund ?? ""} placeholder="z. B. Gehen vergessen" className="w-64" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Nachtragen</button>
      <Status s={status} />
    </form>
  );
}

export function StornoFormular({ id, benutzerId }: { id: string; benutzerId: string }) {
  const [status, aktion, laeuft] = useActionState(stornoSichern, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input name="grund" required placeholder="Grund" className="w-32 py-0.5 text-xs" aria-label="Grund für Storno" />
      <button type="submit" data-neutral disabled={laeuft} className="px-2.5 py-0.5 text-xs">Stornieren</button>
      <Status s={status} />
    </form>
  );
}

export function FeiertagFormular() {
  const [status, aktion, laeuft] = useActionState(feiertagSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Datum<input name="datum" type="date" required defaultValue={w.datum ?? ""} /></label>
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" required defaultValue={w.bezeichnung ?? ""} placeholder="z. B. Auffahrt" className="w-56" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Umfang
        <select name="anteil" defaultValue={w.anteil ?? "100"}>
          <option value="100">ganzer Tag</option>
          <option value="50">halber Tag</option>
        </select>
      </label>
      <button type="submit" disabled={laeuft}>Feiertag speichern</button>
      <Status s={status} />
    </form>
  );
}

export function FeiertagEntfernen({ datum }: { datum: string }) {
  const [status, aktion, laeuft] = useActionState(feiertagLoeschen, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="datum" value={datum} />
      <button type="submit" data-neutral disabled={laeuft} className="px-3 py-0.5 text-xs">Entfernen</button>
      <Status s={status} />
    </form>
  );
}
