import { darf, istRolle, type Rolle } from "./matrix";

/**
 * Rollenzuteilung (Entscheid Burak, 16.12.2026):
 * - Rollen teilt nur der Administrator zu.
 * - Eine Person kann mehrere Rollen haben; ihre Rechte addieren sich.
 * - Es muss immer mindestens ein Administrator bleiben.
 */

export interface Person {
  id: string;
  rollen: readonly Rolle[];
}

export type ZuteilungsErgebnis =
  | { ok: true; rollen: Rolle[] }
  | { ok: false; grund: "keine_berechtigung" | "unbekannte_rolle" | "letzter_administrator" };

export function darfRollenZuteilen(rollen: readonly Rolle[]): boolean {
  return darf(rollen, "einstellungen", "bearbeiten");
}

/**
 * Prüft eine Rollenzuteilung und liefert die bereinigte Rollenliste (ohne Doppelte, feste Reihenfolge).
 * @param ausfuehrend Person, die zuteilt
 * @param ziel Person, deren Rollen gesetzt werden (kann dieselbe sein)
 * @param neueRollen alle Rollen, die das Ziel danach haben soll (leer = keine Rolle, kein Zugriff)
 * @param alle alle Personen, um den letzten Administrator zu schützen
 */
export function rollenZuteilen(
  ausfuehrend: Person,
  ziel: Person,
  neueRollen: readonly string[],
  alle: readonly Person[],
): ZuteilungsErgebnis {
  if (!darfRollenZuteilen(ausfuehrend.rollen)) return { ok: false, grund: "keine_berechtigung" };
  if (!neueRollen.every(istRolle)) return { ok: false, grund: "unbekannte_rolle" };

  const rollen = [...new Set(neueRollen as Rolle[])];

  const verliertAdmin = ziel.rollen.includes("administrator") && !rollen.includes("administrator");
  if (verliertAdmin) {
    const andereAdmins = alle.filter((p) => p.id !== ziel.id && p.rollen.includes("administrator"));
    if (andereAdmins.length === 0) return { ok: false, grund: "letzter_administrator" };
  }

  return { ok: true, rollen };
}
