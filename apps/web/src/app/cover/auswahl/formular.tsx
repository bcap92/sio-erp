"use client";

import { useActionState, useEffect, useState } from "react";
import { Status } from "@/components/status";
import { auswahlSichern, type CoverStatus } from "@/module/cover/aktionen";

const leer: CoverStatus = {};

/** Neuer Eintrag in einer Liste; nach dem Hinzufügen wird das Feld geleert. */
export function NeuerEintrag({ kategorie, mitArtikel }: { kategorie: string; mitArtikel: boolean }) {
  const mitSchlitzen = kategorie === "entwaesserung";
  const [status, aktion, laeuft] = useActionState(auswahlSichern, leer);
  const [bezeichnung, setBezeichnung] = useState("");
  const [reihenfolge, setReihenfolge] = useState("");
  const [nummer, setNummer] = useState("");
  useEffect(() => {
    if (status.meldung) {
      setBezeichnung("");
      setNummer("");
      setReihenfolge("");
    }
  }, [status]);
  return (
    <form action={aktion} className="flex flex-wrap items-end gap-2" data-neu={kategorie}>
      <input type="hidden" name="kategorie" value={kategorie} />
      <label className="flex flex-col gap-1 text-sm">
        Neuer Eintrag
        <input name="bezeichnung" required value={bezeichnung} onChange={(e) => setBezeichnung(e.target.value)} className="w-64" />
      </label>
      {mitArtikel ? (
        <label className="flex flex-col gap-1 text-sm">
          Artikelnummer
          <input name="artikelNummer" required value={nummer} onChange={(e) => setNummer(e.target.value)} className="w-36" />
        </label>
      ) : (
        <input type="hidden" name="artikelNummer" value="" />
      )}
      <label className="flex flex-col gap-1 text-sm" title="Kleinere Zahl steht weiter oben; leer = 0">
        Reihenfolge
        <input name="reihenfolge" inputMode="numeric" value={reihenfolge} onChange={(e) => setReihenfolge(e.target.value)} className="w-20" />
      </label>
      {mitSchlitzen && (
        <label className="flex items-center gap-1 text-sm" title="Laufprofil unten bekommt seitliche Wasserschlitze">
          <input type="checkbox" name="wasserschlitze" value="1" />
          Wasserschlitze
        </label>
      )}
      <button type="submit" disabled={laeuft}>Hinzufügen</button>
      <Status s={status} />
    </form>
  );
}

/** Bestehender Eintrag: Bezeichnung, Reihenfolge und aktiv ändern. */
export function Eintrag({
  e,
  mitArtikel,
}: {
  e: { id: string; kategorie: string; bezeichnung: string; artikel: { id: string; nummer: string; bezeichnung: string } | null; reihenfolge: number; aktiv: boolean; standard: boolean; wasserschlitze: boolean };
  mitArtikel: boolean;
}) {
  const [status, aktion, laeuft] = useActionState(auswahlSichern, leer);
  const [bezeichnung, setBezeichnung] = useState(e.bezeichnung);
  const [reihenfolge, setReihenfolge] = useState(String(e.reihenfolge));
  const [aktiv, setAktiv] = useState(e.aktiv);
  const [standard, setStandard] = useState(e.standard);
  // ein anderer Eintrag wurde Standard: Anzeige nachführen
  useEffect(() => setStandard(e.standard), [e.standard]);
  const [nummer, setNummer] = useState(e.artikel?.nummer ?? "");
  const [schlitze, setSchlitze] = useState(e.wasserschlitze);
  return (
    <form action={aktion} className="flex flex-wrap items-center gap-2 py-1">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="kategorie" value={e.kategorie} />
      <input name="bezeichnung" aria-label="Bezeichnung" required value={bezeichnung} onChange={(x) => setBezeichnung(x.target.value)} className={`w-64 ${aktiv ? "" : "text-neutral-400"}`} />
      {mitArtikel ? (
        <input name="artikelNummer" aria-label="Artikelnummer" required value={nummer} onChange={(x) => setNummer(x.target.value)} className="w-36" title={e.artikel?.bezeichnung ?? ""} />
      ) : (
        <input type="hidden" name="artikelNummer" value="" />
      )}
      <input name="reihenfolge" aria-label="Reihenfolge" inputMode="numeric" value={reihenfolge} onChange={(x) => setReihenfolge(x.target.value)} className="w-20" />
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="aktiv" value="1" checked={aktiv} onChange={(x) => setAktiv(x.target.checked)} />
        aktiv
      </label>
      <label className="flex items-center gap-1 text-sm" title="Neue Anlagen übernehmen diesen Eintrag">
        <input type="checkbox" name="standard" value="1" checked={standard} onChange={(x) => setStandard(x.target.checked)} />
        Standard
      </label>
      {e.kategorie === "entwaesserung" && (
        <label className="flex items-center gap-1 text-sm" title="Laufprofil unten bekommt seitliche Wasserschlitze">
          <input type="checkbox" name="wasserschlitze" value="1" checked={schlitze} onChange={(x) => setSchlitze(x.target.checked)} />
          Wasserschlitze
        </label>
      )}
      <button type="submit" data-neutral disabled={laeuft} className="text-sm">Speichern</button>
      <Status s={status} />
    </form>
  );
}

