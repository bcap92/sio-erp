"use client";

import { ROLLEN, ROLLEN_NAMEN } from "@sio/rechte";
import { useActionState } from "react";
import type { BenutzerMitRollen } from "@/module/verwaltung/benutzer";
import { kontoAnlegen, rollenSpeichern, type AktionsStatus } from "@/module/verwaltung/aktionen";

const leer: AktionsStatus = {};

function Status({ s }: { s: AktionsStatus }) {
  if (s.fehler) return <span className="text-sm text-red-700">{s.fehler}</span>;
  if (s.meldung) return <span className="text-sm text-green-700">{s.meldung}</span>;
  return null;
}

export function RollenFormular({ benutzer }: { benutzer: BenutzerMitRollen }) {
  const [status, aktion, laeuft] = useActionState(rollenSpeichern, leer);
  return (
    <form action={aktion} className="rounded-lg border border-neutral-200 p-4">
      <input type="hidden" name="benutzerId" value={benutzer.id} />
      <p className="font-medium">
        {benutzer.name} <span className="text-sm text-neutral-500">{benutzer.username ?? benutzer.email}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-4">
        {ROLLEN.map((r) => (
          <label key={r} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name={`rolle_${r}`} defaultChecked={benutzer.rollen.includes(r)} />
            {ROLLEN_NAMEN[r]}
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-3 py-1 text-sm">
          Speichern
        </button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function KontoFormular() {
  const [status, aktion, laeuft] = useActionState(kontoAnlegen, leer);
  return (
    <form action={aktion} className="mt-4 flex max-w-sm flex-col gap-3">
      <input name="name" placeholder="Vorname Nachname" required className="rounded-md border px-3 py-2" />
      <input name="benutzername" placeholder="Benutzername" required className="rounded-md border px-3 py-2" />
      <input name="passwort" type="password" placeholder="Startpasswort (mind. 12 Zeichen)" required minLength={12} className="rounded-md border px-3 py-2" />
      <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-2">
        Konto anlegen
      </button>
      <Status s={status} />
    </form>
  );
}
