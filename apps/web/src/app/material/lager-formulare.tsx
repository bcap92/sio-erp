"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { buchungSichern, lagerplatzSichern, lagerplatzUmschalten, standardplatzSichern, type LagerStatus } from "@/module/material/lager-aktionen";

const leer: LagerStatus = {};
type Platz = { id: string; code: string; bezeichnung: string | null };

export function BuchungFormular({ artikelId, plaetze, standardPlatz, einheit, arten }: { artikelId: string; plaetze: Platz[]; standardPlatz: string | null; einheit: string; arten: { wert: string; text: string }[] }) {
  const [status, aktion, laeuft] = useActionState(buchungSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="artikelId" value={artikelId} />
      <label className="flex flex-col gap-1 text-sm">
        Buchung
        <select name="art" defaultValue={w.art ?? arten[0]?.wert}>
          {arten.map((a) => <option key={a.wert} value={a.wert}>{a.text}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Lagerplatz
        <select name="lagerplatzId" required defaultValue={w.lagerplatzId ?? standardPlatz ?? ""}>
          <option value="">wählen</option>
          {plaetze.map((p) => <option key={p.id} value={p.id}>{p.bezeichnung ? `${p.code} – ${p.bezeichnung}` : p.code}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">{`Menge (${einheit})`}<input name="menge" required inputMode="decimal" defaultValue={w.menge ?? ""} className="w-28" /></label>
      <label className="flex flex-col gap-1 text-sm">Bemerkung<input name="bemerkung" defaultValue={w.bemerkung ?? ""} placeholder="z. B. Lieferschein-Nr." className="w-64" /></label>
      <button type="submit" disabled={laeuft}>Buchen</button>
      <Status s={status} />
    </form>
  );
}

export function StandardplatzFormular({ artikelId, plaetze, aktuell }: { artikelId: string; plaetze: Platz[]; aktuell: string | null }) {
  const [status, aktion, laeuft] = useActionState(standardplatzSichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="artikelId" value={artikelId} />
      <span className="text-neutral-500">Üblicher Lagerplatz</span>
      <select name="lagerplatzId" defaultValue={aktuell ?? ""} disabled={laeuft} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="">keiner</option>
        {plaetze.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
      </select>
      <Status s={status} />
    </form>
  );
}

export function LagerplatzFormular() {
  const [status, aktion, laeuft] = useActionState(lagerplatzSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Code<input name="code" required maxLength={20} defaultValue={w.code ?? ""} placeholder="z. B. A-01-03" className="w-40" /></label>
      <label className="flex flex-col gap-1 text-sm">Bezeichnung<input name="bezeichnung" defaultValue={w.bezeichnung ?? ""} placeholder="z. B. Profilregal links" className="w-64" /></label>
      <button type="submit" disabled={laeuft}>Lagerplatz anlegen</button>
      <Status s={status} />
    </form>
  );
}

export function LagerplatzUmschalten({ id, aktiv }: { id: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(lagerplatzUmschalten, leer);
  return (
    <form action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="aktiv" value={aktiv ? "nein" : "ja"} />
      <button data-neutral type="submit" disabled={laeuft}>{aktiv ? "Deaktivieren" : "Aktivieren"}</button>
      <Status s={status} />
    </form>
  );
}
