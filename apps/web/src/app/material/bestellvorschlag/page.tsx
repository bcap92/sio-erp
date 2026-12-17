import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeText } from "@/module/belege/berechnung";
import { bestellvorschlag, type VorschlagZeile } from "@/module/material/bestellung";
import { VorschlagFormular, type VorschlagFormZeile } from "../bestell-formulare";

export const dynamic = "force-dynamic";

function regel(z: VorschlagZeile): string {
  const l = z.lieferant;
  if (!l) return "";
  return [l.mindestmenge ? `min. ${l.mindestmenge}` : null, l.verpackungseinheit && l.verpackungseinheit > 1 ? `VE ${l.verpackungseinheit}` : null, l.lieferzeitTage !== null ? `${l.lieferzeitTage} AT` : null]
    .filter(Boolean)
    .join(" · ");
}

function formZeile(z: VorschlagZeile): VorschlagFormZeile {
  return {
    artikelId: z.artikelId,
    nummer: z.nummer,
    bezeichnung: z.bezeichnung,
    einheit: z.einheit.text,
    bestand: mengeText(z.bestandTausendstel),
    offen: mengeText(z.offenTausendstel),
    mindest: z.mindestbestand,
    ziel: z.zielbestand,
    menge: z.menge,
    bestellnummer: z.lieferant?.bestellnummer ?? null,
    regel: regel(z),
  };
}

export default async function Bestellvorschlag() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "bearbeiten")) redirect("/");
  const zeilen = await bestellvorschlag(db as unknown as Db);
  const gruppen = new Map<string, { name: string; zeilen: VorschlagZeile[] }>();
  const ohne: VorschlagZeile[] = [];
  for (const z of zeilen) {
    if (!z.lieferant) {
      ohne.push(z);
      continue;
    }
    const g = gruppen.get(z.lieferant.id) ?? { name: z.lieferant.name, zeilen: [] };
    g.zeilen.push(z);
    gruppen.set(z.lieferant.id, g);
  }
  const ohneZiel = zeilen.filter((z) => z.zielbestand === null).length;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Bestellvorschlag"
        unter="Artikel, deren Bestand plus offene Bestellungen unter dem Mindestbestand liegt. Vorgeschlagen wird die Menge bis zum Zielbestand, aufgerundet auf Mindestmenge und Verpackungseinheit des Lieferanten. Mengen sind änderbar."
        aktionen={<Link href="/material/bestellungen" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">Bestellungen</Link>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kennzahl titel="Zu bestellen" wert={zeilen.length} unter={`bei ${gruppen.size} Lieferant${gruppen.size === 1 ? "" : "en"}`} />
        {ohneZiel > 0 && <Kennzahl titel="Ohne Zielbestand" wert={ohneZiel} unter="Menge von Hand eingeben oder Zielbestand am Artikel setzen" />}
      </div>
      {zeilen.length === 0 && <div className="karte px-5 py-8 text-center text-neutral-500">Alles im grünen Bereich: kein Artikel unter dem Mindestbestand.</div>}
      {[...gruppen.entries()].map(([id, g]) => (
        <section key={id} className="mb-6">
          <h2 className="mb-2 text-lg font-semibold"><Link href={`/kontakte/${id}`} className="text-neutral-900 no-underline">{g.name}</Link></h2>
          <div className="karte overflow-x-auto p-0">
            <VorschlagFormular lieferantId={id} zeilen={g.zeilen.map(formZeile)} />
          </div>
        </section>
      ))}
      {ohne.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-lg font-semibold">Ohne Lieferant</h2>
          <p className="mb-2 text-sm text-neutral-500">Am Artikel einen Lieferanten zuordnen (bei mehreren einen als bevorzugt markieren), dann erscheint er hier beim Lieferanten.</p>
          <div className="karte overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="py-3 pr-3 pl-5">Artikel</th>
                  <th className="pr-3 text-right">Bestand</th>
                  <th className="pr-3 text-right">Mindest / Ziel</th>
                  <th className="pr-5">Hinweis</th>
                </tr>
              </thead>
              <tbody>
                {ohne.map((z) => (
                  <tr key={z.artikelId}>
                    <td className="py-3 pr-3 pl-5"><Link href={`/material/artikel/${z.artikelId}`} className="font-mono">{z.nummer}</Link><span className="ml-2 font-medium">{z.bezeichnung}</span></td>
                    <td className="pr-3 text-right tabular-nums">{`${mengeText(z.bestandTausendstel)} ${z.einheit.text}`}</td>
                    <td className="pr-3 text-right tabular-nums text-neutral-500">{`${z.mindestbestand} / ${z.zielbestand ?? "–"}`}</td>
                    <td className="pr-5 text-neutral-500">{z.lieferantUnklar ? "mehrere Lieferanten, keiner bevorzugt" : "kein Lieferant zugeordnet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </Rahmen>
  );
}
