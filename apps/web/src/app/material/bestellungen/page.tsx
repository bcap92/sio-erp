import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BESTELL_STATUS_NAMEN, bestellungenListe, type BestellStatus } from "@/module/material/bestellung";
import { BESTELL_STATUS_TON, datumKurz } from "./anzeige";

export const dynamic = "force-dynamic";

export default async function Bestellungen({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "bearbeiten")) redirect("/");
  const { status = "" } = await searchParams;
  const filter = status in BESTELL_STATUS_NAMEN ? (status as BestellStatus) : undefined;
  const liste = await bestellungenListe(db as unknown as Db, filter);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Bestellungen"
        unter="Bestellungen an Lieferanten. Entwürfe zählen im Bestellvorschlag schon als offen."
        aktionen={<Link href="/material/bestellvorschlag" className="rounded-full bg-sio-dunkel px-4 py-1.5 text-sm font-medium text-white no-underline shadow-sm hover:bg-sio-dunkel-hover hover:text-white">Bestellvorschlag</Link>}
      />
      <form className="mb-4 flex items-center gap-2">
        <select name="status" defaultValue={status} aria-label="Status">
          <option value="">alle</option>
          {Object.entries(BESTELL_STATUS_NAMEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button data-neutral>Filtern</button>
      </form>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Nummer</th>
              <th className="pr-3">Lieferant</th>
              <th className="pr-3">Datum</th>
              <th className="pr-3">Liefertermin</th>
              <th className="pr-3 text-right">Positionen</th>
              <th className="pr-5">Status</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((b) => (
              <tr key={b.id}>
                <td className="py-3 pr-3 pl-5 font-mono"><Link href={`/material/bestellungen/${b.id}`}>{b.nummer}</Link></td>
                <td className="pr-3 font-medium">{b.lieferant}</td>
                <td className="pr-3">{datumKurz(b.datum)}</td>
                <td className="pr-3">{b.liefertermin ? datumKurz(b.liefertermin) : <span className="text-neutral-400">–</span>}</td>
                <td className="pr-3 text-right tabular-nums">{b.positionen}</td>
                <td className="pr-5"><Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></td>
              </tr>
            ))}
            {liste.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Noch keine Bestellungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
