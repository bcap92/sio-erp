import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeText } from "@/module/belege/berechnung";
import { stundenText, werkauftragLesen } from "@/module/planung/werkauftrag";
import { projektLesen } from "@/module/projekte/projekte";

export const dynamic = "force-dynamic";
const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

export default async function Werkauftrag({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "werkauftrag_planung", "lesen")) redirect("/");
  const { id } = await params;
  const w = await werkauftragLesen(db as unknown as Db, id);
  if (!w) notFound();
  const p = await projektLesen(db as unknown as Db, w.projektId);
  const belegeSehen = darf(sitzung.rollen, "belege", "lesen");
  const produkte = [...new Map(w.gaenge.map((g) => [g.abPos, g])).values()];
  const jePlatz = new Map<string, number>();
  for (const g of w.gaenge) jePlatz.set(g.arbeitsplatz, (jePlatz.get(g.arbeitsplatz) ?? 0) + g.vorgabeSekunden);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/planung/werkauftraege">‹ Werkaufträge</Link>}
        titel={<>Werkauftrag <span className="font-mono font-medium text-neutral-500">{w.abNummer}</span></>}
        unter={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {p && <Link href={`/projekte/${p.id}`}>{`${p.nummer} ${p.bezeichnung}`}</Link>}
            {belegeSehen && <Link href={`/belege/${w.abBelegId}`}>{`Auftragsbestätigung ${w.abNummer}`}</Link>}
          </span>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Kennzahl titel="Liefertermin" wert={w.liefertermin ? datumCh(w.liefertermin) : "offen"} unter={w.liefertermin ? "aus der Auftragsbestätigung" : "an der AB noch nicht gesetzt"} />
        <Kennzahl titel="Vorgabezeit total" wert={stundenText(w.vorgabeTotalSekunden)} unter={`${w.gaenge.length} Arbeitsgänge`} />
        <Kennzahl titel="Produkte" wert={produkte.length} unter={[...jePlatz.entries()].map(([k, s]) => `${k} ${stundenText(s)}`).join(" · ") || "keine Arbeitsgänge"} />
      </div>
      <div className="karte mt-6 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Pos.</th>
              <th className="pr-3">Arbeitsgang</th>
              <th className="pr-3">Arbeitsplatz</th>
              <th className="pr-3 text-right">Vorgabe</th>
              <th className="pr-5">Termin</th>
            </tr>
          </thead>
          <tbody>
            {produkte.map((prod) => (
              <ProduktZeilen key={prod.abPos} abPos={prod.abPos} produkt={prod.produkt} menge={mengeText(prod.mengeTausendstel)} gaenge={w.gaenge.filter((g) => g.abPos === prod.abPos)} />
            ))}
            {w.gaenge.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Kein Artikel der AB hat einen Arbeitsplan. Arbeitspläne unter <Link href="/planung/arbeitsplaene">Arbeitspläne</Link> erfassen.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}

function ProduktZeilen({ abPos, produkt, menge, gaenge }: { abPos: number; produkt: string; menge: string; gaenge: { id: string; position: number; bezeichnung: string; arbeitsplatz: string; vorgabeSekunden: number; start: string | null; ende: string | null }[] }) {
  return (
    <>
      <tr className="bg-neutral-50">
        <td className="py-2.5 pr-3 pl-5 font-medium" colSpan={5}>
          {`AB-Pos. ${abPos} · ${produkt}`} <span className="font-normal text-neutral-500">{`· Menge ${menge}`}</span>
        </td>
      </tr>
      {gaenge.map((g) => (
        <tr key={g.id}>
          <td className="py-3 pr-3 pl-5 tabular-nums text-neutral-500">{g.position}</td>
          <td className="pr-3">{g.bezeichnung}</td>
          <td className="pr-3 font-mono">{g.arbeitsplatz}</td>
          <td className="pr-3 text-right tabular-nums">{stundenText(g.vorgabeSekunden)}</td>
          <td className="pr-5">{g.start && g.ende ? `${datumCh(g.start)} – ${datumCh(g.ende)}` : <Etikett ton="grau">nicht terminiert</Etikett>}</td>
        </tr>
      ))}
    </>
  );
}
