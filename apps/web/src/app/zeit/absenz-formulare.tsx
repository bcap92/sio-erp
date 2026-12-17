"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { absenzErfassenSichern, absenzStornoSichern, antragSichern, anspruchSichern, entscheidSichern, zurueckziehenSichern } from "@/module/zeit/absenz-aktionen";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { ABSENZ_TEXT, type AbsenzArt } from "@/module/zeit/berechnung";

const leer: ZeitStatus = {};

/** Antrag (eigene Absenz) oder, mit benutzerId, direkte Erfassung durch Personal. */
export function AbsenzFormular({ heute, benutzerId, arten }: { heute: string; benutzerId?: string; arten: AbsenzArt[] }) {
  const [status, aktion, laeuft] = useActionState(benutzerId ? absenzErfassenSichern : antragSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      {benutzerId && <input type="hidden" name="benutzerId" value={benutzerId} />}
      <label className="flex flex-col gap-1 text-sm">
        Art
        <select name="art" defaultValue={w.art ?? arten[0]}>
          {arten.map((a) => <option key={a} value={a}>{ABSENZ_TEXT[a]}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Von<input name="von" type="date" required defaultValue={w.von ?? heute} /></label>
      <label className="flex flex-col gap-1 text-sm">Bis<input name="bis" type="date" defaultValue={w.bis ?? ""} /></label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="halbtag" value="1" defaultChecked={w.halbtag === "1"} />halber Tag</label>
      <label className="flex flex-col gap-1 text-sm">Bemerkung<input name="bemerkung" defaultValue={w.bemerkung ?? ""} className="w-56" /></label>
      <button type="submit" disabled={laeuft}>{benutzerId ? "Erfassen" : "Antrag stellen"}</button>
      <Status s={status} />
    </form>
  );
}

export function Entscheid({ id, benutzerId }: { id: string; benutzerId: string }) {
  const [status, aktion, laeuft] = useActionState(entscheidSichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input name="grund" placeholder="Grund (bei Ablehnung)" className="w-44 py-1 text-xs" aria-label="Grund" />
      <button type="submit" name="entscheid" value="ablehnen" data-neutral disabled={laeuft} className="px-3 py-1 text-xs">Ablehnen</button>
      <button type="submit" name="entscheid" value="bewilligen" disabled={laeuft} className="px-3 py-1 text-xs">Bewilligen</button>
      <Status s={status} />
    </form>
  );
}

export function Zurueckziehen({ id }: { id: string }) {
  const [status, aktion, laeuft] = useActionState(zurueckziehenSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" data-neutral disabled={laeuft} className="px-3 py-0.5 text-xs">Zurückziehen</button>
      <Status s={status} />
    </form>
  );
}

export function AbsenzStorno({ id, benutzerId }: { id: string; benutzerId: string }) {
  const [status, aktion, laeuft] = useActionState(absenzStornoSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input name="grund" required placeholder="Grund" className="w-32 py-0.5 text-xs" aria-label="Grund für Storno" />
      <button type="submit" data-neutral disabled={laeuft} className="px-2.5 py-0.5 text-xs">Stornieren</button>
      <Status s={status} />
    </form>
  );
}

export function AnspruchFormular({ benutzerId, jahr, tage }: { benutzerId: string; jahr: number; tage: string }) {
  const [status, aktion, laeuft] = useActionState(anspruchSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <input type="hidden" name="jahr" value={jahr} />
      <label className="flex flex-col gap-1 text-sm">{`Ferienanspruch ${jahr} (Tage)`}<input name="tage" required inputMode="decimal" defaultValue={w.tage ?? tage} placeholder="z. B. 25" className="w-28" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}
