import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BELEG_ART_NAMEN, BELEG_STATUS_NAMEN, belegLesen } from "@/module/belege/belege";
import { mengeText } from "@/module/belege/berechnung";
import { basispunkteAnzeigen } from "@/module/kontakte/kontakte";
import { artikelListe } from "@/module/material/artikel";
import { zahlteilLesen } from "@/module/belege/zahlteil";
import { Zahlteil } from "../zahlteil";
import { AbschliessenFormular, FolgebelegFormular, KopfFormular, PositionFormular, PositionWegFormular } from "../formulare";

export const dynamic = "force-dynamic";

const FOLGE_TITEL: Partial<Record<string, string>> = {
  auftragsbestaetigung: "Auftragsbestätigung erstellen",
  offerte: "Neue Variante der Offerte",
  vorauszahlung: "Anzahlungsrechnung erstellen",
  rechnung: "Schlussrechnung erstellen",
};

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
  const folgen = preise && darf(sitzung.rollen, "belege", "bearbeiten") ? b.folgearten : [];

  return (
    <Rahmen sitzung={sitzung}>
      {b.projekt && (
        <p className="text-sm">
          <Link href={`/projekte/${b.projekt.id}`} className="underline">{`Projekt ${b.projekt.nummer} ${b.projekt.bezeichnung}`}</Link>
        </p>
      )}
      {preise && (
        <a href={`/belege/${b.id}/pdf`} target="_blank" rel="noopener" className="float-right mt-2 rounded-md border px-3 py-1 text-sm">
          {b.status === "entwurf" ? "PDF (Entwurf)" : "PDF"}
        </a>
      )}
      <h1 className="mt-2 text-2xl font-semibold">
        {BELEG_ART_NAMEN[b.art]} <span className="font-mono">{b.nummer}</span>
      </h1>
      <p className="mt-1 text-neutral-600">
        {[b.titel, `an ${b.empfaenger?.name ?? "?"}`, `vom ${b.datum}`, BELEG_STATUS_NAMEN[b.status]].join(" · ")}
        {b.projekt && ` · Projekt ${b.projekt.nummer}`}
      </p>
      {(b.vorgaenger || b.nachfolger.length > 0) && (
        <p className="mt-1 text-sm text-neutral-600">
          {b.vorgaenger && (
            <>
              {"aus "}
              <Link href={`/belege/${b.vorgaenger.id}`} className="underline">{`${BELEG_ART_NAMEN[b.vorgaenger.art]} ${b.vorgaenger.nummer}`}</Link>
            </>
          )}
          {b.vorgaenger && b.nachfolger.length > 0 && " · "}
          {b.nachfolger.length > 0 && "weiter in "}
          {b.nachfolger.map((n, i) => (
            <span key={n.id}>
              {i > 0 && ", "}
              <Link href={`/belege/${n.id}`} className="underline">{`${BELEG_ART_NAMEN[n.art]} ${n.nummer}`}</Link>
            </span>
          ))}
        </p>
      )}
      {b.einleitung && !bearbeiten && <p className="mt-4 max-w-3xl text-sm whitespace-pre-line">{b.einleitung}</p>}

      <table className="mt-6 w-full max-w-5xl border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-neutral-500">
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
            <tr key={p.id} className="border-b align-top">
              <td className="py-1.5 pr-3">{p.pos}</td>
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
        <table className="mt-4 ml-auto max-w-sm text-sm" aria-label="Total">
          <tbody>
            <tr><td className="pr-6">Zwischensumme</td><td className="text-right">{chf(t.zwischensumme)}</td></tr>
            {t.rabatt !== 0 && <tr><td className="pr-6">{`Rabatt ${basispunkteAnzeigen(b.rabattBp ?? 0)}`}</td><td className="text-right">{`-${chf(t.rabatt)}`}</td></tr>}
            {t.anzahlungen !== 0 && <tr><td className="pr-6">abzüglich Anzahlungen</td><td className="text-right">{chf(t.anzahlungen)}</td></tr>}
            <tr><td className="pr-6">Netto</td><td className="text-right">{chf(t.netto)}</td></tr>
            <tr><td className="pr-6">{`MWST ${basispunkteAnzeigen(b.mwstSatzBp)}`}</td><td className="text-right">{chf(t.mwst)}</td></tr>
            {t.rundung !== 0 && <tr><td className="pr-6">Rundung</td><td className="text-right">{chf(t.rundung)}</td></tr>}
            <tr className="border-t font-semibold"><td className="pr-6 pt-1">Total CHF</td><td className="pt-1 text-right">{chf(t.totalGerundet)}</td></tr>
          </tbody>
        </table>
      )}

      {b.faellig && (
        <p className="mt-4 text-sm">{`Zahlbar innert ${b.zahlungsfristTage} Tagen, bis ${b.faellig}`}</p>
      )}
      {b.schluss && !bearbeiten && <p className="mt-4 max-w-3xl text-sm whitespace-pre-line">{b.schluss}</p>}

      {zahlteil && "fehler" in zahlteil && <p role="alert" className="mt-6 text-sm text-red-700">{zahlteil.fehler}</p>}
      {zahlteil && !("fehler" in zahlteil) && <Zahlteil z={zahlteil} />}

      {folgen.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-3">
          {folgen.map((art) => <FolgebelegFormular key={art} quelleId={b.id} art={art} titel={FOLGE_TITEL[art] ?? BELEG_ART_NAMEN[art]} />)}
        </div>
      )}

      {bearbeiten && (
        <>
          <h2 className="mt-8 mb-3 text-lg font-semibold">Position hinzufügen</h2>
          <PositionFormular belegId={b.id} artikel={artikel.filter((a) => a.aktiv).map((a) => ({ id: a.id, nummer: a.nummer, bezeichnung: a.bezeichnung, einheit: a.einheit }))} />
          <h2 className="mt-8 mb-3 text-lg font-semibold">Kopf und Texte</h2>
          <KopfFormular
            belegId={b.id}
            titel={b.titel}
            einleitung={b.einleitung ?? ""}
            schluss={b.schluss ?? ""}
            rabatt={b.rabattBp ? (b.rabattBp / 100).toFixed(2) : ""}
          />
          <div className="mt-8"><AbschliessenFormular belegId={b.id} /></div>
        </>
      )}
    </Rahmen>
  );
}
