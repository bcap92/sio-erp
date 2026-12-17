import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { werkauftraegeListe, stundenText } from "@/module/planung/werkauftrag";
import { projektLesen } from "@/module/projekte/projekte";

export const dynamic = "force-dynamic";
const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

export default async function Werkauftraege() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const liste = await werkauftraegeListe(db as unknown as Db);
  const projekte = new Map<string, { nummer: string; bezeichnung: string } | null>();
  for (const w of liste) if (!projekte.has(w.projektId)) {
    const p = await projektLesen(db as unknown as Db, w.projektId);
    projekte.set(w.projektId, p ? { nummer: p.nummer, bezeichnung: p.bezeichnung } : null);
  }

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Werkaufträge" unter="Ein Werkauftrag je Auftragsbestätigung, mit Arbeitsgängen und Vorgabezeiten aus den Arbeitsplänen." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">AB</th>
              <th className="pr-3">Projekt</th>
              <th className="pr-3">Liefertermin</th>
              <th className="pr-5 text-right">Vorgabezeit</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((w) => {
              const p = projekte.get(w.projektId);
              return (
                <tr key={w.id}>
                  <td className="py-3 pr-3 pl-5 font-mono"><Link href={`/planung/werkauftraege/${w.id}`}>{w.abNummer}</Link></td>
                  <td className="pr-3">{p ? <><span className="font-mono text-neutral-500">{p.nummer}</span> {p.bezeichnung}</> : "?"}</td>
                  <td className="pr-3">{w.liefertermin ? datumCh(w.liefertermin) : <span className="text-neutral-400">offen</span>}</td>
                  <td className="pr-5 text-right tabular-nums">{stundenText(w.vorgabeTotalSekunden)}</td>
                </tr>
              );
            })}
            {liste.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-neutral-500">Noch keine Werkaufträge. Sie entstehen beim Abschliessen einer Auftragsbestätigung.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
