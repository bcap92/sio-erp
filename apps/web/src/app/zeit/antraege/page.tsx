import type { Db } from "@sio/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAbsenzFreigeben, ferienkonto, offeneAntraege } from "@/module/zeit/absenzen";
import { ABSENZ_TEXT, tageText } from "@/module/zeit/berechnung";
import { darfZeitAndereSehen } from "@/module/zeit/zeit";
import { Entscheid } from "../absenz-formulare";
import { offeneAuszahlungen } from "@/module/zeit/ueberstunden";
import { stundenMinuten } from "@/module/zeit/berechnung";
import { AuszahlungEntscheid } from "../ueberstunden-formulare";
import { zeitraumText } from "../absenz-anzeige";

export const dynamic = "force-dynamic";

export default async function Antraege() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAbsenzFreigeben(sitzung.rollen)) redirect("/");
  const d = db as unknown as Db;
  const wer = { id: sitzung.benutzerId, rollen: sitzung.rollen };
  const liste = await offeneAntraege(d, wer);
  const auszahlungen = await offeneAuszahlungen(d, wer);
  const rest = new Map<string, number | null>();
  for (const a of liste) {
    const key = `${a.benutzerId}:${a.von.slice(0, 4)}`;
    if (a.art === "ferien" && !rest.has(key)) {
      const k = await ferienkonto(d, a.benutzerId, Number(a.von.slice(0, 4)));
      rest.set(key, k.anspruch === null ? null : k.rest);
    }
  }
  const links = darfZeitAndereSehen(sitzung.rollen);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Anträge" unter="Offene Ferien- und Absenzanträge. Eigene Anträge gibt eine andere Person frei; eine Ablehnung braucht einen Grund." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead><tr><th className="py-3 pr-3 pl-5">Person</th><th className="pr-3">Art</th><th className="pr-3">Zeitraum</th><th className="pr-3">Bemerkung</th><th className="pr-3 text-right">Ferien-Rest</th><th className="pr-5"></th></tr></thead>
          <tbody>
            {liste.map((a) => {
              const r = rest.get(`${a.benutzerId}:${a.von.slice(0, 4)}`);
              return (
                <tr key={a.id}>
                  <td className="py-3 pr-3 pl-5 font-medium">{links ? <Link href={`/zeit/mitarbeitende/${a.benutzerId}`}>{a.name}</Link> : a.name}</td>
                  <td className="pr-3">{ABSENZ_TEXT[a.art]}</td>
                  <td className="pr-3 whitespace-nowrap">{zeitraumText(a)}</td>
                  <td className="pr-3 text-neutral-600">{a.bemerkung}</td>
                  <td className="pr-3 text-right tabular-nums">{a.art !== "ferien" ? "" : r === null || r === undefined ? "kein Anspruch" : `${tageText(r)} Tage`}</td>
                  <td className="pr-5"><Entscheid id={a.id} benutzerId={a.benutzerId} /></td>
                </tr>
              );
            })}
            {liste.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Keine offenen Anträge.</td></tr>}
          </tbody>
        </table>
      </div>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Auszahlung von Überstunden</h2>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead><tr><th className="py-3 pr-3 pl-5">Person</th><th className="pr-3 text-right">Stunden</th><th className="pr-3 text-right">Saldo heute</th><th className="pr-3">Bemerkung</th><th className="pr-5"></th></tr></thead>
          <tbody>
            {auszahlungen.map((k) => (
              <tr key={k.id}>
                <td className="py-3 pr-3 pl-5 font-medium">{links ? <Link href={`/zeit/mitarbeitende/${k.benutzerId}`}>{k.name}</Link> : k.name}</td>
                <td className="pr-3 text-right tabular-nums">{stundenMinuten(-k.minuten)}</td>
                <td className="pr-3 text-right tabular-nums">{stundenMinuten(k.saldo)}</td>
                <td className="pr-3 text-neutral-600">{k.grund}</td>
                <td className="pr-5"><AuszahlungEntscheid id={k.id} benutzerId={k.benutzerId} /></td>
              </tr>
            ))}
            {auszahlungen.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Keine offenen Auszahlungsanträge.</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
