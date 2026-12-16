import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { PROJEKT_STATUS, PROJEKT_STATUS_NAMEN, projektListe } from "@/module/projekte/projekte";

export const dynamic = "force-dynamic";

export default async function Projekte({ searchParams }: { searchParams: Promise<{ suche?: string; status?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "lesen")) redirect("/");
  const bearbeiten = darf(sitzung.rollen, "kontakte_projekte", "bearbeiten");
  const { suche = "", status = "" } = await searchParams;
  const liste = await projektListe(db as unknown as Db, { suche, status });

  return (
    <Rahmen sitzung={sitzung}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projekte</h1>
        {bearbeiten && <Link href="/projekte/neu" className="rounded-md border px-3 py-1.5 text-sm">Neues Projekt</Link>}
      </div>
      <form className="mt-6 flex flex-wrap items-center gap-2" role="search">
        <input name="suche" defaultValue={suche} placeholder="Bezeichnung, Ort oder Laufnummer" className="w-80 rounded-md border px-3 py-1.5" aria-label="Projekte suchen" />
        <select name="status" defaultValue={status} className="rounded-md border px-2 py-1.5 text-sm" aria-label="Status">
          <option value="">alle Status</option>
          {PROJEKT_STATUS.map((s) => (
            <option key={s} value={s}>{PROJEKT_STATUS_NAMEN[s]}</option>
          ))}
        </select>
        <button className="rounded-md border px-3 py-1.5 text-sm">Suchen</button>
      </form>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-neutral-500">
            <th className="py-2 pr-3">Projekt</th>
            <th className="pr-3">Bezeichnung</th>
            <th className="pr-3">Endkunde</th>
            <th className="pr-3">Besteller</th>
            <th className="pr-3">Ort</th>
            <th className="pr-3">Status</th>
            <th>Zuständig</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((p) => (
            <tr key={p.id} className="border-b">
              <td className="py-2 pr-3 font-mono whitespace-nowrap">
                <Link href={`/projekte/${p.id}`} className="underline">{p.nummer}</Link>
              </td>
              <td className="pr-3">{p.bezeichnung}</td>
              <td className="pr-3">{p.endkunde ?? ""}</td>
              <td className="pr-3">{p.besteller ?? ""}</td>
              <td className="pr-3">{p.ort ?? ""}</td>
              <td className="pr-3">{PROJEKT_STATUS_NAMEN[p.status]}</td>
              <td>{p.verantwortlich ?? ""}</td>
            </tr>
          ))}
          {liste.length === 0 && (
            <tr>
              <td colSpan={7} className="py-6 text-neutral-500">{suche || status ? "Keine Treffer." : "Noch keine Projekte."}</td>
            </tr>
          )}
        </tbody>
      </table>
    </Rahmen>
  );
}
