import { Etikett, type Ton } from "@/components/ui";
import { ABSENZ_TEXT, tageText, type AbsenzArt } from "@/module/zeit/berechnung";

export const MONAT_STATUS: Record<"offen" | "bestaetigt" | "freigegeben", [Ton, string]> = {
  offen: ["grau", "offen"],
  bestaetigt: ["orange", "bestätigt"],
  freigegeben: ["gruen", "freigegeben"],
};

export function MonatStatus({ status }: { status: keyof typeof MONAT_STATUS }) {
  return <Etikett ton={MONAT_STATUS[status][0]}>{MONAT_STATUS[status][1]}</Etikett>;
}

export function absenzTageText(t: Record<string, number>): string {
  return Object.entries(t)
    .map(([art, z]) => `${ABSENZ_TEXT[art as AbsenzArt] ?? art} ${tageText(z)}`)
    .join(", ");
}
