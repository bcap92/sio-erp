import { BEREICH_NAMEN, ROLLEN_NAMEN, darf, sichtbareBereiche, type Rolle } from "@sio/rechte";
import Link from "next/link";

export function Navigation({ rollen }: { rollen: readonly Rolle[] }) {
  const bereiche = sichtbareBereiche(rollen);
  return (
    <nav aria-label="Hauptnavigation" className="flex flex-col gap-1">
      <p className="mb-2 text-xs text-neutral-500">Rolle: {rollen.map((r) => ROLLEN_NAMEN[r]).join(", ")}</p>
      <Link href="/" className="rounded-md px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">
        Übersicht
      </Link>
      {bereiche.map((b) =>
        b === "einstellungen" && darf(rollen, "einstellungen", "bearbeiten") ? (
          <Link key={b} href="/verwaltung/benutzer" className="rounded-md px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">
            Benutzer und Rollen
          </Link>
        ) : (
          <span key={b} className="rounded-md px-3 py-2 text-sm text-neutral-400" title="folgt in einer späteren Etappe">
            {BEREICH_NAMEN[b]}
          </span>
        ),
      )}
    </nav>
  );
}
