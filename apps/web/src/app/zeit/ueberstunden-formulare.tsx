"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { auszahlungEntscheidSichern, auszahlungSichern, saldobuchungSichern, saldobuchungStornoSichern, saldobuchungZurueckSichern } from "@/module/zeit/ueberstunden-aktionen";

const leer: ZeitStatus = {};

export function AuszahlungFormular() {
  const [status, aktion, laeuft] = useActionState(auszahlungSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Stunden<input name="stunden" required placeholder="z. B. 10" defaultValue={w.stunden ?? ""} className="w-24" /></label>
      <label className="flex flex-col gap-1 text-sm">Bemerkung<input name="grund" required defaultValue={w.grund ?? ""} placeholder="z. B. Auszahlung mit Dezemberlohn" className="w-72" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Auszahlung beantragen</button>
      <Status s={status} />
    </form>
  );
}

export function SaldobuchungFormular({ benutzerId, heute }: { benutzerId: string; heute: string }) {
  const [status, aktion, laeuft] = useActionState(saldobuchungSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <label className="flex flex-col gap-1 text-sm">
        Art
        <select name="art" defaultValue={w.art ?? "korrektur"}>
          <option value="korrektur">Korrektur / Startsaldo (±)</option>
          <option value="auszahlung">Auszahlung</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Datum<input name="tag" type="date" required defaultValue={w.tag ?? heute} /></label>
      <label className="flex flex-col gap-1 text-sm">Stunden<input name="stunden" required placeholder="z. B. 12:30 oder -2" defaultValue={w.stunden ?? ""} className="w-32" /></label>
      <label className="flex flex-col gap-1 text-sm">Grund<input name="grund" required defaultValue={w.grund ?? ""} placeholder="z. B. Saldo aus alter Zeiterfassung" className="w-72" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Buchen</button>
      <Status s={status} />
    </form>
  );
}

export function AuszahlungEntscheid({ id, benutzerId }: { id: string; benutzerId: string }) {
  const [status, aktion, laeuft] = useActionState(auszahlungEntscheidSichern, leer);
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

export function SaldobuchungAktion({ id, benutzerId, art }: { id: string; benutzerId: string; art: "zurueck" | "storno" }) {
  const [status, aktion, laeuft] = useActionState(art === "zurueck" ? saldobuchungZurueckSichern : saldobuchungStornoSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="benutzerId" value={benutzerId} />
      {art === "storno" && <input name="grund" required placeholder="Grund" className="w-28 py-0.5 text-xs" aria-label="Grund für Storno" />}
      <button type="submit" data-neutral disabled={laeuft} className="px-2.5 py-0.5 text-xs">{art === "zurueck" ? "Zurückziehen" : "Stornieren"}</button>
      <Status s={status} />
    </form>
  );
}
