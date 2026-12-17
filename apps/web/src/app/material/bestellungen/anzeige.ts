import type { Ton } from "@/components/ui";

export const BESTELL_STATUS_TON: Record<"entwurf" | "bestellt" | "erledigt" | "storniert", Ton> = { entwurf: "grau", bestellt: "blau", erledigt: "gruen", storniert: "rot" };

export function datumKurz(iso: string): string {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
}
