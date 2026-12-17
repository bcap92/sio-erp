import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeText } from "@/module/belege/berechnung";
import { bestandsliste } from "@/module/material/lager";

export const dynamic = "force-dynamic";

export default async function Lager({ searchParams }: { searchParams: Promise<{ suche?: string; filter?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const { suche = "", filter = "" } = await searchParams;
  const alle = await bestandsliste(db as unknown as Db, suche);
  const liste = filter === "mindest" ? alle.filter((z) => z.unterMindest) : alle;
  const unter = alle.filter((z) => z.unterMindest).length;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Lagerbestand"
        unter="Bestand aller lagergeführten Artikel im Hauptlager. Profile in ganzen Stangen."
        aktionen={<Link href="/material/lagerplaetze" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">Lagerplätze</Link>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kennzahl titel="Lagerartikel" wert={alle.length} unter={suche ? `Suche «${suche}»` : "aktiv und lagergeführt"} />
        <Kennzahl titel="Unter Mindestbestand" wert={unter} unter={unter ? <Link href="/material/bestellvorschlag">Bestellvorschlag öffnen</Link> : "alles im grünen Bereich"} />
      </div>
      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        <input name="suche" defaultValue={suche} placeholder="Artikelnummer oder Bezeichnung" className="w-80" aria-label="Artikel suchen" />
        <select name="filter" defaultValue={filter} aria-label="Filter">
          <option value="">alle Artikel</option>
          <option value="mindest">nur unter Mindestbestand</option>
        </select>
        <button data-neutral>Suchen</button>
      </form>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Artikel</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Lagerplatz</th>
              <th className="pr-3 text-right">Bestand</th>
              <th className="pr-3 text-right">Mindestbestand</th>
              <th className="pr-5"></th>
            </tr>
          </thead>
          <tbody>
            {liste.map((z) => (
              <tr key={z.id}>
                <td className="py-3 pr-3 pl-5 font-mono"><Link href={`/material/artikel/${z.id}`}>{z.nummer}</Link></td>
                <td className="pr-3 font-medium">{z.bezeichnung}</td>
                <td className="pr-3 font-mono">{z.lagerplatz ?? <span className="text-neutral-400">–</span>}</td>
                <td className="pr-3 text-right tabular-nums">{`${mengeText(z.bestandTausendstel)} ${z.einheit.text}`}</td>
                <td className="pr-3 text-right tabular-nums text-neutral-500">{z.mindestTausendstel === null ? "–" : `${mengeText(z.mindestTausendstel)} ${z.einheit.text}`}</td>
                <td className="pr-5">{z.unterMindest && <Etikett ton="orange">unter Mindestbestand</Etikett>}</td>
              </tr>
            ))}
            {liste.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">{suche || filter ? "Keine Treffer." : "Noch keine lagergeführten Artikel."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
