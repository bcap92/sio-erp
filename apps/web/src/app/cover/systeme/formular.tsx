"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { ci40TeileEinspielen, systemSichern, type CoverStatus } from "@/module/cover/aktionen";

export interface Teil {
  artikelId: string;
  nummer: string;
  bezeichnung: string;
}

export interface SystemWerte {
  id: string;
  name: string;
  aktiv: boolean;
  glasleisteId: string;
  laufprofilUntenId: string;
  laufprofilObenId: string;
  laufprofilOben2Id: string;
  glastypIds: string[];
}

const leer: CoverStatus = {};

function Auswahl({ name, titel, teile, wert, frei }: { name: string; titel: string; teile: Teil[]; wert: string; frei?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {titel}
      <select name={name} defaultValue={wert} required={!frei} className="w-64">
        <option value="">{frei ?? "wählen"}</option>
        {teile.map((t) => <option key={t.artikelId} value={t.artikelId}>{`${t.nummer} ${t.bezeichnung}`}</option>)}
      </select>
    </label>
  );
}

export function SystemFormular({ s, glasleisten, laufprofile, glastypen }: { s: SystemWerte | null; glasleisten: Teil[]; laufprofile: Teil[]; glastypen: Teil[] }) {
  const [status, aktion, laeuft] = useActionState(systemSichern, leer);
  const w = status.werte;
  const glas = new Set(s?.glastypIds ?? []);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-col gap-4">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Name<input name="name" required defaultValue={w?.name ?? s?.name ?? ""} placeholder="z. B. COVER 2.0" className="w-48" /></label>
        <Auswahl name="glasleisteId" titel="Glasleistenprofil" teile={glasleisten} wert={w?.glasleisteId ?? s?.glasleisteId ?? ""} />
        <Auswahl name="laufprofilUntenId" titel="Laufprofil unten" teile={laufprofile} wert={w?.laufprofilUntenId ?? s?.laufprofilUntenId ?? ""} />
        <Auswahl name="laufprofilObenId" titel="Laufprofil oben" teile={laufprofile} wert={w?.laufprofilObenId ?? s?.laufprofilObenId ?? ""} />
        <Auswahl name="laufprofilOben2Id" titel="Zweites Profil oben (z. B. AMP2)" teile={laufprofile} wert={w?.laufprofilOben2Id ?? s?.laufprofilOben2Id ?? ""} frei="keins" />
      </div>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <legend className="mb-1">Erlaubte Glastypen</legend>
        {glastypen.map((g) => (
          <label key={g.artikelId} className="flex items-center gap-2"><input type="checkbox" name="glastyp" value={g.artikelId} defaultChecked={glas.has(g.artikelId)} />{`${g.nummer} ${g.bezeichnung}`}</label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        {s && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aktiv" value="1" defaultChecked={s.aktiv} />aktiv</label>}
        <button type="submit" disabled={laeuft}>{s ? "Speichern" : "System anlegen"}</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function Ci40Formular() {
  const [status, aktion, laeuft] = useActionState(ci40TeileEinspielen, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-4">
      <button type="submit" data-neutral disabled={laeuft}>Teile aus Ci40 übernehmen</button>
      <Status s={status} />
    </form>
  );
}
