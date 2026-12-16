import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { EINHEIT_NAMEN, artikelListe, heute } from "@/module/material/artikel";
import { ArtikelFormular, PreisFormular } from "./formulare";

export const dynamic = "force-dynamic";

function chf(betrag: number | null, einheit: string) {
  return betrag === null ? <span className="text-neutral-400">–</span> : `${formatChf(rappen(betrag))} / ${einheit}`;
}

export default async function Artikelstamm({ searchParams }: { searchParams: Promise<{ suche?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const bearbeiten = darf(sitzung.rollen, "material", "bearbeiten");
  const { suche = "" } = await searchParams;
  const stichtag = heute();
  const liste = await artikelListe(db as unknown as Db, suche, stichtag);

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Artikelstamm</h1>
      <p className="mt-2 text-neutral-600">
        Jeder Artikel gibt es nur einmal. Preise gelten ab einem Datum; die Kalkulation nimmt immer den am Stichtag gültigen Preis.
      </p>
      <form className="mt-6 flex gap-2" role="search">
        <input name="suche" defaultValue={suche} placeholder="Nummer oder Bezeichnung" className="w-72 rounded-md border px-3 py-1.5" aria-label="Artikel suchen" />
        <button className="rounded-md border px-3 py-1.5 text-sm">Suchen</button>
      </form>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-neutral-500">
            <th className="py-2 pr-3">Nummer</th>
            <th className="pr-3">Bezeichnung</th>
            <th className="pr-3">Einheit</th>
            <th className="pr-3">Stange</th>
            <th className="pr-3">Kalkulation</th>
            <th className="pr-3">Einstand</th>
            {bearbeiten && <th>Preis ändern</th>}
          </tr>
        </thead>
        <tbody>
          {liste.map((a) => (
            <tr key={a.id} className="border-b align-top">
              <td className="py-2 pr-3 font-mono">{a.nummer}</td>
              <td className="pr-3">
                {a.bezeichnung}
                {a.beschaffung === "auftragsbezogen" && <span className="ml-2 rounded bg-neutral-100 px-1 text-xs">auftragsbezogen</span>}
              </td>
              <td className="pr-3">{EINHEIT_NAMEN[a.einheit]}</td>
              <td className="pr-3">{a.lagerlaengeMm ? `${a.lagerlaengeMm} mm` : ""}</td>
              <td className="pr-3 whitespace-nowrap">{chf(a.preise.kalkulation, EINHEIT_NAMEN[a.einheit])}</td>
              <td className="pr-3 whitespace-nowrap">{chf(a.preise.einstand, EINHEIT_NAMEN[a.einheit])}</td>
              {bearbeiten && (
                <td className="py-1">
                  <PreisFormular artikelId={a.id} heute={stichtag} />
                </td>
              )}
            </tr>
          ))}
          {liste.length === 0 && (
            <tr>
              <td colSpan={7} className="py-6 text-neutral-500">{suche ? "Keine Treffer." : "Noch keine Artikel erfasst."}</td>
            </tr>
          )}
        </tbody>
      </table>
      {bearbeiten && (
        <>
          <h2 className="mt-10 mb-3 text-lg font-semibold">Neuer Artikel</h2>
          <ArtikelFormular />
        </>
      )}
    </Rahmen>
  );
}
