import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { einheitenListe } from "@/module/material/einheiten";
import { EinheitFormular, UmschaltenFormular } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Einheiten() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "einstellungen", "bearbeiten")) redirect("/");
  const liste = await einheitenListe(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Einheiten</h1>
      <p className="mt-2 text-neutral-600">
        Einheiten für den Artikelstamm. Nicht mehr gebrauchte Einheiten deaktivieren: bestehende Artikel behalten sie, neue können sie nicht mehr wählen.
      </p>
      <table className="mt-6 w-full max-w-2xl border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-neutral-500">
            <th className="py-2 pr-3">Kürzel</th>
            <th className="pr-3">Bezeichnung</th>
            <th className="pr-3">Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {liste.map((e) => (
            <tr key={e.kuerzel} className="border-b">
              <td className="py-2 pr-3 font-mono">{e.kuerzel}</td>
              <td className="pr-3">{e.bezeichnung}</td>
              <td className="pr-3">{e.aktiv ? "aktiv" : <span className="text-neutral-400">deaktiviert</span>}</td>
              <td className="py-1"><UmschaltenFormular kuerzel={e.kuerzel} aktiv={e.aktiv} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-10 text-lg font-semibold">Neue Einheit</h2>
      <EinheitFormular />
    </Rahmen>
  );
}
