import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { benutzerNamen } from "@/module/verwaltung/benutzer";
import { abschlussVon } from "@/module/zeit/abschluss";
import { absenzenVon, darfAbsenzFreigeben, ferienkonto } from "@/module/zeit/absenzen";
import { MonatStatus } from "../../abschluss-anzeige";
import { saldobuchungenVon } from "@/module/zeit/ueberstunden";
import { SaldobuchungListe } from "../../ueberstunden-anzeige";
import { SaldobuchungFormular } from "../../ueberstunden-formulare";
import { Freigeben, Oeffnen } from "../../abschluss-formulare";
import { ABSENZ_ARTEN, stundenMinuten, tagVon, tageText } from "@/module/zeit/berechnung";
import { darfZeitAndereSehen, darfZeitVerwalten, modelleVon, saldoBis, zeitraumAuswerten } from "@/module/zeit/zeit";
import { AbsenzFormular, AnspruchFormular } from "../../absenz-formulare";
import { AbsenzListe, FerienKennzahlen } from "../../absenz-anzeige";
import { ModellFormular, NachtragFormular } from "../../formulare";
import { MonatNavigation, MonatTabelle, monatBereich } from "../../monat";
import { badgeStatus, darfBadgesVerwalten } from "@/module/zeit/terminal";
import { BadgeEntfernen, BadgeFormular } from "../../badge-formulare";

export const dynamic = "force-dynamic";

export default async function ZeitPerson({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ monat?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfZeitAndereSehen(sitzung.rollen)) redirect("/");
  const verwalten = darfZeitVerwalten(sitzung.rollen);
  const { id } = await params;
  const d = db as unknown as Db;
  const name = (await benutzerNamen(d, [id])).get(id);
  if (!name) notFound();
  const jetzt = new Date();
  const heute = tagVon(jetzt);
  const b = monatBereich((await searchParams).monat, heute);
  const jahr = Number(b.von.slice(0, 4));
  const buchungen = await saldobuchungenVon(d, id, jahr);
  const [abschluss, tage, saldo, modelle, konto, absenzen] = await Promise.all([
    abschlussVon(d, id, b.monat),
    zeitraumAuswerten(d, id, b.von, b.bis, jetzt),
    saldoBis(d, id, heute, jetzt),
    modelleVon(d, id),
    ferienkonto(d, id, jahr),
    absenzenVon(d, id, jahr),
  ]);
  const badgeVerwalten = darfBadgesVerwalten(sitzung.rollen);
  const badgeInfo = badgeVerwalten ? await badgeStatus(d, id, jetzt) : null;
  const offen = tage.filter((t) => t.fehler.length > 0).length;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf zurueck={<Link href="/zeit/mitarbeitende">Zeiten Mitarbeitende</Link>} titel={name} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kennzahl titel="Gleitzeitsaldo" wert={stundenMinuten(saldo)} unter="bis heute, kumuliert" />
        <Kennzahl titel="Zu prüfen" wert={offen} unter={offen ? "Tage mit fehlenden Stempelungen" : "keine fehlenden Stempelungen"} />
        <Kennzahl titel="Pensum" wert={modelle.length ? `${modelle.at(-1)!.pensumBp / 100} %` : "–"} unter={modelle.length ? `${stundenMinuten(modelle.at(-1)!.wochenMinuten100)} h bei 100 %` : "kein Arbeitszeitmodell"} />
      </div>
      {verwalten && (
        <Karte titel="Stempelung nachtragen" className="mb-6">
          <NachtragFormular benutzerId={id} heute={heute} />
        </Karte>
      )}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Monat</h2>
        <div className="flex items-center gap-4">
          {b.monat < heute.slice(0, 7) && <MonatStatus status={abschluss?.status ?? "offen"} />}
          {abschluss?.status === "bestaetigt" && id !== sitzung.benutzerId && darfAbsenzFreigeben(sitzung.rollen) && <Freigeben benutzerId={id} monat={b.monat} />}
          {abschluss && verwalten && <Oeffnen benutzerId={id} monat={b.monat} />}
          <a href={`/zeit/pdf?monat=${b.monat}&person=${encodeURIComponent(id)}`} target="_blank" rel="noopener" className="text-sm">PDF</a>
          <MonatNavigation basis={`/zeit/mitarbeitende/${id}`} b={b} />
        </div>
      </div>
      <MonatTabelle tage={tage} heute={heute} {...(verwalten ? { storno: { benutzerId: id } } : {})} />
      <h2 className="mt-8 mb-3 text-lg font-semibold">{`Ferien und Absenzen ${jahr}`}</h2>
      <FerienKennzahlen k={konto} />
      {verwalten && (
        <Karte titel="Absenz erfassen (bewilligt) und Ferienanspruch" className="mb-6">
          <div className="flex flex-col gap-5">
            <AbsenzFormular heute={heute} benutzerId={id} arten={ABSENZ_ARTEN} />
            <AnspruchFormular benutzerId={id} jahr={jahr} tage={konto.anspruch === null ? "" : tageText(konto.anspruch)} />
          </div>
        </Karte>
      )}
      <AbsenzListe liste={absenzen} storno={verwalten} />
      <Karte titel={`Überstunden und Saldobuchungen ${jahr}`} className="mt-6">
        <div className="flex flex-col gap-4">
          {verwalten && <SaldobuchungFormular benutzerId={id} heute={heute} />}
          <SaldobuchungListe liste={buchungen} storno={verwalten} />
        </div>
      </Karte>
      <Karte titel="Arbeitszeitmodell" className="mt-6">
        {modelle.length > 0 && (
          <table className="mb-4 text-sm">
            <thead>
              <tr><th className="pr-6">Gültig ab</th><th className="pr-6 text-right">Wochenstunden 100 %</th><th className="text-right">Pensum</th></tr>
            </thead>
            <tbody>
              {modelle.map((m) => (
                <tr key={m.gueltigAb}>
                  <td className="pr-6">{`${m.gueltigAb.slice(8, 10)}.${m.gueltigAb.slice(5, 7)}.${m.gueltigAb.slice(0, 4)}`}</td>
                  <td className="pr-6 text-right tabular-nums">{stundenMinuten(m.wochenMinuten100)}</td>
                  <td className="text-right tabular-nums">{`${m.pensumBp / 100} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {verwalten ? <ModellFormular benutzerId={id} heute={heute} /> : modelle.length === 0 && <p className="text-sm text-neutral-500">Noch kein Arbeitszeitmodell.</p>}
      </Karte>
      {badgeVerwalten && (
        <Karte titel="Badge und PIN (Terminal, Tablet)" className="mt-6" aktion={badgeInfo ? <BadgeEntfernen benutzerId={id} /> : undefined}>
          <p className="mb-4 text-sm text-neutral-600">
            {badgeInfo
              ? `Badge zugeteilt am ${badgeInfo.gesetztAm.toLocaleDateString("de-CH", { timeZone: "Europe/Zurich" })}${badgeInfo.gesperrt ? " · zurzeit wegen falscher PIN gesperrt" : ""}. Die Person kann ihre PIN unter «Meine Zeit» ändern.`
              : "Noch kein Badge. Badge an den USB-Leser halten (oder Nummer eintippen) und eine Start-PIN vergeben."}
          </p>
          <BadgeFormular benutzerId={id} vorhanden={!!badgeInfo} />
        </Karte>
      )}
    </Rahmen>
  );
}
