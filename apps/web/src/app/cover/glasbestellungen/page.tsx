import type { Db } from "@sio/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfGlasBestellen, glasDerAnlagen, glasbestellungenListe } from "@/module/cover/glasbestellung";
import { lieferantenAuswahl } from "@/module/kontakte/kontakte";
import { BESTELL_STATUS_NAMEN } from "@/module/material/bestellung";
import { BESTELL_STATUS_TON, datumKurz } from "../../material/bestellungen/anzeige";
import { NeueGlasbestellung } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Glasbestellungen() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfGlasBestellen(sitzung.rollen)) redirect("/");
  const d = db as unknown as Db;
  const [liste, glas, lieferanten] = await Promise.all([glasbestellungenListe(d), glasDerAnlagen(d), lieferantenAuswahl(d)]);
  const anlagen = glas.ok
    ? glas.anlagen
        .map((a) => ({ id: a.anlageId, anlage: a.anlage, glastyp: a.glastyp, scheiben: a.scheiben.length, bestellt: a.bestellt.size, bohrbilder: a.scheiben.filter((s) => s.bohrungen.length).length, offen: a.offen }))
        .filter((a) => a.scheiben > a.bestellt || a.offen.length)
    : [];

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Glasbestellungen" unter="Scheiben der COVER-Anlagen beim Glaslieferanten bestellen. Gleiche Scheiben werden zusammengefasst, Bohrbilder der Verschlüsse kommen als Zeichnung ins PDF." />
      <h2 className="mb-2 text-lg font-semibold">Neue Bestellung</h2>
      {glas.ok ? (
        <NeueGlasbestellung lieferanten={lieferanten.map((l) => ({ id: l.id, name: l.ort ? `${l.name}, ${l.ort}` : l.name }))} anlagen={anlagen} />
      ) : (
        <p className="karte text-sm text-red-700">Vorgabe fehlt: {glas.fehlt}. Bitte unter Vorgabewerte erfassen.</p>
      )}
      <h2 className="mt-8 mb-2 text-lg font-semibold">Bestellungen</h2>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Nummer</th>
              <th className="pr-3">Lieferant</th>
              <th className="pr-3">Datum</th>
              <th className="pr-3">Liefertermin</th>
              <th className="pr-3 text-right">Scheiben</th>
              <th className="pr-5">Status</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((b) => (
              <tr key={b.id}>
                <td className="py-3 pr-3 pl-5 font-mono"><Link href={`/cover/glasbestellungen/${b.id}`}>{b.nummer}</Link></td>
                <td className="pr-3 font-medium">{b.lieferant}</td>
                <td className="pr-3">{datumKurz(b.datum)}</td>
                <td className="pr-3">{b.liefertermin ? datumKurz(b.liefertermin) : <span className="text-neutral-400">–</span>}</td>
                <td className="pr-3 text-right tabular-nums">{b.scheiben}</td>
                <td className="pr-5"><Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></td>
              </tr>
            ))}
            {liste.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Noch keine Glasbestellungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
