"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { artikelSpeichern, preisSpeichern, type AktionsStatus } from "@/module/material/aktionen";

const leer: AktionsStatus = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export function ArtikelFormular({ einheiten }: { einheiten: { kuerzel: string; bezeichnung: string }[] }) {
  const [status, aktion, laeuft] = useActionState(artikelSpeichern, leer);
  return (
    <form action={aktion} className="grid max-w-3xl grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4">
      <label className="flex flex-col text-sm">Artikelnummer<input name="nummer" required className={feld} /></label>
      <label className="flex flex-col text-sm">Bezeichnung<input name="bezeichnung" required className={feld} /></label>
      <label className="flex flex-col text-sm">
        Einheit
        <select name="einheit" className={feld} defaultValue={einheiten[0]?.kuerzel}>
          {einheiten.map((e) => (
            <option key={e.kuerzel} value={e.kuerzel}>{`${e.kuerzel} (${e.bezeichnung})`}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col text-sm">
        Beschaffung
        <select name="beschaffung" className={feld} defaultValue="lagergefuehrt">
          <option value="lagergefuehrt">lagergeführt</option>
          <option value="auftragsbezogen">auftragsbezogen</option>
        </select>
      </label>
      <label className="flex flex-col text-sm">Stangenlänge (mm, nur Profile)<input name="lagerlaengeMm" inputMode="numeric" className={feld} /></label>
      <label className="flex flex-col text-sm">Mindestbestand (Lagereinheiten)<input name="mindestbestand" inputMode="numeric" className={feld} /></label>
      <label className="flex flex-col text-sm">Abwicklung (mm, beschichtete Fläche)<input name="abwicklungMm" inputMode="numeric" className={feld} /></label>
      <label className="flex flex-col text-sm">Abwicklung eloxiert (mm)<input name="abwicklungEloxiertMm" inputMode="numeric" className={feld} /></label>
      <div className="col-span-2 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Artikel anlegen</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function PreisFormular({ artikelId, heute }: { artikelId: string; heute: string }) {
  const [status, aktion, laeuft] = useActionState(preisSpeichern, leer);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="artikelId" value={artikelId} />
      <select name="preisart" className={feld} defaultValue="kalkulation" aria-label="Preisart">
        <option value="kalkulation">Kalkulation</option>
        <option value="einstand">Einstand</option>
      </select>
      <input name="betrag" placeholder="CHF" required className={`${feld} w-24`} aria-label="Preis in CHF" />
      <input name="gueltigAb" type="date" defaultValue={heute} className={feld} aria-label="gültig ab" />
      <button type="submit" disabled={laeuft} className="rounded-md border px-2 py-1 text-sm">Preis setzen</button>
      <Status s={status} />
    </form>
  );
}
