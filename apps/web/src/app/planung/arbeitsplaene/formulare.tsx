"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { arbeitsgangLoeschen, arbeitsgangSichern, arbeitsplanAnlegen, arbeitsplanKopfSichern, type FormStatus } from "@/module/planung/aktionen";

const leer: FormStatus = {};

export function NeuerPlanFormular() {
  const [status, aktion, laeuft] = useActionState(arbeitsplanAnlegen, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" required defaultValue={w.bezeichnung ?? ""} placeholder="z. B. COVER Standard" className="w-64" /></label>
      <label className="flex flex-col gap-1 text-sm">Produkt (Artikelnummer, freiwillig)<input name="artikelnummer" defaultValue={w.artikelnummer ?? ""} className="w-56" /></label>
      <button type="submit" disabled={laeuft}>Arbeitsplan anlegen</button>
      <Status s={status} />
    </form>
  );
}

export function PlanKopfFormular({ id, bezeichnung, artikelnummer, aktiv }: { id: string; bezeichnung: string; artikelnummer: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(arbeitsplanKopfSichern, leer);
  const w = status.werte;
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" required defaultValue={w?.bezeichnung ?? bezeichnung} className="w-64" /></label>
      <label className="flex flex-col gap-1 text-sm">Produkt (Artikelnummer)<input name="artikelnummer" defaultValue={w?.artikelnummer ?? artikelnummer} className="w-56" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Status
        <select name="aktiv" defaultValue={(w ? w.aktiv === "ja" : aktiv) ? "ja" : "nein"}>
          <option value="ja">Aktiv</option>
          <option value="nein">Deaktiviert</option>
        </select>
      </label>
      <button type="submit" data-neutral disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}

export interface GangWerte {
  id?: string;
  position: string;
  bezeichnung: string;
  arbeitsplatzId: string;
  ruestzeit: string;
  stueckzeit: string;
}

export function ArbeitsgangFormular({ planId, plaetze, start }: { planId: string; plaetze: { id: string; kuerzel: string; bezeichnung: string }[]; start: GangWerte }) {
  const [status, aktion, laeuft] = useActionState(arbeitsgangSichern, leer);
  const w = status.werte;
  const wert = (k: keyof GangWerte) => w?.[k] ?? start[k] ?? "";
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="arbeitsplanId" value={planId} />
      {start.id && <input type="hidden" name="id" value={start.id} />}
      <label className="flex flex-col gap-1 text-sm">Pos.<input name="position" required inputMode="numeric" defaultValue={wert("position")} className="w-20" /></label>
      <label className="flex flex-col gap-1 text-sm">Arbeitsgang<input name="bezeichnung" required defaultValue={wert("bezeichnung")} placeholder="z. B. Profile sägen" className="w-56" /></label>
      <label className="flex flex-col gap-1 text-sm">
        Arbeitsplatz
        <select name="arbeitsplatzId" required defaultValue={wert("arbeitsplatzId")}>
          <option value="">wählen</option>
          {plaetze.map((p) => (
            <option key={p.id} value={p.id}>{p.kuerzel} – {p.bezeichnung}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Rüstzeit Min.<input name="ruestzeit" required inputMode="decimal" defaultValue={wert("ruestzeit")} className="w-28" /></label>
      <label className="flex flex-col gap-1 text-sm">Stückzeit Min.<input name="stueckzeit" required inputMode="decimal" defaultValue={wert("stueckzeit")} className="w-28" /></label>
      <button type="submit" disabled={laeuft}>{start.id ? "Speichern" : "Hinzufügen"}</button>
      <Status s={status} />
    </form>
  );
}

export function GangEntfernen({ planId, id }: { planId: string; id: string }) {
  const [status, aktion, laeuft] = useActionState(arbeitsgangLoeschen, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="arbeitsplanId" value={planId} />
      <input type="hidden" name="id" value={id} />
      <button data-neutral type="submit" disabled={laeuft}>Entfernen</button>
      <Status s={status} />
    </form>
  );
}
