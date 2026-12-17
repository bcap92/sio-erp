import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { arbeitsplaeneListe } from "@/module/planung/stammdaten";
import { NeuerPlanFormular } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Arbeitsplaene() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const pflegen = darf(sitzung.rollen, "werkauftrag_planung", "bearbeiten");
  const liste = await arbeitsplaeneListe(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Arbeitspläne" unter="Je Produkt die Arbeitsgänge mit Arbeitsplatz, Rüst- und Stückzeit. Daraus entstehen die Vorgabezeiten der Werkaufträge." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Arbeitsplan</th>
              <th className="pr-3">Produkt</th>
              <th className="pr-3 text-right">Arbeitsgänge</th>
              <th className="pr-5">Status</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5 font-medium"><Link href={`/planung/arbeitsplaene/${p.id}`}>{p.bezeichnung}</Link></td>
                <td className="pr-3">{p.artikel ? <><span className="font-mono">{p.artikel.nummer}</span> {p.artikel.bezeichnung}</> : <span className="text-neutral-400">–</span>}</td>
                <td className="pr-3 text-right tabular-nums">{p.arbeitsgaenge}</td>
                <td className="pr-5">{p.aktiv ? <Etikett ton="gruen">Aktiv</Etikett> : <Etikett ton="grau">Deaktiviert</Etikett>}</td>
              </tr>
            ))}
            {liste.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-neutral-500">Noch keine Arbeitspläne erfasst.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pflegen && (
        <Karte className="mt-6" titel="Neuer Arbeitsplan">
          <NeuerPlanFormular />
        </Karte>
      )}
    </Rahmen>
  );
}
