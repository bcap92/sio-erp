"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Status } from "@/components/status";
import { kontaktNeu, kontaktSpeichern, kontaktUmschalten, type KontaktStatus } from "@/module/kontakte/aktionen";

const leer: KontaktStatus = {};
const feld = "rounded-md border px-2 py-1 text-sm";
const ROLLEN: [string, string][] = [
  ["endkunde", "Endkunde"],
  ["fachpartner", "Fachpartner"],
  ["lieferant", "Lieferant"],
  ["architekt", "Architekt"],
];

export interface KontaktWerte {
  id?: string;
  art: "firma" | "person";
  name?: string | null;
  vorname?: string | null;
  anrede?: string | null;
  zusatz?: string | null;
  firmaId?: string | null;
  funktion?: string | null;
  strasse?: string | null;
  plz?: string | null;
  ort?: string | null;
  land?: string | null;
  telefon?: string | null;
  mobile?: string | null;
  email?: string | null;
  web?: string | null;
  notiz?: string | null;
  /** Rabatt in Prozent als Text; undefined = für diese Person ausgeblendet */
  rabatt?: string | null;
  zahlungsfrist?: string | null;
  rollen?: string[];
}

function Feld({ name, titel, wert, breit, typ }: { name: string; titel: string; wert?: string | null | undefined; breit?: boolean; typ?: string }) {
  return (
    <label className={`flex flex-col text-sm ${breit ? "col-span-2" : ""}`}>
      {titel}
      <input name={name} type={typ ?? "text"} defaultValue={wert ?? ""} className={feld} />
    </label>
  );
}

export function KontaktFormular({ werte: start, firmen }: { werte: KontaktWerte; firmen: { id: string; nummer: number; name: string; ort: string | null }[] }) {
  const neu = !start.id;
  const [status, aktion, laeuft] = useActionState(neu ? kontaktNeu : kontaktSpeichern, leer);
  const werte: KontaktWerte = status.werte ? ({ ...start, ...status.werte, art: start.art } as KontaktWerte) : start;
  const person = werte.art === "person";
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-3xl grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4">
      {werte.id && <input type="hidden" name="id" value={werte.id} />}
      <input type="hidden" name="art" value={werte.art} />
      {person && (
        <label className="col-span-2 flex flex-col text-sm">
          Firma (für Ansprechpersonen)
          <select name="firmaId" defaultValue={werte.firmaId ?? ""} className={feld}>
            <option value="">– keine (Privatperson) –</option>
            {firmen.map((f) => (
              <option key={f.id} value={f.id}>{`${f.name}${f.ort ? `, ${f.ort}` : ""} (${f.nummer})`}</option>
            ))}
          </select>
        </label>
      )}
      {person && <Feld name="anrede" titel="Anrede" wert={werte.anrede} />}
      {person && <Feld name="vorname" titel="Vorname" wert={werte.vorname} />}
      <Feld name="name" titel={person ? "Nachname" : "Firmenname"} wert={werte.name} />
      {person ? <Feld name="funktion" titel="Funktion" wert={werte.funktion} /> : <Feld name="zusatz" titel="Zusatz (Abteilung, c/o)" wert={werte.zusatz} />}
      <Feld name="strasse" titel="Strasse" wert={werte.strasse} breit />
      <Feld name="plz" titel="PLZ" wert={werte.plz} />
      <Feld name="ort" titel="Ort" wert={werte.ort} />
      <Feld name="land" titel="Land (Code)" wert={werte.land ?? "CH"} />
      <Feld name="telefon" titel="Telefon" wert={werte.telefon} typ="tel" />
      <Feld name="mobile" titel="Mobile" wert={werte.mobile} typ="tel" />
      <Feld name="email" titel="E-Mail" wert={werte.email} typ="email" />
      {!person && <Feld name="web" titel="Webseite" wert={werte.web} />}
      <fieldset className="col-span-2 flex flex-wrap gap-4 text-sm">
        <legend className="mb-1">Rollen</legend>
        {ROLLEN.map(([w, t]) => (
          <label key={w} className="flex items-center gap-1">
            <input type="checkbox" name="rollen" value={w} defaultChecked={werte.rollen?.includes(w)} />
            {t}
          </label>
        ))}
      </fieldset>
      {werte.rabatt !== undefined && (
        <label className="flex flex-col text-sm">
          Rabatt Fachpartner (%)
          <input name="rabatt" defaultValue={werte.rabatt ?? ""} inputMode="decimal" placeholder="z. B. 12.5" className={feld} />
        </label>
      )}
      {werte.zahlungsfrist !== undefined && (
        <label className="flex flex-col text-sm">
          Zahlungsfrist Fachpartner (Tage)
          <input name="zahlungsfrist" defaultValue={werte.zahlungsfrist ?? ""} inputMode="numeric" placeholder="leer = allgemeine Frist" className={feld} />
        </label>
      )}
      <label className="col-span-2 flex flex-col text-sm">
        Notiz
        <textarea name="notiz" defaultValue={werte.notiz ?? ""} rows={3} className={feld} />
      </label>
      {status.dubletten && status.dubletten.length > 0 && (
        <div className="col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm" role="alert">
          <p className="font-medium">Diesen Kontakt gibt es vielleicht schon:</p>
          <ul className="mt-1 list-disc pl-5">
            {status.dubletten.map((d) => (
              <li key={d.id}>
                <Link href={`/kontakte/${d.id}`} className="underline">{`${d.anzeigename}${d.ort ? `, ${d.ort}` : ""} (${d.nummer})`}</Link>
                {d.grund === "email" ? " – gleiche E-Mail" : " – gleicher Name am gleichen Ort"}
              </li>
            ))}
          </ul>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" name="trotzDublette" value="ja" /> Trotzdem als neuen Kontakt anlegen
          </label>
        </div>
      )}
      <div className="col-span-2 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">{neu ? "Kontakt anlegen" : "Speichern"}</button>
        {!status.dubletten?.length && <Status s={status} />}
      </div>
    </form>
  );
}

export function AktivFormular({ id, aktiv }: { id: string; aktiv: boolean }) {
  const [status, aktion, laeuft] = useActionState(kontaktUmschalten, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="aktiv" value={aktiv ? "nein" : "ja"} />
      <button type="submit" disabled={laeuft} className="rounded-md border px-3 py-1 text-sm">{aktiv ? "Deaktivieren" : "Wieder aktivieren"}</button>
      <Status s={status} />
    </form>
  );
}
