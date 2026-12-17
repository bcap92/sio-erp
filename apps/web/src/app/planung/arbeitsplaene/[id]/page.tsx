import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { arbeitsplaetzeListe, arbeitsplanLesen, sekundenAlsMinuten } from "@/module/planung/stammdaten";
import { ArbeitsgangFormular, GangEntfernen, PlanKopfFormular } from "../formulare";

export const dynamic = "force-dynamic";

export default async function Arbeitsplan({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gang?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const pflegen = darf(sitzung.rollen, "werkauftrag_planung", "bearbeiten");
  const { id } = await params;
  const { gang } = await searchParams;
  const plan = await arbeitsplanLesen(db as unknown as Db, id);
  if (!plan) notFound();
  const plaetze = pflegen ? await arbeitsplaetzeListe(db as unknown as Db, true) : [];
  const aktuell = plan.gaenge.find((g) => g.id === gang);
  const naechstePos = String((plan.gaenge.at(-1)?.position ?? 0) + 10);
  const summeRuest = plan.gaenge.reduce((s, g) => s + g.ruestzeitSekunden, 0);
  const summeStueck = plan.gaenge.reduce((s, g) => s + g.stueckzeitSekunden, 0);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/planung/arbeitsplaene" className="no-underline">‹ Arbeitspläne</Link>}
        titel={plan.bezeichnung}
        unter={
          <span className="flex items-center gap-3">
            {plan.aktiv ? <Etikett ton="gruen">Aktiv</Etikett> : <Etikett ton="grau">Deaktiviert</Etikett>}
            {plan.artikel ? <span>Produkt <span className="font-mono">{plan.artikel.nummer}</span> {plan.artikel.bezeichnung}</span> : <span>ohne Produkt</span>}
          </span>
        }
      />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Pos.</th>
              <th className="pr-3">Arbeitsgang</th>
              <th className="pr-3">Arbeitsplatz</th>
              <th className="pr-3 text-right">Rüstzeit Min.</th>
              <th className="pr-3 text-right">Stückzeit Min.</th>
              {pflegen && <th className="pr-5"></th>}
            </tr>
          </thead>
          <tbody>
            {plan.gaenge.map((g) => (
              <tr key={g.id}>
                <td className="py-3 pr-3 pl-5 tabular-nums text-neutral-500">{g.position}</td>
                <td className="pr-3 font-medium">{g.bezeichnung}</td>
                <td className="pr-3 font-mono">{g.arbeitsplatz}</td>
                <td className="pr-3 text-right tabular-nums">{sekundenAlsMinuten(g.ruestzeitSekunden)}</td>
                <td className="pr-3 text-right tabular-nums">{sekundenAlsMinuten(g.stueckzeitSekunden)}</td>
                {pflegen && (
                  <td className="py-1 pr-5">
                    <div className="flex items-center justify-end gap-3">
                      <Link href={`/planung/arbeitsplaene/${plan.id}?gang=${g.id}`} className="text-sm no-underline">Bearbeiten</Link>
                      <GangEntfernen planId={plan.id} id={g.id} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {plan.gaenge.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Noch keine Arbeitsgänge.</td>
              </tr>
            ) : (
              <tr className="font-medium">
                <td className="py-3 pr-3 pl-5" colSpan={3}>Total je Werkauftrag (Rüsten) und je Stück</td>
                <td className="pr-3 text-right tabular-nums">{sekundenAlsMinuten(summeRuest)}</td>
                <td className="pr-3 text-right tabular-nums">{sekundenAlsMinuten(summeStueck)}</td>
                {pflegen && <td></td>}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pflegen && (
        <>
          <Karte
            className="mt-6"
            titel={aktuell ? `Arbeitsgang ${aktuell.position} bearbeiten` : "Arbeitsgang hinzufügen"}
            aktion={aktuell && <Link href={`/planung/arbeitsplaene/${plan.id}`} className="text-sm no-underline">Abbrechen</Link>}
          >
            {plaetze.length === 0 ? (
              <p className="text-sm text-neutral-500">Zuerst unter <Link href="/planung/arbeitsplaetze">Arbeitsplätze</Link> mindestens einen Arbeitsplatz erfassen.</p>
            ) : (
              <ArbeitsgangFormular
                key={aktuell?.id ?? "neu"}
                planId={plan.id}
                plaetze={plaetze}
                start={
                  aktuell
                    ? {
                        id: aktuell.id,
                        position: String(aktuell.position),
                        bezeichnung: aktuell.bezeichnung,
                        arbeitsplatzId: aktuell.arbeitsplatzId,
                        ruestzeit: sekundenAlsMinuten(aktuell.ruestzeitSekunden),
                        stueckzeit: sekundenAlsMinuten(aktuell.stueckzeitSekunden),
                      }
                    : { position: naechstePos, bezeichnung: "", arbeitsplatzId: "", ruestzeit: "", stueckzeit: "" }
                }
              />
            )}
          </Karte>
          <details className="karte mt-6">
            <summary className="cursor-pointer font-semibold">Arbeitsplan bearbeiten</summary>
            <div className="mt-4">
              <PlanKopfFormular id={plan.id} bezeichnung={plan.bezeichnung} artikelnummer={plan.artikel?.nummer ?? ""} aktiv={plan.aktiv} />
            </div>
          </details>
        </>
      )}
    </Rahmen>
  );
}
