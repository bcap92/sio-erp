import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { arbeitsplaetzeListe } from "@/module/planung/stammdaten";
import { ArbeitsplatzFormular, UmschaltenFormular } from "./formulare";

export const dynamic = "force-dynamic";

function stunden(min: number) {
  const h = min / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(2);
}

export default async function Arbeitsplaetze({ searchParams }: { searchParams: Promise<{ bearbeiten?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const pflegen = darf(sitzung.rollen, "werkauftrag_planung", "bearbeiten");
  const liste = await arbeitsplaetzeListe(db as unknown as Db);
  const { bearbeiten } = await searchParams;
  const aktuell = pflegen ? liste.find((a) => a.id === bearbeiten) : undefined;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Arbeitsplätze" unter="Arbeitsplätze und Maschinen der Werkstatt mit verfügbarer Kapazität je Woche. Grundlage für Arbeitspläne und Wochenbelastung." />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Kürzel</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Art</th>
              <th className="pr-3 text-right">Std./Woche</th>
              <th className="pr-3">Status</th>
              {pflegen && <th className="pr-5"></th>}
            </tr>
          </thead>
          <tbody>
            {liste.map((a) => (
              <tr key={a.id}>
                <td className="py-3 pr-3 pl-5 font-mono">{a.kuerzel}</td>
                <td className="pr-3 font-medium">{a.bezeichnung}</td>
                <td className="pr-3">{a.maschine ? "Maschine" : "Arbeitsplatz"}</td>
                <td className="pr-3 text-right tabular-nums">{stunden(a.kapazitaetMinutenWoche)}</td>
                <td className="pr-3">{a.aktiv ? <Etikett ton="gruen">Aktiv</Etikett> : <Etikett ton="grau">Deaktiviert</Etikett>}</td>
                {pflegen && (
                  <td className="py-1 pr-5">
                    <div className="flex items-center justify-end gap-3">
                      <Link href={`/planung/arbeitsplaetze?bearbeiten=${a.id}`} className="text-sm no-underline">Bearbeiten</Link>
                      <UmschaltenFormular id={a.id} aktiv={a.aktiv} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {liste.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Noch keine Arbeitsplätze erfasst.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pflegen && (
        <Karte
          className="mt-6"
          titel={aktuell ? `${aktuell.kuerzel} bearbeiten` : "Neuer Arbeitsplatz"}
          aktion={aktuell && <Link href="/planung/arbeitsplaetze" className="text-sm no-underline">Abbrechen</Link>}
        >
          <ArbeitsplatzFormular
            key={aktuell?.id ?? "neu"}
            {...(aktuell ? { start: { id: aktuell.id, kuerzel: aktuell.kuerzel, bezeichnung: aktuell.bezeichnung, maschine: aktuell.maschine, stunden: stunden(aktuell.kapazitaetMinutenWoche) } } : {})}
          />
        </Karte>
      )}
    </Rahmen>
  );
}
