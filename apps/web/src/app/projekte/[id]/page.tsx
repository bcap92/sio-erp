import type { Db } from "@sio/db";
import { formatChf, rappen } from "@sio/cover";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BELEG_ART_NAMEN, BELEG_STATUS_NAMEN, belegeZuProjekt } from "@/module/belege/belege";
import { kontakteAuswahl } from "@/module/kontakte/kontakte";
import { PROJEKT_ROLLEN, PROJEKT_ROLLEN_NAMEN, PROJEKT_STATUS, PROJEKT_STATUS_NAMEN, projektLesen } from "@/module/projekte/projekte";
import { mitarbeitendeAuswahl } from "@/module/verwaltung/benutzer";
import { OfferteNeuFormular } from "../../belege/formulare";
import { ProjektFormular, StatusFormular } from "../formular";

export const dynamic = "force-dynamic";

export default async function Projekt({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "lesen")) redirect("/");
  const bearbeiten = darf(sitzung.rollen, "kontakte_projekte", "bearbeiten");
  const { id } = await params;
  const p = await projektLesen(db as unknown as Db, id);
  if (!p) notFound();
  const belegeLesen = darf(sitzung.rollen, "belege", "lesen");
  const preise = darfPreiseSehen(sitzung.rollen);
  const belege = belegeLesen ? await belegeZuProjekt(db as unknown as Db, p.id, preise) : [];
  const [kontakte, fachpartner, mitarbeitende] = bearbeiten
    ? await Promise.all([kontakteAuswahl(db as unknown as Db), kontakteAuswahl(db as unknown as Db, "fachpartner"), mitarbeitendeAuswahl(db as unknown as Db)])
    : [[], [], []];
  // Ein bisheriger Besteller ohne Rolle Fachpartner soll in der Auswahl bleiben
  const bestellerAuswahl = p.kontakte.besteller && !fachpartner.some((f) => f.id === p.kontakte.besteller?.id)
    ? [...fachpartner, ...kontakte.filter((k) => k.id === p.kontakte.besteller?.id)]
    : fachpartner;
  const start: Record<string, string> = {
    bezeichnung: p.bezeichnung,
    liegenschaftStrasse: p.liegenschaftStrasse ?? "",
    liegenschaftPlz: p.liegenschaftPlz ?? "",
    liegenschaftOrt: p.liegenschaftOrt ?? "",
    verantwortlichId: p.verantwortlichId ?? "",
    notiz: p.notiz ?? "",
    ...Object.fromEntries(PROJEKT_ROLLEN.map((r) => [`rolle_${r}`, p.kontakte[r]?.id ?? ""])),
  };

  return (
    <Rahmen sitzung={sitzung}>
      <p className="text-sm"><Link href="/projekte" className="underline">Projekte</Link></p>
      <h1 className="mt-2 text-2xl font-semibold">
        <span className="font-mono">{p.nummer}</span> {p.bezeichnung}
      </h1>
      <div className="mt-2 flex items-center gap-4 text-neutral-600">
        <span>Status: {PROJEKT_STATUS_NAMEN[p.status]}</span>
        {bearbeiten && <StatusFormular key={p.status} id={p.id} status={p.status} optionen={PROJEKT_STATUS.map((s) => [s, PROJEKT_STATUS_NAMEN[s]])} />}
      </div>

      <dl className="mt-6 grid max-w-3xl grid-cols-[12rem_1fr] gap-y-1 text-sm">
        {PROJEKT_ROLLEN.map((r) => {
          const k = p.kontakte[r];
          return (
            <div key={r} className="contents">
              <dt className="text-neutral-500">{PROJEKT_ROLLEN_NAMEN[r]}</dt>
              <dd>{k ? <Link href={`/kontakte/${k.id}`} className="underline">{k.name}</Link> : <span className="text-neutral-400">–</span>}</dd>
            </div>
          );
        })}
        <dt className="text-neutral-500">Rechnung geht an</dt>
        <dd>{p.rechnungAn?.name ?? "–"}</dd>
        <dt className="text-neutral-500">Liegenschaft</dt>
        <dd>{[p.liegenschaftStrasse, [p.liegenschaftPlz, p.liegenschaftOrt].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "–"}</dd>
        <dt className="text-neutral-500">Zuständig</dt>
        <dd>{p.verantwortlich ?? "–"}</dd>
      </dl>

      {belegeLesen && (
        <section className="mt-10">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold">Belege</h2>
            {preise && darf(sitzung.rollen, "belege", "bearbeiten") && <OfferteNeuFormular projektId={p.id} />}
          </div>
          {belege.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">Noch keine Belege.</p>
          ) : (
            <table className="mt-2 border-collapse text-sm">
              <tbody>
                {belege.map((b) => (
                  <tr key={b.id} className="border-b">
                    <td className="py-1.5 pr-4"><Link href={`/belege/${b.id}`} className="font-mono underline">{b.nummer}</Link></td>
                    <td className="pr-4">{BELEG_ART_NAMEN[b.art]}</td>
                    <td className="pr-4">{b.titel}</td>
                    <td className="pr-4">{b.datum}</td>
                    <td className="pr-4">{BELEG_STATUS_NAMEN[b.status]}</td>
                    {preise && <td className="text-right">{b.totalRappen === null ? "" : `CHF ${formatChf(rappen(b.totalRappen))}`}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {bearbeiten && (
        <>
          <h2 className="mt-10 mb-3 text-lg font-semibold">Bearbeiten</h2>
          <ProjektFormular id={p.id} start={start} kontakte={kontakte} fachpartner={bestellerAuswahl} mitarbeitende={mitarbeitende} />
        </>
      )}
    </Rahmen>
  );
}
