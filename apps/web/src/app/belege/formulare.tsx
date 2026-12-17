"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import { abschliessen, folgebelegNeu, kopfSpeichern, offerteNeu, positionNeu, positionWeg, type BelegStatusMeldung } from "@/module/belege/aktionen";

const leer: BelegStatusMeldung = {};
const feld = "";

export function OfferteNeuFormular({ projektId }: { projektId: string }) {
  const [status, aktion, laeuft] = useActionState(offerteNeu, leer);
  return (
    <form action={aktion} className="flex items-center gap-3">
      <input type="hidden" name="projektId" value={projektId} />
      <button type="submit" disabled={laeuft}>Neue Offerte</button>
      <Status s={status} />
    </form>
  );
}

export function KopfFormular({ belegId, titel, einleitung, schluss, rabatt, liefertermin }: { belegId: string; titel: string; einleitung: string; schluss: string; rabatt: string; liefertermin?: string | null }) {
  const [status, aktion, laeuft] = useActionState(kopfSpeichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-3xl grid-cols-4 gap-3">
      <input type="hidden" name="belegId" value={belegId} />
      <label className="col-span-3 flex flex-col text-sm">Titel<input name="titel" defaultValue={titel} required  /></label>
      <label className="flex flex-col text-sm">Rabatt (%)<input name="rabatt" defaultValue={rabatt} inputMode="decimal"  /></label>
      {liefertermin !== undefined && (
        <label className="flex flex-col text-sm">Liefertermin<input type="date" name="liefertermin" defaultValue={liefertermin ?? ""} /></label>
      )}
      <label className="col-span-4 flex flex-col text-sm">Einleitung<textarea name="einleitung" defaultValue={einleitung} rows={2}  /></label>
      <label className="col-span-4 flex flex-col text-sm">Schlusstext<textarea name="schluss" defaultValue={schluss} rows={2}  /></label>
      <div className="col-span-4 flex items-center gap-4">
        <button data-neutral type="submit" disabled={laeuft}>Kopf speichern</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function PositionFormular({ belegId, artikel }: { belegId: string; artikel: { id: string; nummer: string; bezeichnung: string; einheit: string }[] }) {
  const [status, aktion, laeuft] = useActionState(positionNeu, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="grid max-w-4xl grid-cols-6 gap-3">
      <input type="hidden" name="belegId" value={belegId} />
      <label className="col-span-3 flex flex-col text-sm">
        Artikel (Text, Einheit und Kalkulationspreis werden übernommen)
        <select name="artikelId" defaultValue="" >
          <option value="">– freie Position –</option>
          {artikel.map((a) => (
            <option key={a.id} value={a.id}>{`${a.nummer} ${a.bezeichnung} (${a.einheit})`}</option>
          ))}
        </select>
      </label>
      <label className="col-span-3 flex flex-col text-sm">Text<input name="text" placeholder="leer = Artikelbezeichnung"  /></label>
      <label className="flex flex-col text-sm">Menge<input name="menge" required inputMode="decimal"  /></label>
      <label className="flex flex-col text-sm">Einheit<input name="einheit" placeholder="vom Artikel"  /></label>
      <label className="flex flex-col text-sm">Preis CHF<input name="preis" inputMode="decimal" placeholder="vom Artikel"  /></label>
      <label className="flex flex-col text-sm">Rabatt %<input name="rabatt" inputMode="decimal"  /></label>
      <div className="col-span-2 flex items-end gap-3">
        <button type="submit" disabled={laeuft}>Position hinzufügen</button>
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
      <button data-neutral type="submit" disabled={laeuft} className="px-2.5 py-0.5 text-xs" aria-label="Position entfernen">Entfernen</button>
      <Status s={status} />
    </form>
  );
}

export function AbschliessenFormular({ belegId }: { belegId: string }) {
  const [status, aktion, laeuft] = useActionState(abschliessen, leer);
  return (
    <form action={aktion} className="flex items-center gap-3">
      <input type="hidden" name="belegId" value={belegId} />
      <button type="submit" disabled={laeuft}>Abschliessen (danach nicht mehr änderbar)</button>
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
          <input name="anzahlung" required inputMode="decimal" placeholder="z. B. 30" className={`w-20`} aria-label="Anzahlung in %" />%
        </label>
      )}
      <button type="submit" disabled={laeuft}>{titel}</button>
      <Status s={status} />
    </form>
  );
}
