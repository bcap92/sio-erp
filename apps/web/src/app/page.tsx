import { formatChf, rappen } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Abmelden } from "@/components/abmelden";
import { Rahmen } from "@/components/rahmen";
import { BELEG_STATUS_TON, Etikett, Karte, Kennzahl, PROJEKT_STATUS_TON, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { BELEG_ART_NAMEN, BELEG_STATUS_NAMEN, belegKennzahlen } from "@/module/belege/belege";
import { heute } from "@/module/material/artikel";
import { meineProjekte, PROJEKT_STATUS_NAMEN, projekteJeStatus } from "@/module/projekte/projekte";

const chf = (r: number) => formatChf(rappen(r));

export const dynamic = "force-dynamic";

export default async function Startseite() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");

  if (sitzung.rollen.length === 0) {
    return (
      <main className="mx-auto mt-24 max-w-md karte">
        <h1 className="text-2xl font-semibold">Noch kein Zugriff</h1>
        <p className="mt-4 text-neutral-600">
          Hallo {sitzung.name}, du bist angemeldet, hast aber noch keine Rolle. Der Administrator muss dir zuerst eine Rolle zuteilen.
        </p>
        <Abmelden />
      </main>
    );
  }

  const d = db as unknown as Db;
  const projekteSehen = darf(sitzung.rollen, "kontakte_projekte", "lesen");
  const preise = darfPreiseSehen(sitzung.rollen) && darf(sitzung.rollen, "belege", "lesen");
  const [jeStatus, meine, kz] = await Promise.all([
    projekteSehen ? projekteJeStatus(d) : null,
    projekteSehen ? meineProjekte(d, sitzung.benutzerId) : [],
    preise ? belegKennzahlen(d, heute()) : null,
  ]);
  const laufend = jeStatus ? jeStatus.auftrag + jeStatus.produktion + jeStatus.montage : 0;
  const stunde = Number(new Intl.DateTimeFormat("de-CH", { hour: "numeric", hour12: false, timeZone: "Europe/Zurich" }).format(new Date()));
  const gruss = stunde < 11 ? "Guten Morgen" : stunde < 18 ? "Guten Tag" : "Guten Abend";
  const vorname = sitzung.name.split(/\s+/)[0];

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel={`${gruss}, ${vorname}`}
        unter={new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" }).format(new Date())}
        aktionen={darf(sitzung.rollen, "kontakte_projekte", "bearbeiten") && <Link href="/projekte/neu" className="rounded-full bg-sio-dunkel px-4 py-1.5 text-sm font-medium text-white no-underline shadow-sm hover:bg-sio-dunkel-hover hover:text-white">Neues Projekt</Link>}
      />

      {(jeStatus || kz) && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {jeStatus && <Kennzahl titel="Anfragen" wert={jeStatus.anfrage} unter="noch ohne Offerte" />}
          {kz && <Kennzahl titel="Offene Offerten" wert={kz.offeneOfferten.anzahl} unter={`CHF ${chf(kz.offeneOfferten.summeRappen)}`} />}
          {jeStatus && <Kennzahl titel="Aufträge in Arbeit" wert={laufend} unter={`${jeStatus.produktion} in Produktion, ${jeStatus.montage} in Montage`} />}
          {kz && <Kennzahl titel="Fakturiert diesen Monat" wert={`CHF ${chf(kz.fakturiertMonat.summeRappen)}`} unter={`${kz.fakturiertMonat.anzahl} Rechnungen`} />}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {projekteSehen && (
          <Karte titel="Meine Projekte" aktion={<Link href="/projekte" className="text-sm no-underline">Alle anzeigen</Link>}>
            {meine.length === 0 ? (
              <p className="text-sm text-neutral-500">Keine laufenden Projekte mit dir als zuständige Person.</p>
            ) : (
              <ul className="-my-1 divide-y divide-linie">
                {meine.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/projekte/${p.id}`} className="block truncate font-medium text-neutral-900 no-underline">{p.bezeichnung}</Link>
                      <div className="truncate text-xs text-neutral-500"><span className="font-mono">{p.nummer}</span> · {[p.endkunde, p.ort].filter(Boolean).join(", ")}</div>
                    </div>
                    <Etikett ton={PROJEKT_STATUS_TON[p.status] ?? "grau"}>{PROJEKT_STATUS_NAMEN[p.status]}</Etikett>
                  </li>
                ))}
              </ul>
            )}
          </Karte>
        )}
        {kz && (
          <Karte titel="Zuletzt bearbeitete Belege" aktion={kz.entwuerfe > 0 && <Etikett ton="grau">{`${kz.entwuerfe} Entwürfe`}</Etikett>}>
            {kz.letzte.length === 0 ? (
              <p className="text-sm text-neutral-500">Noch keine Belege.</p>
            ) : (
              <ul className="-my-1 divide-y divide-linie">
                {kz.letzte.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/belege/${b.id}`} className="block truncate font-medium text-neutral-900 no-underline">{`${BELEG_ART_NAMEN[b.art]} ${b.nummer}`}</Link>
                      <div className="truncate text-xs text-neutral-500">{[b.empfaenger, b.titel].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-medium">{chf(b.totalRappen)}</span>
                      <Etikett ton={BELEG_STATUS_TON[b.status] ?? "grau"}>{BELEG_STATUS_NAMEN[b.status]}</Etikett>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Karte>
        )}
      </div>
    </Rahmen>
  );
}
