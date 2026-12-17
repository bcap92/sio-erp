import Link from "next/link";
import { Etikett } from "@/components/ui";
import { ABSENZ_TEXT, STEMPEL_TEXT, stundenMinuten, uhrzeit, wochentag } from "@/module/zeit/berechnung";
import type { TagZeile } from "@/module/zeit/zeit";
import { StornoFormular } from "./formulare";

const WT = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Monat aus «JJJJ-MM» (sonst aktueller Monat): erster und letzter Tag, Vor- und Folgemonat. */
export function monatBereich(monat: string | undefined, heute: string) {
  const m = monat && /^\d{4}-\d{2}$/.test(monat) ? monat : heute.slice(0, 7);
  const [j, mm] = m.split("-").map(Number) as [number, number];
  const letzter = new Date(Date.UTC(j, mm, 0)).getUTCDate();
  const vor = new Date(Date.UTC(j, mm - 2, 1)).toISOString().slice(0, 7);
  const nach = new Date(Date.UTC(j, mm, 1)).toISOString().slice(0, 7);
  const name = new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(j, mm - 1, 1)));
  return { monat: m, von: `${m}-01`, bis: `${m}-${String(letzter).padStart(2, "0")}`, vor, nach, name };
}

export function MonatNavigation({ basis, b }: { basis: string; b: ReturnType<typeof monatBereich> }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <Link href={`${basis}?monat=${b.vor}`} aria-label="Vormonat">‹</Link>
      <span className="min-w-36 text-center font-medium">{b.name}</span>
      <Link href={`${basis}?monat=${b.nach}`} aria-label="Folgemonat">›</Link>
    </div>
  );
}

export function MonatTabelle({ tage, heute, storno }: { tage: TagZeile[]; heute: string; storno?: { benutzerId: string } }) {
  const summe = tage.reduce((s, t) => ({ soll: s.soll + t.soll, ist: s.ist + t.ist, saldo: s.saldo + t.saldo }), { soll: 0, ist: 0, saldo: 0 });
  return (
    <div className="karte overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="py-3 pr-3 pl-5">Tag</th>
            <th className="pr-3">Stempelungen</th>
            <th className="pr-3 text-right">Soll</th>
            <th className="pr-3 text-right">Ist</th>
            <th className="pr-5 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {tage.map((t) => {
            const we = wochentag(t.tag) > 5;
            const zukunft = t.tag > heute;
            return (
              <tr key={t.tag} className={we || zukunft ? "text-neutral-400" : ""}>
                <td className="py-2.5 pr-3 pl-5 whitespace-nowrap">
                  <span className={t.tag === heute ? "font-semibold text-neutral-900" : ""}>{`${WT[wochentag(t.tag)]} ${t.tag.slice(8, 10)}.${t.tag.slice(5, 7)}.`}</span>
                  {t.feiertag && <span className="ml-2"><Etikett ton="violett">{t.feiertag}</Etikett></span>}
                  {t.absenz && (
                    <span className="ml-2">
                      <Etikett ton={t.absenz.status === "bewilligt" ? "gruen" : "orange"}>
                        {`${ABSENZ_TEXT[t.absenz.art]}${t.absenz.halbtag ? " ½" : ""}${t.absenz.status === "beantragt" ? " (beantragt)" : ""}`}
                      </Etikett>
                    </span>
                  )}
                </td>
                <td className="pr-3">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {t.stempel.map((s) => (
                      <span key={s.id} className={`inline-flex items-center gap-1.5 ${s.storniert ? "text-neutral-400 line-through" : ""}`} title={s.grund ?? undefined}>
                        <span className="tabular-nums">{uhrzeit(s.zeitpunkt)}</span>
                        <span className="text-neutral-500">{STEMPEL_TEXT[s.art]}</span>
                        {s.quelle === "nachtrag" && <Etikett ton="blau">Nachtrag</Etikett>}
                        {storno && !s.storniert && <StornoFormular id={s.id} benutzerId={storno.benutzerId} />}
                      </span>
                    ))}
                  </div>
                  {t.korrekturen.map((k, i) => (
                    <div key={i} className="mt-1">
                      <Etikett ton={k.status === "bewilligt" ? "blau" : "orange"}>{`${k.art === "auszahlung" ? "Auszahlung" : "Korrektur"} ${stundenMinuten(k.minuten)}${k.status === "beantragt" ? " (beantragt)" : ""}`}</Etikett>
                    </div>
                  ))}
                  {t.pauseAbzug > 0 && <div className="mt-1 text-xs text-neutral-500">{`Mindestpause: ${t.pauseAbzug} Min. abgezogen`}</div>}
                  {t.fehler.map((f) => <div key={f} className="mt-1"><Etikett ton="orange">{f}</Etikett></div>)}
                </td>
                <td className="pr-3 text-right tabular-nums">{t.soll ? stundenMinuten(t.soll) : ""}</td>
                <td className="pr-3 text-right tabular-nums">{t.ist ? stundenMinuten(t.ist) : ""}</td>
                <td className={`pr-5 text-right tabular-nums ${t.saldo < 0 ? "text-red-700" : ""}`}>{t.soll || t.ist ? stundenMinuten(t.saldo) : ""}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-linie font-semibold">
            <td colSpan={2} className="py-3 pr-3 pl-5">Monat</td>
            <td className="pr-3 text-right tabular-nums">{stundenMinuten(summe.soll)}</td>
            <td className="pr-3 text-right tabular-nums">{stundenMinuten(summe.ist)}</td>
            <td className={`pr-5 text-right tabular-nums ${summe.saldo < 0 ? "text-red-700" : ""}`}>{stundenMinuten(summe.saldo)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
