import type { Db } from "@sio/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { monatsuebersicht } from "@/module/zeit/abschluss";
import { darfAbsenzFreigeben } from "@/module/zeit/absenzen";
import { stundenMinuten, tagVon } from "@/module/zeit/berechnung";
import { darfZeitVerwalten } from "@/module/zeit/zeit";
import { absenzTageText, MonatStatus } from "../abschluss-anzeige";
import { Freigeben, Oeffnen } from "../abschluss-formulare";
import { MonatNavigation, monatBereich } from "../monat";

export const dynamic = "force-dynamic";

export default async function Monatsabschluss({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAbsenzFreigeben(sitzung.rollen)) redirect("/");
  const verwalten = darfZeitVerwalten(sitzung.rollen);
  const heute = tagVon(new Date());
  const m = (await searchParams).monat;
  // Standard: Vormonat
  const vormonat = new Date(Date.UTC(Number(heute.slice(0, 4)), Number(heute.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const b = monatBereich(m ?? vormonat, heute);
  const liste = await monatsuebersicht(db as unknown as Db, b.monat);
  const offen = liste.filter((p) => p.status === "bestaetigt").length;
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Monatsabschluss"
        unter={`Die Mitarbeitenden bestätigen ihren Monat, danach geben Geschäftsleitung oder Personal ihn frei. ${offen ? `${offen} Monat(e) warten auf Freigabe.` : ""}`}
        aktionen={<MonatNavigation basis="/zeit/abschluss" b={b} />}
      />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Name</th>
              <th className="pr-3">Status</th>
              <th className="pr-3 text-right">Soll</th>
              <th className="pr-3 text-right">Ist</th>
              <th className="pr-3 text-right">Saldo Monat</th>
              <th className="pr-3 text-right">Saldo kumuliert</th>
              <th className="pr-3 text-right">Auszahlung</th>
              <th className="pr-3">Absenzen (Tage)</th>
              <th className="pr-5"></th>
            </tr>
          </thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5 font-medium"><Link href={`/zeit/mitarbeitende/${p.id}?monat=${b.monat}`}>{p.name}</Link></td>
                <td className="pr-3">
                  <MonatStatus status={p.status} />
                  {p.zuPruefen > 0 && <span className="ml-2 text-xs text-amber-700">{`${p.zuPruefen} Tag(e) zu prüfen`}</span>}
                  {p.freigegebenVon && <div className="mt-0.5 text-xs text-neutral-500">{`von ${p.freigegebenVon}`}</div>}
                </td>
                <td className="pr-3 text-right tabular-nums">{stundenMinuten(p.sollMinuten)}</td>
                <td className="pr-3 text-right tabular-nums">{stundenMinuten(p.istMinuten)}</td>
                <td className={`pr-3 text-right tabular-nums ${p.saldoMonat < 0 ? "text-red-700" : ""}`}>{stundenMinuten(p.saldoMonat)}</td>
                <td className={`pr-3 text-right tabular-nums ${p.saldoKumuliert < 0 ? "text-red-700" : ""}`}>{stundenMinuten(p.saldoKumuliert)}</td>
                <td className="pr-3 text-right tabular-nums">{p.auszahlungMinuten ? stundenMinuten(p.auszahlungMinuten) : ""}</td>
                <td className="pr-3 text-neutral-600">{absenzTageText(p.absenzTage)}</td>
                <td className="pr-5">
                  <div className="flex flex-col items-end gap-1">
                    <a href={`/zeit/pdf?monat=${b.monat}&person=${encodeURIComponent(p.id)}`} target="_blank" rel="noopener" className="text-xs">PDF</a>
                    {p.status === "bestaetigt" && p.id !== sitzung.benutzerId && <Freigeben benutzerId={p.id} monat={b.monat} />}
                    {p.status !== "offen" && verwalten && <Oeffnen benutzerId={p.id} monat={b.monat} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-neutral-500">Ab der Bestätigung ist der Monat gesperrt: keine Stempelungen, Nachträge oder Absenzen mehr. Die Personalabteilung kann ihn mit Grund wieder öffnen. Die Werte werden bei Bestätigung und Freigabe festgehalten.</p>
    </Rahmen>
  );
}
