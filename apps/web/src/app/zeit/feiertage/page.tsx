import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { tagVon, wochentag } from "@/module/zeit/berechnung";
import { darfZeitVerwalten, feiertage } from "@/module/zeit/zeit";
import { FeiertagEntfernen, FeiertagFormular } from "../formulare";

export const dynamic = "force-dynamic";
const WT = ["", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export default async function Feiertage({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "zeit_eigene", "lesen")) redirect("/");
  const verwalten = darfZeitVerwalten(sitzung.rollen);
  const j = (await searchParams).jahr;
  const jahr = j && /^\d{4}$/.test(j) ? Number(j) : Number(tagVon(new Date()).slice(0, 4));
  const liste = await feiertage(db as unknown as Db, `${jahr}-01-01`, `${jahr}-12-31`);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Feiertage"
        unter="Feiertage des Kantons mindern die Sollzeit (ganzer oder halber Tag). Die Personalabteilung erfasst sie je Jahr."
        aktionen={
          <div className="flex items-center gap-3 text-sm">
            <Link href={`/zeit/feiertage?jahr=${jahr - 1}`} aria-label="Vorjahr">‹</Link>
            <span className="font-medium">{jahr}</span>
            <Link href={`/zeit/feiertage?jahr=${jahr + 1}`} aria-label="Folgejahr">›</Link>
          </div>
        }
      />
      {verwalten && <Karte className="mb-6"><FeiertagFormular /></Karte>}
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead><tr><th className="py-3 pr-3 pl-5">Datum</th><th className="pr-3">Feiertag</th><th className="pr-3">Umfang</th><th className="pr-5"></th></tr></thead>
          <tbody>
            {liste.map((f) => (
              <tr key={f.datum}>
                <td className="py-3 pr-3 pl-5 whitespace-nowrap">{`${WT[wochentag(f.datum)]}, ${f.datum.slice(8, 10)}.${f.datum.slice(5, 7)}.${f.datum.slice(0, 4)}`}</td>
                <td className="pr-3 font-medium">{f.bezeichnung}</td>
                <td className="pr-3">{f.anteilProzent === 100 ? "ganzer Tag" : "halber Tag"}</td>
                <td className="pr-5">{verwalten && <FeiertagEntfernen datum={f.datum} />}</td>
              </tr>
            ))}
            {liste.length === 0 && <tr><td colSpan={4} className="px-5 py-8 text-center text-neutral-500">{`Für ${jahr} sind noch keine Feiertage erfasst.`}</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
