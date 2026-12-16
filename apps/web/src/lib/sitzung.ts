import { istRolle, type Rolle } from "@sio/rechte";

export interface Sitzung {
  name: string;
  rollen: Rolle[];
}

/**
 * Übergangslösung bis zur Anmeldung (Entra ID für das Büro, Badge + PIN, Montage-Login).
 * Liefert nur in der lokalen Entwicklung eine Sitzung; in der Produktion immer null,
 * damit ohne echte Anmeldung niemand Zugriff erhält.
 */
export function aktuelleSitzung(): Sitzung | null {
  if (process.env.NODE_ENV === "production") return null;
  const rollen = (process.env.SIO_DEV_ROLLEN ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(istRolle);
  if (rollen.length === 0) return null;
  return { name: "Entwicklung", rollen };
}
