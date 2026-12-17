import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { belastung, kalenderwoche, montagDerWoche, wochePlus } from "@/module/planung/werkauftrag";

export const dynamic = "force-dynamic";
const WOCHEN = 10;
const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.");
const h = (s: number) => (Math.round(s / 360) / 10).toFixed(1);

export default async function Belastung({ searchParams }: { searchParams: Promise<{ ab?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const { ab } = await searchParams;
  const heute = montagDerWoche(new Date().toISOString().slice(0, 10));
  let start = heute;
  try {
    if (ab) start = montagDerWoche(ab);
  } catch {
    start = heute;
  }
  const b = await belastung(db as unknown as Db, start, WOCHEN);
  const knopf = "rounded-full border border-linie bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900";

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Belastung"
        unter="Eingeplante Vorgabezeit je Arbeitsplatz und Woche gegenüber der Kapazität. Die AVOR plant die Wochen im Werkauftrag."
        aktionen={
          <>
            <Link href={`/planung/belastung?ab=${wochePlus(start, -WOCHEN)}`} className={knopf} aria-label="Frühere Wochen">‹</Link>
            <Link href="/planung/belastung" className={knopf}>Heute</Link>
            <Link href={`/planung/belastung?ab=${wochePlus(start, WOCHEN)}`} className={knopf} aria-label="Spätere Wochen">›</Link>
          </>
        }
      />
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Arbeitsplatz</th>
              {b.wochen.map((w) => (
                <th key={w} className={`px-2 text-center ${w === heute ? "text-neutral-900" : ""}`}>
                  {kalenderwoche(w).replace(/\/\d+$/, "")}
                  <div className="font-normal normal-case tracking-normal text-neutral-400">{datumCh(w)}</div>
                </th>
              ))}
              <th className="pr-5 pl-2 text-right">Nicht eingeplant</th>
            </tr>
          </thead>
          <tbody>
            {b.plaetze.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 pl-5">
                  <div className="font-mono font-medium">{p.kuerzel}</div>
                  <div className="text-xs text-neutral-500">{`${p.bezeichnung} · ${h(p.kapazitaetSekunden)} h/Woche`}</div>
                </td>
                {p.jeWoche.map((s, i) => {
                  const anteil = p.kapazitaetSekunden > 0 ? s / p.kapazitaetSekunden : s > 0 ? 2 : 0;
                  const ueber = anteil > 1;
                  return (
                    <td key={b.wochen[i]} className="px-2 text-center tabular-nums">
                      {s > 0 ? (
                        <div className={`rounded-lg px-1.5 py-1 ${ueber ? "bg-red-50 font-semibold text-red-700" : "bg-neutral-100 text-neutral-800"}`} title={`${Math.round(anteil * 100)} % der Kapazität`}>
                          {h(s)}
                          <div className="mx-auto mt-1 h-1 w-full overflow-hidden rounded-full bg-white">
                            <div className={`h-full rounded-full ${ueber ? "bg-red-500" : "bg-neutral-500"}`} style={{ width: `${Math.min(100, Math.round(anteil * 100))}%` }} />
                          </div>
                        </div>
                      ) : (
                        <span className="text-neutral-300">–</span>
                      )}
                    </td>
                  );
                })}
                <td className="pr-5 pl-2 text-right tabular-nums">{p.ungeplant > 0 ? `${h(p.ungeplant)} h` : <span className="text-neutral-300">–</span>}</td>
              </tr>
            ))}
            {b.plaetze.length === 0 && (
              <tr>
                <td colSpan={WOCHEN + 2} className="px-5 py-8 text-center text-neutral-500">Noch keine Arbeitsplätze erfasst.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-neutral-500">Stunden je Woche; rot = mehr eingeplant als Kapazität. Das System verschiebt nichts selbst.</p>
    </Rahmen>
  );
}
