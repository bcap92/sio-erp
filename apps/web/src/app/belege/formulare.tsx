"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { abschliessen, folgebelegNeu, kopfSpeichern, offerteNeu, positionNeu, positionWeg, type BelegStatusMeldung } from "@/module/belege/aktionen";

const leer: BelegStatusMeldung = {};
const feld = "rounded-md border px-2 py-1 text-sm";

export function OfferteNeuFormular({ projektId }: { projektId: string }) {
  const [status, aktion, laeuft] = useActionState(offerteNeu, leer);
  return (
    <form action={aktion} className="flex items-center gap-3">
      <input type="hidden" name="projektId" value={projektId} />
      <button type="submit" disabled={laeuft} className="rounded-md border px-3 py-1 text-sm">Neue Offerte</button>
      <Status s={status} />
    </form>
  );
}

export function KopfFormular({ belegId, titel, einleitung, schluss, rabatt }: { belegId: string; titel: string; einleitung: string; schluss: string; rabatt: string }) {
  const [status, aktion, laeuft] = useActionState(kopfSpeichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-3xl grid-cols-4 gap-3 rounded-lg border border-neutral-200 p-4">
      <input type="hidden" name="belegId" value={belegId} />
      <label className="col-span-3 flex flex-col text-sm">Titel<input name="titel" defaultValue={titel} required className={feld} /></label>
      <label className="flex flex-col text-sm">Rabatt (%)<input name="rabatt" defaultValue={rabatt} inputMode="decimal" className={feld} /></label>
      <label className="col-span-4 flex flex-col text-sm">Einleitung<textarea name="einleitung" defaultValue={einleitung} rows={2} className={feld} /></label>
      <label className="col-span-4 flex flex-col text-sm">Schlusstext<textarea name="schluss" defaultValue={schluss} rows={2} className={feld} /></label>
      <div className="col-span-4 flex items-center gap-4">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Kopf speichern</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function PositionFormular({ belegId, artikel }: { belegId: string; artikel: { id: string; nummer: string; bezeichnung: string; einheit: string }[] }) {
  const [status, aktion, laeuft] = useActionState(positionNeu, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-4xl grid-cols-6 gap-3 rounded-lg border border-neutral-200 p-4">
      <input type="hidden" name="belegId" value={belegId} />
      <label className="col-span-3 flex flex-col text-sm">
        Artikel (Text, Einheit und Kalkulationspreis werden übernommen)
        <select name="artikelId" defaultValue="" className={feld}>
          <option value="">– freie Position –</option>
          {artikel.map((a) => (
            <option key={a.id} value={a.id}>{`${a.nummer} ${a.bezeichnung} (${a.einheit})`}</option>
          ))}
        </select>
      </label>
      <label className="col-span-3 flex flex-col text-sm">Text<input name="text" placeholder="leer = Artikelbezeichnung" className={feld} /></label>
      <label className="flex flex-col text-sm">Menge<input name="menge" required inputMode="decimal" className={feld} /></label>
      <label className="flex flex-col text-sm">Einheit<input name="einheit" placeholder="vom Artikel" className={feld} /></label>
      <label className="flex flex-col text-sm">Preis CHF<input name="preis" inputMode="decimal" placeholder="vom Artikel" className={feld} /></label>
      <label className="flex flex-col text-sm">Rabatt %<input name="rabatt" inputMode="decimal" className={feld} /></label>
      <div className="col-span-2 flex items-end gap-3">
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-1.5 text-sm">Position hinzufügen</button>
      </div>
      <div className="col-span-6"><Status s={status} /></div>
    </form>
  );
}

export function PositionWegFormular({ belegId, positionId }: { belegId: string; positionId: string }) {
  const [status, aktion, laeuft] = useActionState(positionWeg, leer);
  return (
    <form action={aktion} className="inline-flex items-center gap-2">
      <input type="hidden" name="belegId" value={belegId} />
      <input type="hidden" name="positionId" value={positionId} />
      <button type="submit" disabled={laeuft} className="rounded-md border px-2 py-0.5 text-xs" aria-label="Position entfernen">Entfernen</button>
      <Status s={status} />
    </form>
  );
}

export function AbschliessenFormular({ belegId }: { belegId: string }) {
  const [status, aktion, laeuft] = useActionState(abschliessen, leer);
  return (
    <form action={aktion} className="flex items-center gap-3">
      <input type="hidden" name="belegId" value={belegId} />
      <button type="submit" disabled={laeuft} className="rounded-md border border-neutral-800 px-4 py-1.5 text-sm">Abschliessen (danach nicht mehr änderbar)</button>
      <Status s={status} />
    </form>
  );
}

/** Folgebeleg aus einem abgeschlossenen Beleg, z. B. «AB erstellen» oder «Neue Variante». */
export function FolgebelegFormular({ quelleId, art, titel }: { quelleId: string; art: string; titel: string }) {
  const [status, aktion, laeuft] = useActionState(folgebelegNeu, leer);
  return (
    <form action={aktion} className="flex items-center gap-3">
      <input type="hidden" name="quelleId" value={quelleId} />
      <input type="hidden" name="art" value={art} />
      {art === "vorauszahlung" && (
        <label className="flex items-center gap-1 text-sm">
          <input name="anzahlung" required inputMode="decimal" placeholder="z. B. 30" className={`${feld} w-20`} aria-label="Anzahlung in %" />%
        </label>
      )}
      <button type="submit" disabled={laeuft} className="rounded-md border px-3 py-1 text-sm">{titel}</button>
      <Status s={status} />
    </form>
  );
}
