import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { BELEG_STATUS_TON, Etikett, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BELEG_ART_NAMEN, BELEG_STATUS_NAMEN, belegLesen } from "@/module/belege/belege";
import { mengeText } from "@/module/belege/berechnung";
import { basispunkteAnzeigen } from "@/module/kontakte/kontakte";
import { artikelListe } from "@/module/material/artikel";
import { zahlteilLesen } from "@/module/belege/zahlteil";
import { Zahlteil } from "../zahlteil";
import { werkauftragZuAb } from "@/module/planung/werkauftrag";
import { WerkauftragFormular } from "@/app/planung/werkauftraege/formulare";
import { AbschliessenFormular, FolgebelegFormular, KopfFormular, PositionFormular, PositionWegFormular } from "../formulare";

export const dynamic = "force-dynamic";

const FOLGE_TITEL: Partial<Record<string, string>> = {
  auftragsbestaetigung: "Auftragsbestätigung erstellen",
  offerte: "Neue Variante der Offerte",
  vorauszahlung: "Anzahlungsrechnung erstellen",
  rechnung: "Schlussrechnung erstellen",
};

const datumCh = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");
const chf = (r: number | null) => (r === null ? "" : formatChf(rappen(r)));

export default async function Beleg({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "belege", "lesen")) redirect("/");
  const preise = darfPreiseSehen(sitzung.rollen);
  const { id } = await params;
  const b = await belegLesen(db as unknown as Db, id, preise);
  if (!b) notFound();
  const bearbeiten = b.status === "entwurf" && preise && darf(sitzung.rollen, "belege", "bearbeiten");
  const artikel = bearbeiten ? await artikelListe(db as unknown as Db, "", b.datum, false) : [];
  const t = b.total;
  const zahlteil = preise ? await zahlteilLesen(db as unknown as Db, b.id) : null;
  const istAb = b.art === "auftragsbestaetigung" && b.status === "abgeschlossen";
  const wa = istAb ? await werkauftragZuAb(db as unknown as Db, b.id) : null;
  const waErstellen = istAb && !wa && darf(sitzung.rollen, "werkauftrag_planung", "bearbeiten");
  const folgen = preise && darf(sitzung.rollen, "belege", "bearbeiten") ? b.folgearten : [];

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={b.projekt && <Link href={`/projekte/${b.projekt.id}`}>{`‹ ${b.projekt.nummer} ${b.projekt.bezeichnung}`}</Link>}
        titel={<>{BELEG_ART_NAMEN[b.art]} <span className="font-mono font-medium text-neutral-500">{b.nummer}</span></>}
        unter={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Etikett ton={BELEG_STATUS_TON[b.status] ?? "grau"}>{BELEG_STATUS_NAMEN[b.status]}</Etikett>
            <span>{`an ${b.empfaenger?.name ?? "?"}`}</span>
            <span>{datumCh(b.datum)}</span>
            {b.liefertermin && <span>{`Liefertermin ${datumCh(b.liefertermin)}`}</span>}
            {b.vorgaenger && (
              <span>
                {"aus "}
                <Link href={`/belege/${b.vorgaenger.id}`}>{`${BELEG_ART_NAMEN[b.vorgaenger.art]} ${b.vorgaenger.nummer}`}</Link>
              </span>
            )}
            {b.nachfolger.length > 0 && (
              <span>
                {"weiter in "}
                {b.nachfolger.map((n, i) => (
                  <span key={n.id}>
                    {i > 0 && ", "}
                    <Link href={`/belege/${n.id}`}>{`${BELEG_ART_NAMEN[n.art]} ${n.nummer}`}</Link>
                  </span>
                ))}
              </span>
            )}
          </span>
        }
        aktionen={
          <>
            {wa && <Link href={`/planung/werkauftraege/${wa.id}`} className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">Werkauftrag</Link>}
            {waErstellen && <WerkauftragFormular abId={b.id} />}
            {folgen.map((art) => <FolgebelegFormular key={art} quelleId={b.id} art={art} titel={FOLGE_TITEL[art] ?? BELEG_ART_NAMEN[art]} />)}
            {preise && (
              <a href={`/belege/${b.id}/pdf`} target="_blank" rel="noopener" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50 hover:text-neutral-900">
                {b.status === "entwurf" ? "PDF-Vorschau" : "PDF"}
              </a>
            )}
          </>
        }
      />
      <div className="karte">
      <h2 className="text-lg font-semibold tracking-tight">{b.titel}</h2>
      {b.einleitung && !bearbeiten && <p className="mt-2 max-w-3xl text-[15px] whitespace-pre-line text-neutral-600">{b.einleitung}</p>}

      <table className="mt-6 w-full border-collapse">
        <thead>
          <tr className="text-left">
            <th className="py-2 pr-3">Pos.</th>
            <th className="pr-3">Text</th>
            <th className="pr-3 text-right">Menge</th>
            <th className="pr-3">Einheit</th>
            {preise && <th className="pr-3 text-right">Preis</th>}
            {preise && <th className="pr-3 text-right">Rabatt</th>}
            {preise && <th className="pr-3 text-right">Betrag CHF</th>}
            {bearbeiten && <th></th>}
          </tr>
        </thead>
        <tbody>
          {b.positionen.map((p) => (
            <tr key={p.id} className="align-top">
              <td className="pr-3 text-neutral-500">{p.pos}</td>
              <td className="pr-3">{p.text}</td>
              <td className="pr-3 text-right">{mengeText(p.mengeTausendstel)}</td>
              <td className="pr-3">{p.einheit}</td>
              {preise && <td className="pr-3 text-right">{chf(p.einzelpreisRappen)}</td>}
              {preise && <td className="pr-3 text-right">{p.rabattBp ? basispunkteAnzeigen(p.rabattBp) : ""}</td>}
              {preise && <td className="pr-3 text-right">{chf(p.betragRappen)}</td>}
              {bearbeiten && <td><PositionWegFormular belegId={b.id} positionId={p.id} /></td>}
            </tr>
          ))}
          {b.positionen.length === 0 && (
            <tr>
              <td colSpan={8} className="py-4 text-neutral-500">Noch keine Positionen.</td>
            </tr>
          )}
        </tbody>
      </table>

      {t && (
        <table className="mt-6 ml-auto w-72 text-[15px] [&_td]:py-1" aria-label="Total">
          <tbody>
            <tr><td className="pr-6">Zwischensumme</td><td className="text-right">{chf(t.zwischensumme)}</td></tr>
            {t.rabatt !== 0 && <tr><td className="pr-6">{`Rabatt ${basispunkteAnzeigen(b.rabattBp ?? 0)}`}</td><td className="text-right">{`-${chf(t.rabatt)}`}</td></tr>}
            {t.anzahlungen !== 0 && <tr><td className="pr-6">abzüglich Anzahlungen</td><td className="text-right">{chf(t.anzahlungen)}</td></tr>}
            <tr><td className="pr-6">Netto</td><td className="text-right">{chf(t.netto)}</td></tr>
            <tr><td className="pr-6">{`MWST ${basispunkteAnzeigen(b.mwstSatzBp)}`}</td><td className="text-right">{chf(t.mwst)}</td></tr>
            {t.rundung !== 0 && <tr><td className="pr-6">Rundung</td><td className="text-right">{chf(t.rundung)}</td></tr>}
            <tr className="border-t border-linie text-lg font-semibold"><td className="pr-6 pt-1">Total CHF</td><td className="pt-1 text-right">{chf(t.totalGerundet)}</td></tr>
          </tbody>
        </table>
      )}

      {b.faellig && (
        <p className="mt-4 text-sm text-neutral-600">{`Zahlbar innert ${b.zahlungsfristTage} Tagen, bis ${datumCh(b.faellig)}`}</p>
      )}
      {b.schluss && !bearbeiten && <p className="mt-4 max-w-3xl text-sm whitespace-pre-line">{b.schluss}</p>}

      </div>
      {zahlteil && "fehler" in zahlteil && <p role="alert" className="mt-6 text-sm text-red-700">{zahlteil.fehler}</p>}
      {zahlteil && !("fehler" in zahlteil) && (
        <div className="karte mt-6 overflow-x-auto p-0">
          <Zahlteil z={zahlteil} />
        </div>
      )}


      {bearbeiten && (
        <div className="mt-6 grid gap-6">
          <Karte titel="Position hinzufügen">
          <PositionFormular belegId={b.id} artikel={artikel.filter((a) => a.aktiv).map((a) => ({ id: a.id, nummer: a.nummer, bezeichnung: a.bezeichnung, einheit: a.einheit }))} />
          </Karte>
          <Karte titel="Kopf und Texte">
          <KopfFormular
            belegId={b.id}
            titel={b.titel}
            einleitung={b.einleitung ?? ""}
            schluss={b.schluss ?? ""}
            rabatt={b.rabattBp ? (b.rabattBp / 100).toFixed(2) : ""}
            {...(b.art === "auftragsbestaetigung" ? { liefertermin: b.liefertermin } : {})}
          />
          </Karte>
          <div className="flex justify-end"><AbschliessenFormular belegId={b.id} /></div>
        </div>
      )}
    </Rahmen>
  );
}
