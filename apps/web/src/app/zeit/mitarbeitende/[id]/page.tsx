import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { benutzerNamen } from "@/module/verwaltung/benutzer";
import { stundenMinuten, tagVon } from "@/module/zeit/berechnung";
import { darfZeitAndereSehen, darfZeitVerwalten, modelleVon, saldoBis, zeitraumAuswerten } from "@/module/zeit/zeit";
import { ModellFormular, NachtragFormular } from "../../formulare";
import { MonatNavigation, MonatTabelle, monatBereich } from "../../monat";

export const dynamic = "force-dynamic";

export default async function ZeitPerson({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ monat?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfZeitAndereSehen(sitzung.rollen)) redirect("/");
  const verwalten = darfZeitVerwalten(sitzung.rollen);
  const { id } = await params;
  const d = db as unknown as Db;
  const name = (await benutzerNamen(d, [id])).get(id);
  if (!name) notFound();
  const jetzt = new Date();
  const heute = tagVon(jetzt);
  const b = monatBereich((await searchParams).monat, heute);
  const [tage, saldo, modelle] = await Promise.all([zeitraumAuswerten(d, id, b.von, b.bis, jetzt), saldoBis(d, id, heute, jetzt), modelleVon(d, id)]);
  const offen = tage.filter((t) => t.fehler.length > 0).length;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf zurueck={<Link href="/zeit/mitarbeitende">Zeiten Mitarbeitende</Link>} titel={name} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kennzahl titel="Gleitzeitsaldo" wert={stundenMinuten(saldo)} unter="bis heute, kumuliert" />
        <Kennzahl titel="Zu prüfen" wert={offen} unter={offen ? "Tage mit fehlenden Stempelungen" : "keine fehlenden Stempelungen"} />
        <Kennzahl titel="Pensum" wert={modelle.length ? `${modelle.at(-1)!.pensumBp / 100} %` : "–"} unter={modelle.length ? `${stundenMinuten(modelle.at(-1)!.wochenMinuten100)} h bei 100 %` : "kein Arbeitszeitmodell"} />
      </div>
      {verwalten && (
        <Karte titel="Stempelung nachtragen" className="mb-6">
          <NachtragFormular benutzerId={id} heute={heute} />
        </Karte>
      )}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Monat</h2>
        <MonatNavigation basis={`/zeit/mitarbeitende/${id}`} b={b} />
      </div>
      <MonatTabelle tage={tage} heute={heute} {...(verwalten ? { storno: { benutzerId: id } } : {})} />
      <Karte titel="Arbeitszeitmodell" className="mt-6">
        {modelle.length > 0 && (
          <table className="mb-4 text-sm">
            <thead>
              <tr><th className="pr-6">Gültig ab</th><th className="pr-6 text-right">Wochenstunden 100 %</th><th className="text-right">Pensum</th></tr>
            </thead>
            <tbody>
              {modelle.map((m) => (
                <tr key={m.gueltigAb}>
                  <td className="pr-6">{`${m.gueltigAb.slice(8, 10)}.${m.gueltigAb.slice(5, 7)}.${m.gueltigAb.slice(0, 4)}`}</td>
                  <td className="pr-6 text-right tabular-nums">{stundenMinuten(m.wochenMinuten100)}</td>
                  <td className="text-right tabular-nums">{`${m.pensumBp / 100} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {verwalten ? <ModellFormular benutzerId={id} heute={heute} /> : modelle.length === 0 && <p className="text-sm text-neutral-500">Noch kein Arbeitszeitmodell.</p>}
      </Karte>
    </Rahmen>
  );
}
