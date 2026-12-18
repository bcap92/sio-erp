import { mmText, type GlasPosition } from "@sio/cover";
import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Etikett, Felder, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfGlasBestellen, glasbestellungLesen } from "@/module/cover/glasbestellung";
import { BESTELL_STATUS_NAMEN } from "@/module/material/bestellung";
import { BESTELL_STATUS_TON, datumKurz } from "../../../material/bestellungen/anzeige";
import { GlasStatusKnopf } from "../formulare";

export const dynamic = "force-dynamic";

function jeAnlage(scheiben: GlasPosition["scheiben"]): [string, GlasPosition["scheiben"]][] {
  const m = new Map<string, GlasPosition["scheiben"]>();
  for (const s of scheiben) m.set(s.anlage, [...(m.get(s.anlage) ?? []), s]);
  return [...m];
}

/** Kleine Zeichnung der Scheibe mit Bohrungen (ab linker Kante und Unterkante, Ansicht innen). */
function Zeichnung({ p }: { p: GlasPosition }) {
  const h = 120;
  const f = h / p.hoehe;
  const b = Math.max(p.breite * f, 20);
  return (
    <svg width={b + 4} height={h + 4} viewBox={`-2 -2 ${b + 4} ${h + 4}`} role="img" aria-label={`Zeichnung Position ${p.pos}`}>
      <rect x={0} y={0} width={b} height={h} fill="#eef6fb" stroke="#1e120d" strokeWidth={1} />
      {p.bohrungen.map((bo, i) =>
        bo.x === null || bo.z === null ? null : <circle key={i} cx={bo.x * f} cy={h - bo.z * f} r={3} fill="none" stroke="#e73e3b" strokeWidth={1.5} />,
      )}
    </svg>
  );
}

export default async function Glasbestellung({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfGlasBestellen(sitzung.rollen)) redirect("/");
  const { id } = await params;
  const b = await glasbestellungLesen(db as unknown as Db, id);
  if (!b) notFound();
  const entwurf = b.status === "entwurf";
  const offen = b.status === "bestellt";

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/cover/glasbestellungen">Glasbestellungen</Link>}
        titel={<>Glasbestellung {b.nummer} <Etikett ton={BESTELL_STATUS_TON[b.status]}>{BESTELL_STATUS_NAMEN[b.status]}</Etikett></>}
        unter={b.lieferant}
        aktionen={
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/cover/glasbestellungen/${b.id}/pdf`} target="_blank" rel="noreferrer" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">PDF mit Zeichnungen</a>
            {(entwurf || offen) && <GlasStatusKnopf id={b.id} ziel="storniert" text="Stornieren" />}
            {offen && <GlasStatusKnopf id={b.id} ziel="erledigt" text="Geliefert" primaer />}
            {entwurf && <GlasStatusKnopf id={b.id} ziel="bestellt" text="Als bestellt markieren" primaer />}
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
            ["Scheiben", String(b.scheiben)],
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
              <th className="pr-3">B × H mm</th>
              <th className="pr-3">Glas</th>
              <th className="pr-3">Bohrungen</th>
              <th className="pr-3">Scheiben</th>
              <th className="pr-5">Zeichnung</th>
            </tr>
          </thead>
          <tbody>
            {b.positionen.map((p) => (
              <tr key={p.pos} className="align-top">
                <td className="py-3 pr-3 pl-5">{p.pos}</td>
                <td className="pr-3 text-right tabular-nums">{p.scheiben.length}</td>
                <td className="pr-3 tabular-nums">{mmText(p.breite)} × {mmText(p.hoehe)}</td>
                <td className="pr-3">{p.glastyp}{p.waermebehandlung && <div className="text-xs text-neutral-500">{p.waermebehandlung}</div>}</td>
                <td className="pr-3 text-xs">
                  {p.bohrungen.length === 0 ? "–" : p.bohrungen.map((bo, i) => <div key={i}>{bo.name}: X {bo.x === null ? "?" : mmText(bo.x)} / Z {bo.z === null ? "?" : mmText(bo.z)}</div>)}
                </td>
                <td className="pr-3 text-xs">
                  {jeAnlage(p.scheiben).map(([a, l]) => <div key={a}><span className="font-medium">{a}:</span> {l.map((s) => s.name).join(", ")}</div>)}
                </td>
                <td className="py-2 pr-5"><Zeichnung p={p} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
