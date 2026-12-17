import { Etikett, Kennzahl, type Ton } from "@/components/ui";
import type { Ferienkonto } from "@/module/zeit/absenzen";
import { ABSENZ_TEXT, tageText, type AbsenzArt } from "@/module/zeit/berechnung";
import { AbsenzStorno, Zurueckziehen } from "./absenz-formulare";

export const STATUS_TEXT = { beantragt: "beantragt", bewilligt: "bewilligt", abgelehnt: "abgelehnt", zurueckgezogen: "zurückgezogen", storniert: "storniert" } as const;
export const STATUS_TON: Record<keyof typeof STATUS_TEXT, Ton> = { beantragt: "orange", bewilligt: "gruen", abgelehnt: "rot", zurueckgezogen: "grau", storniert: "grau" };

export function datumKurz(d: string) {
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
}

export function zeitraumText(a: { von: string; bis: string; halbtag: boolean }) {
  if (a.von === a.bis) return `${datumKurz(a.von)}${a.halbtag ? " (halber Tag)" : ""}`;
  return `${datumKurz(a.von)} – ${datumKurz(a.bis)}`;
}

export function FerienKennzahlen({ k }: { k: Ferienkonto }) {
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <Kennzahl titel={`Ferien ${k.jahr}`} wert={k.anspruch === null ? "–" : `${tageText(k.anspruch + k.uebertrag)} Tage`} unter={k.anspruch === null ? "Anspruch noch nicht erfasst (Personal)" : `Anspruch ${tageText(k.anspruch)}, Übertrag Vorjahr ${tageText(k.uebertrag)}`} />
      <Kennzahl titel="Bewilligt" wert={`${tageText(k.bewilligt)} Tage`} unter={k.beantragt ? `dazu ${tageText(k.beantragt)} Tage beantragt` : "keine offenen Anträge"} />
      <Kennzahl titel="Rest" wert={`${tageText(k.rest)} Tage`} unter="nach bewilligten Ferien" />
    </div>
  );
}

type Zeile = { id: string; benutzerId: string; art: AbsenzArt; von: string; bis: string; halbtag: boolean; bemerkung: string | null; status: keyof typeof STATUS_TEXT; grund: string | null };

export function AbsenzListe({ liste, eigene, storno }: { liste: Zeile[]; eigene?: boolean; storno?: boolean }) {
  return (
    <div className="karte overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead><tr><th className="py-3 pr-3 pl-5">Zeitraum</th><th className="pr-3">Art</th><th className="pr-3">Status</th><th className="pr-3">Bemerkung</th><th className="pr-5"></th></tr></thead>
        <tbody>
          {liste.map((a) => (
            <tr key={a.id} className={a.status === "zurueckgezogen" || a.status === "storniert" ? "text-neutral-400" : ""}>
              <td className="py-3 pr-3 pl-5 whitespace-nowrap">{zeitraumText(a)}</td>
              <td className="pr-3 font-medium">{ABSENZ_TEXT[a.art]}</td>
              <td className="pr-3"><Etikett ton={STATUS_TON[a.status]}>{STATUS_TEXT[a.status]}</Etikett></td>
              <td className="pr-3 text-neutral-600">{[a.bemerkung, a.grund].filter(Boolean).join(" · ")}</td>
              <td className="pr-5">
                {eigene && a.status === "beantragt" && <Zurueckziehen id={a.id} />}
                {storno && a.status === "bewilligt" && <AbsenzStorno id={a.id} benutzerId={a.benutzerId} />}
              </td>
            </tr>
          ))}
          {liste.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Keine Absenzen in diesem Jahr.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
