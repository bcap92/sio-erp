"use client";

import { EINKAUF_GRUPPE_TEXT, KEIN_EINKAUF, type EinkaufGruppe, type VerschlussEinkauf } from "@sio/cover";
import { useActionState, useState } from "react";
import { Status } from "@/components/status";
import { verschlussEinkaufSichern, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};
const mm = (z: number) => (z % 10 === 0 ? String(z / 10) : (z / 10).toFixed(1));

/** Einkaufsangaben eines Verschlusses (Ci40 PurchaseGroup und Seilkorrekturen), mit Ci40-Vorlage. */
export function VerschlussEinkaufFormular({
  id,
  wert,
  vorlagen,
  bearbeiten,
}: {
  id: string;
  wert: VerschlussEinkauf | null;
  vorlagen: { id: number; name: string; einkauf: VerschlussEinkauf }[];
  bearbeiten: boolean;
}) {
  const [status, aktion, laeuft] = useActionState(verschlussEinkaufSichern, leer);
  const start = wert ?? KEIN_EINKAUF;
  const [w, setW] = useState({
    gruppe: start.gruppe as EinkaufGruppe,
    seil: String(start.seil),
    korrektur: mm(start.korrektur),
    korrekturOben: mm(start.korrekturOben),
    korrekturUnten: mm(start.korrekturUnten),
    korrekturKnopf: mm(start.korrekturKnopf),
  });
  const [vorlage, setVorlage] = useState("");
  const setze = (k: keyof typeof w, v: string) => setW((x) => ({ ...x, [k]: v }));
  const uebernehmen = () => {
    const v = vorlagen.find((x) => String(x.id) === vorlage)?.einkauf;
    if (v) setW({ gruppe: v.gruppe, seil: String(v.seil), korrektur: mm(v.korrektur), korrekturOben: mm(v.korrekturOben), korrekturUnten: mm(v.korrekturUnten), korrekturKnopf: mm(v.korrekturKnopf) });
  };
  const feld = (k: "korrektur" | "korrekturOben" | "korrekturUnten" | "korrekturKnopf", t: string) => (
    <label className="flex flex-col text-sm">
      {t} (mm)
      <input name={k} inputMode="decimal" className="w-28" value={w[k]} onChange={(e) => setze(k, e.target.value)} disabled={!bearbeiten} />
    </label>
  );
  return (
    <div className="space-y-3" data-einkauf-formular>
      {!wert && <p className="text-sm text-amber-700">Noch nicht erfasst: Flügel mit diesem Verschluss lassen sich nicht bestellen.</p>}
      {bearbeiten && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Ci40-Vorlage Einkauf" value={vorlage} onChange={(e) => setVorlage(e.target.value)}>
            <option value="">Ci40-Vorlage wählen …</option>
            {vorlagen.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button type="button" data-neutral onClick={uebernehmen} disabled={!vorlage}>Vorlage übernehmen</button>
        </div>
      )}
      <form action={aktion} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <label className="flex flex-col text-sm">
          Einkauf
          <select name="gruppe" value={w.gruppe} onChange={(e) => setze("gruppe", e.target.value)} disabled={!bearbeiten}>
            {Object.entries(EINKAUF_GRUPPE_TEXT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-sm">
          Seil
          <select name="seil" value={w.seil} onChange={(e) => setze("seil", e.target.value)} disabled={!bearbeiten}>
            <option value="0">kein Seil</option>
            <option value="1">einteilig</option>
            <option value="2">zweiteilig (oben und unten)</option>
          </select>
        </label>
        {w.seil === "1" && feld("korrektur", "Seil-Korrekturwert")}
        {w.seil === "2" && (
          <>
            {feld("korrekturOben", "Korrektur oben")}
            {feld("korrekturUnten", "Korrektur unten")}
            {feld("korrekturKnopf", "Korrektur Drehknopf")}
          </>
        )}
        {bearbeiten && <button type="submit" disabled={laeuft}>Speichern</button>}
        <Status s={status} />
      </form>
      <p className="text-xs text-neutral-500">
        Seillänge einteilig = Glashöhe − Korrekturwert. Zweiteilig: oben = Glashöhe − Griffhöhe − Korrektur Drehknopf − Korrektur oben + Balustrade, unten = Griffhöhe − Korrektur Drehknopf − Korrektur unten − Balustrade (wie Ci40).
      </p>
    </div>
  );
}
