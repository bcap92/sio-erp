import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Felder, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfGlasBestellen } from "@/module/cover/glasbestellung";
import { VERSCHLUSS_GRUPPE_NAMEN, verschlussbestellungLesen } from "@/module/cover/verschlussbestellung";
import { positionText } from "@/module/cover/verschlussbestellung-pdf";
import { BESTELL_STATUS_NAMEN } from "@/module/material/bestellung";
import { BESTELL_STATUS_TON, datumKurz } from "../../../material/bestellungen/anzeige";
import { VerschlussStatusKnopf } from "../formulare";

export const dynamic = "force-dynamic";

export default async function Verschlussbestellung({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfGlasBestellen(sitzung.rollen)) redirect("/");
  const { id } = await params;
  const b = await verschlussbestellungLesen(db as unknown as Db, id);
  if (!b) notFound();
  const entwurf = b.status === "entwurf";
  const offen = b.status === "bestellt";
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/cover/verschlussbestellungen">Seil und Drehgriff</Link>}
        titel={<>Bestellung {VERSCHLUSS_GRUPPE_NAMEN[b.gruppe]} {b.nummer} <Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></>}
        unter={b.lieferant}
        aktionen={
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/cover/verschlussbestellungen/${b.id}/pdf`} target="_blank" rel="noreferrer" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">PDF</a>
            {(entwurf || offen) && <VerschlussStatusKnopf id={b.id} ziel="storniert" text="Stornieren" />}
            {offen && <VerschlussStatusKnopf id={b.id} ziel="erledigt" text="Geliefert" primaer />}
            {entwurf && <VerschlussStatusKnopf id={b.id} ziel="bestellt" text="Als bestellt markieren" primaer />}
          </div>
        }
      />
      <Karte className="mb-6">
        <Felder
          zeilen={[
            ["Lieferant", <Link key="l" href={`/kontakte/${b.lieferantId}`}>{b.lieferant}</Link>],
            ["Datum", datumKurz(b.datum)],
            ["Liefertermin", b.liefertermin ? datumKurz(b.liefertermin) : "–"],
            ["Anlagen", b.anlagen.join(", ")],
            ["Flügel", String(b.teile)],
            ["Bemerkung", b.bemerkung ?? "–"],
          ]}
        />
      </Karte>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="py-3 pr-3 pl-5">Pos.</th>
              <th className="pr-3 text-right">Stk.</th>
              <th className="pr-3">Verschluss</th>
              <th className="pr-3">Ausführung</th>
              <th className="pr-5">Flügel</th>
            </tr>
          </thead>
          <tbody>
            {b.positionen.map((p) => (
              <tr key={p.pos} className="align-top">
                <td className="py-3 pr-3 pl-5">{p.pos}</td>
                <td className="pr-3 text-right tabular-nums">{p.menge}</td>
                <td className="pr-3">{p.verschluss}</td>
                <td className="pr-3">{positionText(p)}</td>
                <td className="pr-5 text-xs">{p.teile.map((t) => `${t.anlage} ${t.name}`).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
