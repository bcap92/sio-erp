import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf, darfEntnahmeBuchen, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { lieferantenAuswahl } from "@/module/kontakte/kontakte";
import { PREISART_NAMEN, artikelLesen, preisVerlauf } from "@/module/material/artikel";
import { lieferantenZuArtikel } from "@/module/material/lieferanten";
import { Karte } from "@/components/ui";
import { mengeText } from "@/module/belege/berechnung";
import { bestandJeLagerplatz, lagerbewegungen, lagereinheit } from "@/module/material/lager";
import { lagerplaetzeListe } from "@/module/material/lagerplaetze";
import { BuchungFormular, StandardplatzFormular } from "../../lager-formulare";
import { LagerwerteFormular } from "../../bestell-formulare";
import { EntfernenFormular, LieferantFormular } from "./formulare";
import { EINHEIT_TEXT, eigenschaftText, teilArt } from "@sio/cover";
import { coverTeilLesen } from "@/module/cover/produktstamm";
import { CoverTeilFormular } from "../../../cover/teil-formular";

const ART_TEXT = { zugang: "Zugang", entnahme: "Entnahme", korrektur: "Korrektur" } as const;

export const dynamic = "force-dynamic";

export default async function Artikel({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const preise = darfPreiseSehen(sitzung.rollen);
  const bearbeiten = darf(sitzung.rollen, "material", "bearbeiten");
  const { id } = await params;
  const a = await artikelLesen(db as unknown as Db, id);
  if (!a) notFound();
  const entnehmen = darfEntnahmeBuchen(sitzung.rollen);
  const le = lagereinheit(a);
  const [bestand, bewegungen, plaetze] = await Promise.all([
    bestandJeLagerplatz(db as unknown as Db, id),
    lagerbewegungen(db as unknown as Db, id, 20),
    entnehmen ? lagerplaetzeListe(db as unknown as Db, true) : Promise.resolve([]),
  ]);
  const coverTeil = await coverTeilLesen(db as unknown as Db, id);
  const coverDef = coverTeil ? teilArt(coverTeil.art) : undefined;
  const total = bestand.reduce((s, b) => s + b.mengeTausendstel, 0);
  const arten = [
    ...(bearbeiten ? [{ wert: "zugang", text: "Zugang" }] : []),
    { wert: "entnahme", text: "Entnahme" },
    ...(bearbeiten ? [{ wert: "inventur", text: "Inventur (Ist-Bestand)" }] : []),
  ];
  const [lieferanten, verlauf, auswahl] = await Promise.all([
    lieferantenZuArtikel(db as unknown as Db, id, preise),
    preise ? preisVerlauf(db as unknown as Db, id) : Promise.resolve([]),
    bearbeiten ? lieferantenAuswahl(db as unknown as Db) : Promise.resolve([]),
  ]);

  return (
    <Rahmen sitzung={sitzung}>
      <p className="text-sm"><Link href="/material/artikel" className="underline">Artikelstamm</Link></p>
      <h1 className="mt-2 text-2xl font-semibold">
        {a.bezeichnung} <span className="font-mono text-base text-neutral-500">{a.nummer}</span>
      </h1>
      <p className="mt-1 text-neutral-600">
        {[`Einheit ${a.einheit}`, a.beschaffung === "auftragsbezogen" ? "auftragsbezogen" : "lagergeführt", a.lagerlaengeMm ? `Stange ${a.lagerlaengeMm} mm` : null, a.mindestbestand !== null ? `Mindestbestand ${a.mindestbestand}` : null, a.zielbestand !== null ? `Zielbestand ${a.zielbestand}` : null]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {a.beschaffung === "lagergefuehrt" && (
        <Karte
          className="mt-8"
          titel={`Lager: ${mengeText(total)} ${le.text}`}
          aktion={bearbeiten && <StandardplatzFormular artikelId={a.id} plaetze={plaetze} aktuell={a.lagerplatzId} />}
        >
          {bestand.length > 0 && (
            <p className="mb-4 text-sm text-neutral-600">{bestand.map((b) => `${b.code}: ${mengeText(b.mengeTausendstel)} ${le.text}`).join(" · ")}</p>
          )}
          {bearbeiten && (
            <div className="mb-5 border-b border-linie pb-5">
              <LagerwerteFormular artikelId={a.id} mindest={a.mindestbestand} ziel={a.zielbestand} einheit={le.text} />
            </div>
          )}
          {entnehmen && (plaetze.length === 0 ? (
            <p className="text-sm text-neutral-500">Zuerst unter <Link href="/material/lagerplaetze">Lagerplätze</Link> mindestens einen Platz erfassen.</p>
          ) : (
            <BuchungFormular artikelId={a.id} plaetze={plaetze} standardPlatz={a.lagerplatzId} einheit={le.text} arten={arten} />
          ))}
          {bewegungen.length > 0 && (
            <table className="mt-6 w-full text-sm">
              <thead>
                <tr>
                  <th className="pr-3">Zeit</th>
                  <th className="pr-3">Buchung</th>
                  <th className="pr-3">Platz</th>
                  <th className="pr-3 text-right">Menge</th>
                  <th className="pr-3">Bemerkung</th>
                  <th>Wer</th>
                </tr>
              </thead>
              <tbody>
                {bewegungen.map((b) => (
                  <tr key={b.id}>
                    <td className="pr-3 whitespace-nowrap text-neutral-500">{new Intl.DateTimeFormat("de-CH", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zurich" }).format(b.zeit)}</td>
                    <td className="pr-3">{ART_TEXT[b.art]}</td>
                    <td className="pr-3 font-mono">{b.lagerplatz}</td>
                    <td className={`pr-3 text-right tabular-nums ${b.mengeTausendstel < 0 ? "text-red-700" : ""}`}>{`${b.mengeTausendstel > 0 ? "+" : ""}${mengeText(b.mengeTausendstel)} ${le.text}`}</td>
                    <td className="pr-3">{b.bemerkung ?? ""}</td>
                    <td>{b.wer ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Karte>
      )}

      <h2 className="mt-8 text-lg font-semibold">Lieferanten</h2>
      {lieferanten.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">Noch keine Lieferanten zugeordnet.</p>
      ) : (
        <table className="mt-2 w-full max-w-4xl border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="py-2 pr-3">Lieferant</th>
              <th className="pr-3">Bestellnummer</th>
              {preise && <th className="pr-3">Einkaufspreis</th>}
              <th className="pr-3">Lieferzeit</th>
              <th className="pr-3">Mindestmenge</th>
              <th className="pr-3">VE</th>
              {bearbeiten && <th></th>}
            </tr>
          </thead>
          <tbody>
            {lieferanten.map((l) => (
              <tr key={l.lieferantId} className="border-b">
                <td className="py-2 pr-3">
                  <Link href={`/kontakte/${l.lieferantId}`} className="underline">{l.lieferant}</Link>
                  {l.bevorzugt && <span className="ml-2 rounded bg-green-50 px-1 text-xs text-green-800">bevorzugt</span>}
                </td>
                <td className="pr-3 font-mono">{l.bestellnummer ?? ""}</td>
                {preise && <td className="pr-3">{l.preisRappen === null ? "–" : `${formatChf(rappen(l.preisRappen))} / ${a.einheit}`}</td>}
                <td className="pr-3">{l.lieferzeitTage === null ? "" : `${l.lieferzeitTage} AT`}</td>
                <td className="pr-3">{l.mindestmenge ?? ""}</td>
                <td className="pr-3">{l.verpackungseinheit ?? ""}</td>
                {bearbeiten && <td><EntfernenFormular artikelId={a.id} lieferantId={l.lieferantId} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {bearbeiten && (
        <div className="mt-4">
          {auswahl.length === 0 ? (
            <p className="text-sm text-neutral-500">
              Noch keine Kontakte mit Rolle Lieferant. <Link href="/kontakte/neu?art=firma" className="underline">Lieferant erfassen</Link>
            </p>
          ) : (
            <LieferantFormular artikelId={a.id} lieferanten={auswahl} mitPreis={preise} />
          )}
        </div>
      )}

      {(bearbeiten || coverDef) && (
        <Karte className="mt-8" titel={coverDef ? `COVER: ${coverDef.name}` : "COVER"}>
          {bearbeiten ? (
            <CoverTeilFormular artikelId={a.id} art={coverTeil?.art ?? null} eigenschaften={coverTeil?.eigenschaften ?? {}} kurzname={coverTeil?.kurzname ?? null} />
          ) : (
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
              {coverDef!.eigenschaften.filter((e) => coverTeil!.eigenschaften[e.schluessel] !== undefined).map((e) => (
                <div key={e.schluessel} className="contents">
                  <dt className="text-neutral-500">{e.bezeichnung}</dt>
                  <dd className="tabular-nums">{`${eigenschaftText(e.einheit, coverTeil!.eigenschaften[e.schluessel]!)} ${EINHEIT_TEXT[e.einheit]}`}</dd>
                </div>
              ))}
            </dl>
          )}
        </Karte>
      )}

      {preise && (
        <>
          <h2 className="mt-10 text-lg font-semibold">Preisverlauf</h2>
          {verlauf.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">Noch keine Preise.</p>
          ) : (
            <table className="mt-2 border-collapse text-sm">
              <tbody>
                {verlauf.map((v) => (
                  <tr key={`${v.preisart}-${v.gueltigAb}`} className="border-b">
                    <td className="py-1 pr-6">{`gültig ab ${v.gueltigAb}`}</td>
                    <td className="pr-6">{PREISART_NAMEN[v.preisart]}</td>
                    <td>{`${formatChf(rappen(v.betragRappen))} / ${a.einheit}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </Rahmen>
  );
}
