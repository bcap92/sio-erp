import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Karte, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { gaengeFuerZeit, kalenderwoche } from "@/module/planung/werkauftrag";
import { projektListe } from "@/module/projekte/projekte";
import { auftragszeitenVon } from "@/module/zeit/auftragszeit";
import { stundenMinuten, tagVon, uhrzeit } from "@/module/zeit/berechnung";
import { zeitraumAuswerten } from "@/module/zeit/zeit";
import { AuftragStorno, StartFormular, StundenFormular, type GangOption } from "../auftrag-formulare";

export const dynamic = "force-dynamic";

export default async function Auftragszeit() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "zeit_eigene", "bearbeiten")) redirect("/");
  const d = db as unknown as Db;
  const jetzt = new Date();
  const heute = tagVon(jetzt);
  const von = new Date(Date.parse(`${heute}T12:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const [gaenge, projekte, eintraege, [heuteZeile]] = await Promise.all([
    gaengeFuerZeit(d),
    projektListe(d, {}),
    auftragszeitenVon(d, sitzung.benutzerId, von, heute, jetzt),
    zeitraumAuswerten(d, sitzung.benutzerId, heute, heute, jetzt),
  ]);
  const optionen: GangOption[] = gaenge.map((g) => ({
    id: g.id,
    gruppe: `WA ${g.abNummer}${g.planWoche ? ` · ${kalenderwoche(g.planWoche)}` : ""}`,
    text: `${g.produkt} · ${g.bezeichnung} (${g.arbeitsplatz})`,
  }));
  const laufend = eintraege.find((e) => e.laeuft) ?? null;
  const heuteMin = eintraege.filter((e) => e.tag === heute && !e.storniert).reduce((s, e) => s + e.minuten, 0);
  const tage = [...new Set(eintraege.map((e) => e.tag))].sort().reverse();

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Auftragszeit" unter="Werkstatt: Arbeitsgang starten und stoppen (Pause und Gehen stoppen automatisch). Büro und Montage: Stunden je Projekt erfassen." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kennzahl titel="Läuft jetzt" wert={laufend ? stundenMinuten(laufend.minuten) : "–"} unter={laufend ? (laufend.gang ?? laufend.projekt) : "kein Arbeitsgang gestartet"} />
        <Kennzahl titel="Auftragszeit heute" wert={stundenMinuten(heuteMin)} unter={`Präsenz heute ${stundenMinuten(heuteZeile?.ist ?? 0)}`} />
        <Kennzahl titel="Nicht zugeordnet heute" wert={stundenMinuten(Math.max(0, (heuteZeile?.ist ?? 0) - heuteMin))} unter="Präsenz ohne Auftragszeit" />
      </div>
      <Karte titel="Arbeitsgang" className="mb-6">
        {optionen.length === 0 ? <p className="text-sm text-neutral-500">Noch keine Werkaufträge mit Arbeitsgängen.</p> : <StartFormular gaenge={optionen} laeuft={!!laufend} />}
      </Karte>
      <Karte titel="Stunden je Projekt erfassen" className="mb-6">
        <StundenFormular projekte={projekte.map((p) => ({ id: p.id, text: `${p.nummer} ${p.bezeichnung}` }))} heute={heute} />
      </Karte>
      <h2 className="mb-3 text-lg font-semibold">Letzte 7 Tage</h2>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead><tr><th className="py-3 pr-3 pl-5">Tag</th><th className="pr-3">Zeit</th><th className="pr-3">Auftrag</th><th className="pr-3 text-right">Dauer</th><th className="pr-5"></th></tr></thead>
          <tbody>
            {tage.flatMap((t) =>
              eintraege
                .filter((e) => e.tag === t)
                .map((e) => (
                  <tr key={e.id} className={e.storniert ? "text-neutral-400 line-through" : ""}>
                    <td className="py-2.5 pr-3 pl-5 whitespace-nowrap">{`${t.slice(8, 10)}.${t.slice(5, 7)}.`}</td>
                    <td className="pr-3 whitespace-nowrap tabular-nums">{e.start ? `${uhrzeit(e.start)} – ${e.ende ? uhrzeit(e.ende) : ""}` : "erfasst"}{e.laeuft && <span className="ml-2"><Etikett ton="gruen">läuft</Etikett></span>}</td>
                    <td className="pr-3">
                      <div>{e.gang ?? e.projekt}</div>
                      {e.gang && <div className="text-xs text-neutral-500">{e.projekt}</div>}
                      {(e.bemerkung || (e.storniert && e.grund)) && <div className="text-xs text-neutral-500">{[e.bemerkung, e.storniert ? e.grund : null].filter(Boolean).join(" · ")}</div>}
                    </td>
                    <td className="pr-3 text-right tabular-nums">{stundenMinuten(e.minuten)}</td>
                    <td className="pr-5">{!e.storniert && e.tag === heute && <AuftragStorno id={e.id} mitGrund={false} />}</td>
                  </tr>
                )),
            )}
            {eintraege.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Noch keine Auftragszeit in den letzten 7 Tagen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
