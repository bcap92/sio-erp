import type { Db } from "@sio/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfGlasBestellen } from "@/module/cover/glasbestellung";
import { VERSCHLUSS_GRUPPE_NAMEN, verschlussTeileDerAnlagen, verschlussbestellungenListe } from "@/module/cover/verschlussbestellung";
import { lieferantenAuswahl } from "@/module/kontakte/kontakte";
import { BESTELL_STATUS_NAMEN } from "@/module/material/bestellung";
import { BESTELL_STATUS_TON, datumKurz } from "../../material/bestellungen/anzeige";
import { NeueVerschlussbestellung } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Verschlussbestellungen() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfGlasBestellen(sitzung.rollen)) redirect("/");
  const d = db as unknown as Db;
  const [liste, teile, lieferanten] = await Promise.all([verschlussbestellungenListe(d), verschlussTeileDerAnlagen(d), lieferantenAuswahl(d)]);
  const anlagen = teile.ok
    ? teile.anlagen
        .map((a) => {
          const rest = (g: "seil" | "drehgriff") => a.teile.filter((t) => t.gruppe === g && !a.bestellt.has(`${t.seite}:${t.paneel}`)).length;
          return { id: a.anlageId, anlage: a.anlage, rest: { seil: rest("seil"), drehgriff: rest("drehgriff") }, offen: a.offen };
        })
        .filter((a) => a.rest.seil + a.rest.drehgriff > 0 || a.offen.length)
    : [];

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Seil und Drehgriff" unter="Seile (Länge je Stück) und Drehgriffe der Öffnungsflügel beim Lieferanten bestellen. Seillängen wie Ci40 aus Glashöhe, Griffhöhe und den Korrekturwerten des Verschlusses." />
      <h2 className="mb-2 text-lg font-semibold">Neue Bestellung</h2>
      {teile.ok ? (
        <NeueVerschlussbestellung lieferanten={lieferanten.map((l) => ({ id: l.id, name: l.ort ? `${l.name}, ${l.ort}` : l.name }))} anlagen={anlagen} />
      ) : (
        <p className="karte text-sm text-red-700">Vorgabe fehlt: {teile.fehlt}. Bitte unter Vorgabewerte erfassen.</p>
      )}
      <h2 className="mt-8 mb-2 text-lg font-semibold">Bestellungen</h2>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Nummer</th>
              <th className="pr-3">Was</th>
              <th className="pr-3">Lieferant</th>
              <th className="pr-3">Datum</th>
              <th className="pr-3">Liefertermin</th>
              <th className="pr-3 text-right">Teile</th>
              <th className="pr-5">Status</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((b) => (
              <tr key={b.id}>
                <td className="py-3 pr-3 pl-5 font-mono"><Link href={`/cover/verschlussbestellungen/${b.id}`}>{b.nummer}</Link></td>
                <td className="pr-3">{VERSCHLUSS_GRUPPE_NAMEN[b.gruppe]}</td>
                <td className="pr-3 font-medium">{b.lieferant}</td>
                <td className="pr-3">{datumKurz(b.datum)}</td>
                <td className="pr-3">{b.liefertermin ? datumKurz(b.liefertermin) : <span className="text-neutral-400">–</span>}</td>
                <td className="pr-3 text-right tabular-nums">{b.teile}</td>
                <td className="pr-5"><Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></td>
              </tr>
            ))}
            {liste.length === 0 && <tr><td colSpan={7} className="px-5 py-8 text-center text-neutral-500">Noch keine Bestellungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
