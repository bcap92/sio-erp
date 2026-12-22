import type { Db } from "@sio/db";
import { formatChf, rappen } from "@sio/cover";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { BELEG_STATUS_TON, Etikett, Felder, Karte, PROJEKT_STATUS_TON, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BELEG_ART_NAMEN, BELEG_STATUS_NAMEN, belegeZuProjekt } from "@/module/belege/belege";
import { anlagenZuProjekt, darfAnlageBearbeiten, darfAnlageLesen } from "@/module/cover/anlage";
import { kontakteAuswahl } from "@/module/kontakte/kontakte";
import { PROJEKT_ROLLEN, PROJEKT_ROLLEN_NAMEN, PROJEKT_STATUS, PROJEKT_STATUS_NAMEN, projektLesen } from "@/module/projekte/projekte";
import { mitarbeitendeAuswahl } from "@/module/verwaltung/benutzer";
import { OfferteNeuFormular } from "../../belege/formulare";
import { AnlageSkizze } from "../../cover/skizze";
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
  const anlagenLesen = darfAnlageLesen(sitzung.rollen);
  const anlagen = anlagenLesen ? await anlagenZuProjekt(db as unknown as Db, p.id) : [];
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

  const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href="/projekte">‹ Projekte</Link>}
        titel={p.bezeichnung}
        unter={
          <span className="flex items-center gap-3">
            <span className="font-mono">{p.nummer}</span>
            <Etikett ton={PROJEKT_STATUS_TON[p.status] ?? "grau"}>{PROJEKT_STATUS_NAMEN[p.status]}</Etikett>
          </span>
        }
        aktionen={bearbeiten && <StatusFormular key={p.status} id={p.id} status={p.status} optionen={PROJEKT_STATUS.map((s) => [s, PROJEKT_STATUS_NAMEN[s]])} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Karte titel="Beteiligte">
          <Felder
            zeilen={[
              ...PROJEKT_ROLLEN.map((r): [string, React.ReactNode] => {
                const k = p.kontakte[r];
                return [PROJEKT_ROLLEN_NAMEN[r], k ? <Link href={`/kontakte/${k.id}`}>{k.name}</Link> : null];
              }),
              ["Rechnung geht an", p.rechnungAn?.name ?? null],
            ]}
          />
        </Karte>
        <Karte titel="Objekt">
          <Felder
            zeilen={[
              ["Liegenschaft", [p.liegenschaftStrasse, [p.liegenschaftPlz, p.liegenschaftOrt].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null],
              ["Zuständig", p.verantwortlich ?? null],
            ]}
          />
          {p.notiz && <p className="mt-4 text-sm whitespace-pre-line text-neutral-600">{p.notiz}</p>}
        </Karte>
      </div>

      {belegeLesen && (
        <Karte titel="Belege" className="mt-6" aktion={preise && darf(sitzung.rollen, "belege", "bearbeiten") && <OfferteNeuFormular projektId={p.id} />}>
          {belege.length === 0 ? (
            <p className="text-sm text-neutral-500">Noch keine Belege. Mit «Neue Offerte» beginnen.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="text-left">
                  <th className="pr-4">Nr.</th>
                  <th className="pr-4">Art</th>
                  <th className="pr-4">Titel</th>
                  <th className="pr-4">Datum</th>
                  <th className="pr-4">Status</th>
                  {preise && <th className="text-right">Total CHF</th>}
                </tr>
              </thead>
              <tbody>
                {belege.map((b) => (
                  <tr key={b.id}>
                    <td className="pr-4"><Link href={`/belege/${b.id}`} className="font-mono no-underline">{b.nummer}</Link></td>
                    <td className="pr-4">{BELEG_ART_NAMEN[b.art]}</td>
                    <td className="pr-4 text-neutral-600">{b.titel}</td>
                    <td className="pr-4 text-neutral-600">{datumCh(b.datum)}</td>
                    <td className="pr-4"><Etikett ton={BELEG_STATUS_TON[b.status] ?? "grau"}>{BELEG_STATUS_NAMEN[b.status]}</Etikett></td>
                    {preise && <td className="text-right font-medium">{b.totalRappen === null ? "" : formatChf(rappen(b.totalRappen))}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Karte>
      )}

      {anlagenLesen && (
        <Karte
          titel="COVER-Anlagen"
          className="mt-6"
          aktion={
            <div className="flex gap-2">
              {anlagen.length > 0 && <a href={`/projekte/${p.id}/cover/emmegi`} className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Emmegi-Job</a>}
              {anlagen.length > 0 && <a href={`/projekte/${p.id}/cover/klebeanlage?zip=1`} className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Glas-XML und Montagebilder</a>}
              {darfAnlageBearbeiten(sitzung.rollen) && <Link href={`/projekte/${p.id}/cover/neu`} className="rounded-full bg-sio-dunkel px-4 py-1.5 text-sm font-medium text-white no-underline shadow-sm hover:bg-sio-dunkel-hover hover:text-white">Neue Anlage</Link>}
            </div>
          }
        >
          {anlagen.length === 0 ? (
            <p className="text-sm text-neutral-500">Noch keine COVER-Anlage erfasst.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-neutral-100">
              {anlagen.map((a) => (
                <li key={a.id} className="flex items-center gap-4 py-3">
                  <AnlageSkizze eingabe={a.eingabe} klein />
                  <div className="flex flex-col">
                    <Link href={`/projekte/${p.id}/cover/${a.id}`} className="font-medium no-underline">{a.bezeichnung}</Link>
                    <span className="text-sm text-neutral-600">{`${a.systemName} · ${a.glastyp} · ${a.kurztext}`}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Karte>
      )}

      {bearbeiten && (
        <details className="karte mt-6 group">
          <summary className="cursor-pointer list-none text-base font-semibold tracking-tight">
            Projekt bearbeiten <span className="ml-1 inline-block text-neutral-400 transition group-open:rotate-90">›</span>
          </summary>
          <div className="mt-4">
            <ProjektFormular id={p.id} start={start} kontakte={kontakte} fachpartner={bestellerAuswahl} mitarbeitende={mitarbeitende} />
          </div>
        </details>
      )}
    </Rahmen>
  );
}
