import type { Db } from "@sio/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { stundenMinuten } from "@/module/zeit/berechnung";
import { darfZeitAndereSehen, zeitUebersicht } from "@/module/zeit/zeit";

export const dynamic = "force-dynamic";

const ZUSTAND = { aus: ["grau", "nicht da"], anwesend: ["gruen", "anwesend"], pause: ["orange", "Pause"] } as const;

export default async function Mitarbeitende() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfZeitAndereSehen(sitzung.rollen)) redirect("/");
  const liste = await zeitUebersicht(db as unknown as Db);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Zeiten Mitarbeitende" unter="Anwesenheit heute und Gleitzeitsaldo bis heute." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Name</th>
              <th className="pr-3">Heute</th>
              <th className="pr-3 text-right">Pensum</th>
              <th className="pr-5 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5 font-medium"><Link href={`/zeit/mitarbeitende/${p.id}`}>{p.name}</Link></td>
                <td className="pr-3"><Etikett ton={ZUSTAND[p.zustand][0]}>{ZUSTAND[p.zustand][1]}</Etikett></td>
                <td className="pr-3 text-right tabular-nums">{p.pensumBp === null ? <span className="text-neutral-400">kein Modell</span> : `${p.pensumBp / 100} %`}</td>
                <td className={`pr-5 text-right tabular-nums ${p.saldo < 0 ? "text-red-700" : ""}`}>{stundenMinuten(p.saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
