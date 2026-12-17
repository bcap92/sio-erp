import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Felder, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeText } from "@/module/belege/berechnung";
import { BESTELL_STATUS_NAMEN, bestellungLesen } from "@/module/material/bestellung";
import { artikelLesen } from "@/module/material/artikel";
import { lagerplaetzeListe } from "@/module/material/lagerplaetze";
import { BestellKopfFormular, BestellStatusKnopf, PositionMengeFormular, WareneingangFormular } from "../../bestell-formulare";
import { BESTELL_STATUS_TON, datumKurz } from "../anzeige";

export const dynamic = "force-dynamic";

export default async function Bestellung({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "bearbeiten")) redirect("/");
  const { id } = await params;
  const d = db as unknown as Db;
  const b = await bestellungLesen(d, id);
  if (!b) notFound();
  const entwurf = b.status === "entwurf";
  const offen = b.status === "bestellt";
  const plaetze = offen ? await lagerplaetzeListe(d, true) : [];
  const standard = offen ? new Map(await Promise.all(b.positionen.map(async (p) => [p.artikelId, (await artikelLesen(d, p.artikelId))?.lagerplatzId ?? null] as const))) : new Map<string, string | null>();
  const betraege = b.positionen.map((p) => (p.preisRappen === null ? null : Math.round((p.preisRappen * p.mengeTausendstel) / 1000)));
  const total = betraege.every((x) => x !== null) ? betraege.reduce<number>((s, x) => s + (x ?? 0), 0) : null;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/material/bestellungen">Bestellungen</Link>}
        titel={<>Bestellung {b.nummer} <Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></>}
        unter={b.lieferant}
        aktionen={
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/material/bestellungen/${b.id}/pdf`} target="_blank" rel="noreferrer" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">PDF</a>
            {(entwurf || offen) && <BestellStatusKnopf bestellungId={b.id} ziel="storniert" text="Stornieren" />}
            {entwurf && <BestellStatusKnopf bestellungId={b.id} ziel="bestellt" text="Als bestellt markieren" primaer />}
          </div>
        }
      />
      <Karte className="mb-6">
        <Felder
          zeilen={[
            ["Lieferant", <Link key="l" href={`/kontakte/${b.lieferantId}`}>{b.lieferant}</Link>],
            ["Datum", datumKurz(b.datum)],
            ["Liefertermin", b.liefertermin ? datumKurz(b.liefertermin) : "–"],
            ["Bemerkung", b.bemerkung ?? "–"],
          ]}
        />
        {entwurf && <div className="mt-4"><BestellKopfFormular bestellungId={b.id} liefertermin={b.liefertermin} bemerkung={b.bemerkung} /></div>}
      </Karte>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Pos.</th>
              <th className="pr-3">Artikel</th>
              <th className="pr-3 text-right">{entwurf ? "Menge (0 = entfernen)" : "Menge"}</th>
              <th className="pr-3 text-right">Geliefert</th>
              <th className="pr-3 text-right">Preis</th>
              <th className="pr-3 text-right">Betrag</th>
              {offen && <th className="pr-5 text-right">Wareneingang</th>}
            </tr>
          </thead>
          <tbody>
            {b.positionen.map((p, i) => {
              const rest = Math.max(0, p.mengeTausendstel - p.geliefertTausendstel);
              return (
                <tr key={p.id}>
                  <td className="py-3 pr-3 pl-5 tabular-nums">{p.pos}</td>
                  <td className="pr-3">
                    <Link href={`/material/artikel/${p.artikelId}`} className="font-mono">{p.nummer}</Link>
                    <span className="ml-2 font-medium">{p.bezeichnung}</span>
                    {p.bestellnummer && <span className="block text-xs text-neutral-500">{`Lieferanten-Nr. ${p.bestellnummer}`}</span>}
                  </td>
                  <td className="pr-3 text-right tabular-nums">
                    {entwurf ? <PositionMengeFormular bestellungId={b.id} positionId={p.id} menge={mengeText(p.mengeTausendstel)} einheit={p.lagereinheit.text} /> : `${mengeText(p.mengeTausendstel)} ${p.lagereinheit.text}`}
                  </td>
                  <td className="pr-3 text-right tabular-nums text-neutral-500">{p.geliefertTausendstel ? `${mengeText(p.geliefertTausendstel)} ${p.lagereinheit.text}` : "–"}</td>
                  <td className="pr-3 text-right tabular-nums">{p.preisRappen === null ? "–" : formatChf(rappen(p.preisRappen))}</td>
                  <td className="pr-3 text-right tabular-nums">{betraege[i] === null ? "–" : formatChf(rappen(betraege[i]!))}</td>
                  {offen && (
                    <td className="py-2 pr-5">
                      {rest > 0 ? (
                        <WareneingangFormular bestellungId={b.id} positionId={p.id} rest={mengeText(rest)} einheit={p.lagereinheit.text} plaetze={plaetze} standardPlatz={standard.get(p.artikelId) ?? null} />
                      ) : (
                        <span className="block text-right text-emerald-700">vollständig</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {b.positionen.length === 0 && <tr><td colSpan={7} className="px-5 py-8 text-center text-neutral-500">Keine Positionen.</td></tr>}
          </tbody>
          {total !== null && b.positionen.length > 0 && (
            <tfoot>
              <tr className="border-t border-linie font-semibold">
                <td colSpan={5} className="py-3 pr-3 pl-5 text-right">Total exkl. MWST</td>
                <td className="pr-3 text-right tabular-nums">{formatChf(rappen(total))}</td>
                {offen && <td></td>}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Rahmen>
  );
}
