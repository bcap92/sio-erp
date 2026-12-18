"use client";

import { VERSCHLUSS_X_TEXT, VERSCHLUSS_Z_TEXT, type VerschlussBearbeitung, type VerschlussX, type VerschlussZ } from "@sio/cover";
import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { verschlussBearbeitungenSichern, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};
const neueZeile = (nummer: string): VerschlussBearbeitung => ({ nummer, x: "griff", xMass: null, z: "griff", zweiterFluegel: false });

/** Liste der Bearbeitungen eines Verschlusses bearbeiten (wird als Ganzes gespeichert). */
export function VerschlussBearbeitungen({
  id,
  liste,
  arten,
  vorlagen,
  bearbeiten,
}: {
  id: string;
  liste: VerschlussBearbeitung[];
  arten: { nummer: string; name: string; aktiv: boolean }[];
  vorlagen: { id: number; name: string; bearbeitungen: VerschlussBearbeitung[] }[];
  bearbeiten: boolean;
}) {
  const [status, aktion, laeuft] = useActionState(verschlussBearbeitungenSichern, leer);
  const [zeilen, setZeilen] = useState(liste);
  const [vorlage, setVorlage] = useState("");
  // neue Schlüssel nach Übernehmen/Entfernen, damit das Massfeld den neuen Wert zeigt
  const [stand, setStand] = useState(0);
  const name = new Map(arten.map((a) => [a.nummer, a.name]));
  const setze = (i: number, t: Partial<VerschlussBearbeitung>) => setZeilen(zeilen.map((z, k) => (k === i ? { ...z, ...t } : z)));
  if (!bearbeiten)
    return (
      <ul className="text-sm" data-verschluss-liste>
        {zeilen.length === 0 && <li className="text-neutral-500">Keine Bearbeitungen.</li>}
        {zeilen.map((z, i) => (
          <li key={i}>{`${z.nummer} ${name.get(z.nummer) ?? "?"} · X ${z.x === "fest" ? `${(z.xMass ?? 0) / 10} mm` : VERSCHLUSS_X_TEXT[z.x]} · Z ${VERSCHLUSS_Z_TEXT[z.z]}${z.zweiterFluegel ? " · 2. Flügel" : ""}`}</li>
        ))}
      </ul>
    );
  return (
    // Tabelle ausserhalb des <form>: React setzt Formularfelder nach einer Aktion zurück
    <div className="flex flex-col gap-3" data-verschluss-formular>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Vorlage aus Ci40
          <select value={vorlage} onChange={(e) => setVorlage(e.target.value)} className="w-96" data-vorlage>
            <option value="">– wählen –</option>
            {vorlagen.map((v) => (
              <option key={v.id} value={v.id}>{`${v.name} (Ci40 ${v.id}, ${v.bearbeitungen.length} Zeilen)`}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          data-neutral
          disabled={!vorlage}
          onClick={() => {
            setZeilen(vorlagen.find((v) => String(v.id) === vorlage)?.bearbeitungen.map((b) => ({ ...b })) ?? zeilen);
            setStand(stand + 1);
          }}
        >
          Übernehmen (ersetzt die Liste)
        </button>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <th>Bohrbild</th>
            <th>Lage X</th>
            <th>Mass (mm)</th>
            <th>Lage Z</th>
            <th>2. Flügel</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z, i) => (
            <tr key={`${stand}-${i}`} data-zeile={i}>
              <td>
                <select aria-label="Bohrbild" value={z.nummer} onChange={(e) => setze(i, { nummer: e.target.value })} className="w-64">
                  {!name.has(z.nummer) && <option value={z.nummer}>{`${z.nummer} (fehlt im Stamm)`}</option>}
                  {arten.map((a) => (
                    <option key={a.nummer} value={a.nummer}>{`${a.nummer} ${a.name}${a.aktiv ? "" : " (inaktiv)"}`}</option>
                  ))}
                </select>
              </td>
              <td>
                <select aria-label="Lage X" value={z.x} onChange={(e) => setze(i, { x: e.target.value as VerschlussX, xMass: e.target.value === "fest" ? (z.xMass ?? 0) : null })}>
                  {(Object.keys(VERSCHLUSS_X_TEXT) as VerschlussX[]).map((k) => (
                    <option key={k} value={k}>{VERSCHLUSS_X_TEXT[k]}</option>
                  ))}
                </select>
              </td>
              <td>
                {z.x === "fest" && (
                  <input
                    aria-label="Mass"
                    inputMode="decimal"
                    defaultValue={String((z.xMass ?? 0) / 10)}
                    onChange={(e) => {
                      const m = Math.round(Number(e.target.value.replace(",", ".")) * 10);
                      setze(i, { xMass: Number.isFinite(m) ? m : -1 });
                    }}
                    className="w-20"
                  />
                )}
              </td>
              <td>
                <select aria-label="Lage Z" value={z.z} onChange={(e) => setze(i, { z: e.target.value as VerschlussZ })}>
                  {(Object.keys(VERSCHLUSS_Z_TEXT) as VerschlussZ[]).map((k) => (
                    <option key={k} value={k}>{VERSCHLUSS_Z_TEXT[k]}</option>
                  ))}
                </select>
              </td>
              <td>
                <input type="checkbox" aria-label="2. Flügel" checked={z.zweiterFluegel} onChange={(e) => setze(i, { zweiterFluegel: e.target.checked })} />
              </td>
              <td>
                <button type="button" data-neutral className="text-sm" onClick={() => {
                    setZeilen(zeilen.filter((_, k) => k !== i));
                    setStand(stand + 1);
                  }}>
                  Entfernen
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={aktion} className="flex items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="liste" value={JSON.stringify(zeilen)} />
        <button type="button" data-neutral onClick={() => setZeilen([...zeilen, neueZeile(arten[0]!.nummer)])}>
          Zeile hinzufügen
        </button>
        <button type="submit" disabled={laeuft}>Speichern</button>
        <Status s={status} />
      </form>
    </div>
  );
}
