import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, PROJEKT_STATUS_TON, Seitenkopf } from "@/components/ui";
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
      <Seitenkopf
        titel="Projekte"
        unter={`${liste.length} ${liste.length === 1 ? "Projekt" : "Projekte"}`}
        aktionen={bearbeiten && <Link href="/projekte/neu" className="rounded-full bg-sio-dunkel px-4 py-1.5 text-sm font-medium text-white no-underline shadow-sm hover:bg-sio-dunkel-hover hover:text-white">Neues Projekt</Link>}
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        <input name="suche" defaultValue={suche} placeholder="Bezeichnung, Ort oder Laufnummer" className="w-80" aria-label="Projekte suchen" />
        <select name="status" defaultValue={status} aria-label="Status">
          <option value="">alle Status</option>
          {PROJEKT_STATUS.map((s) => (
            <option key={s} value={s}>{PROJEKT_STATUS_NAMEN[s]}</option>
          ))}
        </select>
        <button data-neutral>Suchen</button>
      </form>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Projekt</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Endkunde</th>
              <th className="pr-3">Besteller</th>
              <th className="pr-3">Ort</th>
              <th className="pr-3">Status</th>
              <th className="pr-5">Zuständig</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5 font-mono whitespace-nowrap">
                  <Link href={`/projekte/${p.id}`}>{p.nummer}</Link>
                </td>
                <td className="pr-3 font-medium">{p.bezeichnung}</td>
                <td className="pr-3">{p.endkunde ?? ""}</td>
                <td className="pr-3">{p.besteller ?? ""}</td>
                <td className="pr-3">{p.ort ?? ""}</td>
                <td className="pr-3"><Etikett ton={PROJEKT_STATUS_TON[p.status] ?? "grau"}>{PROJEKT_STATUS_NAMEN[p.status]}</Etikett></td>
                <td className="pr-5">{p.verantwortlich ?? ""}</td>
              </tr>
            ))}
            {liste.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-neutral-500">{suche || status ? "Keine Treffer." : "Noch keine Projekte."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
