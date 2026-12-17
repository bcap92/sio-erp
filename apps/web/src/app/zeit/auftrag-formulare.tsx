"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import type { ZeitStatus } from "@/module/zeit/aktionen";
import { auftragStornoSichern, startSichern, stoppSichern, stundenSichern } from "@/module/zeit/auftrag-aktionen";

const leer: ZeitStatus = {};

export interface GangOption {
  id: string;
  gruppe: string;
  text: string;
}

export function StartFormular({ gaenge, laeuft: lauftGang }: { gaenge: GangOption[]; laeuft: boolean }) {
  const [status, aktion, laeuft] = useActionState(startSichern, leer);
  const [stopStatus, stopp, stoppt] = useActionState(stoppSichern, leer);
  const gruppen = [...new Set(gaenge.map((g) => g.gruppe))];
  return (
    <div className="flex flex-col gap-3">
      <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Arbeitsgang
          <select name="gang" defaultValue="" className="w-[28rem] max-w-full">
            <option value="">– wählen –</option>
            {gruppen.map((gr) => (
              <optgroup key={gr} label={gr}>
                {gaenge.filter((g) => g.gruppe === gr).map((g) => <option key={g.id} value={g.id}>{g.text}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">oder Code scannen<input name="code" autoComplete="off" placeholder="Barcode" className="w-56 font-mono" /></label>
        <button type="submit" data-primaer disabled={laeuft} className="px-6">Start</button>
      </form>
      <Status s={status} />
      {lauftGang && (
        <form action={stopp} className="flex items-center gap-3">
          <button type="submit" data-neutral disabled={stoppt}>Stopp</button>
          <Status s={stopStatus} />
        </form>
      )}
    </div>
  );
}

export function StundenFormular({ projekte, heute }: { projekte: { id: string; text: string }[]; heute: string }) {
  const [status, aktion, laeuft] = useActionState(stundenSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Projekt
        <select name="projektId" required defaultValue={w.projektId ?? ""} className="w-80 max-w-full">
          <option value="">– wählen –</option>
          {projekte.map((p) => <option key={p.id} value={p.id}>{p.text}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Datum<input name="tag" type="date" required defaultValue={w.tag ?? heute} /></label>
      <label className="flex flex-col gap-1 text-sm">Dauer (h)<input name="dauer" required placeholder="z. B. 2:30" defaultValue={w.dauer ?? ""} className="w-24" /></label>
      <label className="flex flex-col gap-1 text-sm">Bemerkung<input name="bemerkung" defaultValue={w.bemerkung ?? ""} className="w-56" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Erfassen</button>
      <Status s={status} />
    </form>
  );
}

export function AuftragStorno({ id, mitGrund }: { id: string; mitGrund: boolean }) {
  const [status, aktion, laeuft] = useActionState(auftragStornoSichern, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      {mitGrund && <input name="grund" required placeholder="Grund" className="w-28 py-0.5 text-xs" aria-label="Grund für Storno" />}
      <button type="submit" data-neutral disabled={laeuft} className="px-2.5 py-0.5 text-xs">Stornieren</button>
      <Status s={status} />
    </form>
  );
}
