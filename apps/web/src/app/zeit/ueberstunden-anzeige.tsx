import { Etikett } from "@/components/ui";
import { stundenMinuten } from "@/module/zeit/berechnung";
import { datumKurz, STATUS_TEXT, STATUS_TON } from "./absenz-anzeige";
import { SaldobuchungAktion } from "./ueberstunden-formulare";

export const KORREKTUR_TEXT = { auszahlung: "Auszahlung", korrektur: "Korrektur" } as const;

type Zeile = { id: string; benutzerId: string; art: "auszahlung" | "korrektur"; tag: string; minuten: number; grund: string; status: keyof typeof STATUS_TEXT; entscheidGrund: string | null };

export function SaldobuchungListe({ liste, eigene, storno }: { liste: Zeile[]; eigene?: boolean; storno?: boolean }) {
  if (liste.length === 0) return <p className="text-sm text-neutral-500">Keine Saldobuchungen in diesem Jahr.</p>;
  return (
    <table className="w-full text-sm">
      <thead><tr><th className="py-2 pr-3">Datum</th><th className="pr-3">Art</th><th className="pr-3 text-right">Stunden</th><th className="pr-3">Status</th><th className="pr-3">Grund</th><th></th></tr></thead>
      <tbody>
        {liste.map((k) => (
          <tr key={k.id} className={k.status === "zurueckgezogen" || k.status === "storniert" ? "text-neutral-400" : ""}>
            <td className="py-2 pr-3 whitespace-nowrap">{datumKurz(k.tag)}</td>
            <td className="pr-3">{KORREKTUR_TEXT[k.art]}</td>
            <td className={`pr-3 text-right tabular-nums ${k.minuten < 0 ? "text-red-700" : ""}`}>{stundenMinuten(k.minuten)}</td>
            <td className="pr-3"><Etikett ton={STATUS_TON[k.status]}>{STATUS_TEXT[k.status]}</Etikett></td>
            <td className="pr-3 text-neutral-600">{[k.grund, k.entscheidGrund].filter(Boolean).join(" · ")}</td>
            <td>
              {eigene && k.status === "beantragt" && <SaldobuchungAktion id={k.id} benutzerId={k.benutzerId} art="zurueck" />}
              {storno && k.status === "bewilligt" && <SaldobuchungAktion id={k.id} benutzerId={k.benutzerId} art="storno" />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
