import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Kennzahl, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { stundenMinuten, tagVon } from "@/module/zeit/berechnung";
import { abschlussVon } from "@/module/zeit/abschluss";
import { modelleVon, saldoBis, zeitraumAuswerten, zustandHeute } from "@/module/zeit/zeit";
import { MonatStatus } from "./abschluss-anzeige";
import { saldobuchungenVon } from "@/module/zeit/ueberstunden";
import { SaldobuchungListe } from "./ueberstunden-anzeige";
import { AuszahlungFormular } from "./ueberstunden-formulare";
import { badgeStatus } from "@/module/zeit/terminal";
import { PinFormular } from "./badge-formulare";
import { Bestaetigen } from "./abschluss-formulare";
import { StempelKnoepfe } from "./formulare";
import { MonatNavigation, MonatTabelle, monatBereich } from "./monat";

export const dynamic = "force-dynamic";

const ZUSTAND = { aus: "Nicht angemeldet", anwesend: "Anwesend", pause: "In der Pause" } as const;

export default async function MeineZeit({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "zeit_eigene", "bearbeiten")) redirect("/");
  const d = db as unknown as Db;
  const jetzt = new Date();
  const heute = tagVon(jetzt);
  const b = monatBereich((await searchParams).monat, heute);
  const [zustand, tage, saldo, modelle] = await Promise.all([
    zustandHeute(d, sitzung.benutzerId, jetzt),
    zeitraumAuswerten(d, sitzung.benutzerId, b.von, b.bis, jetzt),
    saldoBis(d, sitzung.benutzerId, heute, jetzt),
    modelleVon(d, sitzung.benutzerId),
  ]);
  const abschluss = await abschlussVon(d, sitzung.benutzerId, b.monat);
  const badgeInfo = await badgeStatus(d, sitzung.benutzerId, jetzt);
  const buchungen = await saldobuchungenVon(d, sitzung.benutzerId, Number(b.monat.slice(0, 4)));
  const vorbei = b.monat < heute.slice(0, 7);
  const heuteZeile = (await zeitraumAuswerten(d, sitzung.benutzerId, heute, heute, jetzt))[0];

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf titel="Meine Zeit" unter={`${ZUSTAND[zustand]} · ${new Intl.DateTimeFormat("de-CH", { dateStyle: "full", timeZone: "Europe/Zurich" }).format(jetzt)}`} />
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Karte titel="Stempeln" className="lg:col-span-1">
          <StempelKnoepfe zustand={zustand} />
        </Karte>
        <Kennzahl titel="Heute" wert={stundenMinuten(heuteZeile?.ist ?? 0)} unter={heuteZeile?.soll ? `Soll ${stundenMinuten(heuteZeile.soll)}` : "kein Soll heute"} />
        <Kennzahl titel="Gleitzeitsaldo" wert={stundenMinuten(saldo)} unter={modelle.length ? "bis heute, kumuliert" : "noch kein Arbeitszeitmodell erfasst (Personal)"} />
      </div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Monat</h2>
        <div className="flex items-center gap-4">
          <a href={`/zeit/pdf?monat=${b.monat}`} target="_blank" rel="noopener" className="text-sm">PDF</a>
          <MonatNavigation basis="/zeit" b={b} />
        </div>
      </div>
      {vorbei && modelle.length > 0 && (
        <div className="karte mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <span className="font-medium">{`Monatsabschluss ${b.name}`}</span>
            <MonatStatus status={abschluss?.status ?? "offen"} />
            {!abschluss && <span className="text-neutral-500">Bitte prüfen und bestätigen. Danach ist der Monat gesperrt.</span>}
          </div>
          {!abschluss && <Bestaetigen monat={b.monat} />}
        </div>
      )}
      <MonatTabelle tage={tage} heute={heute} />
      <Karte titel={`Überstunden und Saldobuchungen ${b.monat.slice(0, 4)}`} className="mt-6">
        <div className="flex flex-col gap-4">
          {saldo > 0 && <AuszahlungFormular />}
          <SaldobuchungListe liste={buchungen} eigene />
          <p className="text-xs text-neutral-500">Kompensation (freie Tage) beantragen Sie unter «Ferien und Absenzen».</p>
        </div>
      </Karte>
      <p className="mt-3 text-sm text-neutral-500">Vergessene oder falsche Stempelungen korrigiert die Personalabteilung. Fehlt die gesetzliche Mindestpause, wird der Rest automatisch abgezogen.</p>
      {badgeInfo && (
        <Karte titel="PIN für Terminal und Tablet" className="mt-6">
          <PinFormular />
        </Karte>
      )}
    </Rahmen>
  );
}
