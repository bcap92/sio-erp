import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { lagerplaetzeListe } from "@/module/material/lagerplaetze";
import { LagerplatzFormular, LagerplatzUmschalten } from "../lager-formulare";

export const dynamic = "force-dynamic";

export default async function Lagerplaetze() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const pflegen = darf(sitzung.rollen, "material", "bearbeiten");
  const liste = await lagerplaetzeListe(db as unknown as Db);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Lagerplätze" unter="Lagerplätze im Hauptlager. Nicht mehr gebrauchte Plätze deaktivieren; Buchungen behalten ihren Platz." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Code</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Status</th>
              {pflegen && <th className="pr-5"></th>}
            </tr>
          </thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5 font-mono font-medium">{p.code}</td>
                <td className="pr-3">{p.bezeichnung ?? ""}</td>
                <td className="pr-3">{p.aktiv ? <Etikett ton="gruen">Aktiv</Etikett> : <Etikett ton="grau">Deaktiviert</Etikett>}</td>
                {pflegen && <td className="py-1 pr-5"><LagerplatzUmschalten id={p.id} aktiv={p.aktiv} /></td>}
              </tr>
            ))}
            {liste.length === 0 && (
              <tr><td colSpan={4} className="px-5 py-8 text-center text-neutral-500">Noch keine Lagerplätze erfasst.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {pflegen && <Karte className="mt-6" titel="Neuer Lagerplatz"><LagerplatzFormular /></Karte>}
    </Rahmen>
  );
}
