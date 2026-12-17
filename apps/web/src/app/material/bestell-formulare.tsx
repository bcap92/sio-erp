"use client";

import { useActionState } from "react";
import { Status } from "@/components/status";
import {
  bestellKopfSichern,
  bestellStatusSichern,
  bestellungAusVorschlag,
  lagerwerteSichern,
  positionMengeSichern,
  wareneingangSichern,
  type BestellStatusMeldung,
} from "@/module/material/bestell-aktionen";

const leer: BestellStatusMeldung = {};
type Platz = { id: string; code: string; bezeichnung: string | null };

export function LagerwerteFormular({ artikelId, mindest, ziel, einheit }: { artikelId: string; mindest: number | null; ziel: number | null; einheit: string }) {
  const [status, aktion, laeuft] = useActionState(lagerwerteSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="artikelId" value={artikelId} />
      <label className="flex flex-col gap-1 text-sm">{`Mindestbestand (${einheit})`}<input name="mindestbestand" inputMode="numeric" defaultValue={w.mindestbestand ?? mindest ?? ""} className="w-28" /></label>
      <label className="flex flex-col gap-1 text-sm">{`Zielbestand (${einheit})`}<input name="zielbestand" inputMode="numeric" defaultValue={w.zielbestand ?? ziel ?? ""} className="w-28" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}

export interface VorschlagFormZeile {
  artikelId: string;
  nummer: string;
  bezeichnung: string;
  einheit: string;
  bestand: string;
  offen: string;
  mindest: number;
  ziel: number | null;
  menge: number | null;
  bestellnummer: string | null;
  regel: string;
}

/** Ein Lieferant: gewählte Zeilen werden zu einem Bestellentwurf. */
export function VorschlagFormular({ lieferantId, zeilen }: { lieferantId: string; zeilen: VorschlagFormZeile[] }) {
  const [status, aktion, laeuft] = useActionState(bestellungAusVorschlag, leer);
  const w = status.werte;
  return (
    <form key={status.versuch ?? 0} action={aktion}>
      <input type="hidden" name="lieferantId" value={lieferantId} />
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="w-12 py-3 pr-3 pl-5"></th>
            <th className="pr-3">Artikel</th>
            <th className="pr-3 text-right">Bestand</th>
            <th className="pr-3 text-right">Offen bestellt</th>
            <th className="pr-3 text-right">Mindest / Ziel</th>
            <th className="pr-3">Regel Lieferant</th>
            <th className="pr-5 text-right">Bestellmenge</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z) => (
            <tr key={z.artikelId}>
              <td className="py-3 pr-3 pl-5">
                <input type="checkbox" name="artikel" value={z.artikelId} defaultChecked={w ? (w.gewaehlt ?? "").split(",").includes(z.artikelId) : z.menge !== null} aria-label={`${z.nummer} bestellen`} />
              </td>
              <td className="pr-3">
                <a href={`/material/artikel/${z.artikelId}`} className="font-mono">{z.nummer}</a>
                <span className="ml-2 font-medium">{z.bezeichnung}</span>
                {z.bestellnummer && <span className="block text-xs text-neutral-500">{`Lieferanten-Nr. ${z.bestellnummer}`}</span>}
              </td>
              <td className="pr-3 text-right tabular-nums">{`${z.bestand} ${z.einheit}`}</td>
              <td className="pr-3 text-right tabular-nums text-neutral-500">{z.offen === "0" ? "–" : `${z.offen} ${z.einheit}`}</td>
              <td className="pr-3 text-right tabular-nums text-neutral-500">{`${z.mindest} / ${z.ziel ?? "–"}`}</td>
              <td className="pr-3 text-neutral-500">{z.regel}</td>
              <td className="pr-5 text-right">
                <input name={`menge_${z.artikelId}`} inputMode="decimal" defaultValue={w?.[`menge_${z.artikelId}`] ?? (z.menge === null ? "" : String(z.menge))} placeholder={z.ziel === null ? "Ziel fehlt" : ""} className="w-24 text-right" aria-label={`Menge ${z.nummer}`} />
                <span className="ml-1.5 text-neutral-500">{z.einheit}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-3 border-t border-linie px-5 py-3">
        <button type="submit" disabled={laeuft}>Bestellung anlegen</button>
        <Status s={status} />
      </div>
    </form>
  );
}

export function PositionMengeFormular({ bestellungId, positionId, menge, einheit }: { bestellungId: string; positionId: string; menge: string; einheit: string }) {
  const [status, aktion, laeuft] = useActionState(positionMengeSichern, leer);
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex items-center justify-end gap-2">
      <input type="hidden" name="bestellungId" value={bestellungId} />
      <input type="hidden" name="positionId" value={positionId} />
      <input name="menge" inputMode="decimal" defaultValue={status.werte?.menge ?? menge} className="w-20 text-right" aria-label="Menge" />
      <span className="text-neutral-500">{einheit}</span>
      <button type="submit" data-neutral disabled={laeuft} className="px-3">OK</button>
      <Status s={status} />
    </form>
  );
}

export function BestellKopfFormular({ bestellungId, liefertermin, bemerkung }: { bestellungId: string; liefertermin: string | null; bemerkung: string | null }) {
  const [status, aktion, laeuft] = useActionState(bestellKopfSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="bestellungId" value={bestellungId} />
      <label className="flex flex-col gap-1 text-sm">Gewünschter Liefertermin<input name="liefertermin" type="date" defaultValue={w.liefertermin ?? liefertermin ?? ""} /></label>
      <label className="flex flex-col gap-1 text-sm">Bemerkung an Lieferant<input name="bemerkung" defaultValue={w.bemerkung ?? bemerkung ?? ""} className="w-96" placeholder="z. B. Bitte Lieferung avisieren" /></label>
      <button type="submit" data-neutral disabled={laeuft}>Speichern</button>
      <Status s={status} />
    </form>
  );
}

export function BestellStatusKnopf({ bestellungId, ziel, text, primaer = false }: { bestellungId: string; ziel: "bestellt" | "storniert"; text: string; primaer?: boolean }) {
  const [status, aktion, laeuft] = useActionState(bestellStatusSichern, leer);
  return (
    <form action={aktion} className="flex items-center gap-2">
      <input type="hidden" name="bestellungId" value={bestellungId} />
      <input type="hidden" name="ziel" value={ziel} />
      <button type="submit" disabled={laeuft} {...(primaer ? {} : { "data-neutral": true })}>{text}</button>
      <Status s={status} />
    </form>
  );
}

export function WareneingangFormular({ bestellungId, positionId, rest, einheit, plaetze, standardPlatz }: { bestellungId: string; positionId: string; rest: string; einheit: string; plaetze: Platz[]; standardPlatz: string | null }) {
  const [status, aktion, laeuft] = useActionState(wareneingangSichern, leer);
  const w = status.werte ?? {};
  return (
    <form key={status.versuch ?? 0} action={aktion} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="bestellungId" value={bestellungId} />
      <input type="hidden" name="positionId" value={positionId} />
      <input name="menge" inputMode="decimal" defaultValue={w.menge ?? rest} className="w-20 text-right" aria-label="gelieferte Menge" />
      <span className="text-neutral-500">{einheit}</span>
      <select name="lagerplatzId" required defaultValue={w.lagerplatzId ?? standardPlatz ?? ""} aria-label="Lagerplatz">
        <option value="">Platz</option>
        {plaetze.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
      </select>
      <input name="bemerkung" defaultValue={w.bemerkung ?? ""} placeholder="Lieferschein" className="w-28" aria-label="Lieferschein" />
      <button type="submit" data-neutral disabled={laeuft} className="px-3">Eingang</button>
      <Status s={status} />
    </form>
  );
}
