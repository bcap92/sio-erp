"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { zahlungsempfaengerSichern, type ZahlungsempfaengerStatus } from "@/module/belege/aktionen";

const leer: ZahlungsempfaengerStatus = {};
const feld = "";

export interface ZahlungsempfaengerWerte {
  name: string;
  strasse: string;
  hausnummer: string;
  plz: string;
  ort: string;
  land: string;
  qrIban: string;
  telefon: string;
  email: string;
  webseite: string;
}

export function ZahlungsempfaengerFormular({ w: gespeichert }: { w: ZahlungsempfaengerWerte }) {
  const [status, aktion, laeuft] = useActionState(zahlungsempfaengerSichern, leer);
  const w = status.werte ?? gespeichert;
  return (
    <form action={aktion} key={status.versuch ?? 0} className="mt-6 grid max-w-2xl grid-cols-6 gap-3">
      <label className="col-span-6 flex flex-col text-sm">Firmenname<input name="name" required defaultValue={w.name}  /></label>
      <label className="col-span-4 flex flex-col text-sm">Strasse<input name="strasse" defaultValue={w.strasse}  /></label>
      <label className="col-span-2 flex flex-col text-sm">Hausnummer<input name="hausnummer" defaultValue={w.hausnummer}  /></label>
      <label className="col-span-1 flex flex-col text-sm">PLZ<input name="plz" required defaultValue={w.plz}  /></label>
      <label className="col-span-4 flex flex-col text-sm">Ort<input name="ort" required defaultValue={w.ort}  /></label>
      <label className="col-span-1 flex flex-col text-sm">Land<input name="land" defaultValue={w.land} maxLength={2}  /></label>
      <label className="col-span-2 flex flex-col text-sm">Telefon<input name="telefon" defaultValue={w.telefon} placeholder="+41 …" /></label>
      <label className="col-span-2 flex flex-col text-sm">E-Mail<input name="email" type="email" defaultValue={w.email} /></label>
      <label className="col-span-2 flex flex-col text-sm">Webseite<input name="webseite" defaultValue={w.webseite} /></label>
      <label className="col-span-6 flex flex-col text-sm">
        QR-IBAN
        <input name="qrIban" required defaultValue={w.qrIban} autoComplete="off" placeholder="CH.. 3…" className={`font-mono`} />
      </label>
      <div className="col-span-6 flex items-center gap-3">
        <button type="submit" disabled={laeuft}>Speichern</button>
        <Status s={status} />
      </div>
    </form>
  );
}
