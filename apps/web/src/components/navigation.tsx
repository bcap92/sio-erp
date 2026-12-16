import { BEREICH_NAMEN, ROLLEN_NAMEN, sichtbareBereiche, type Rolle } from "@sio/rechte";

export function Navigation({ rollen }: { rollen: readonly Rolle[] }) {
  const bereiche = sichtbareBereiche(rollen);
  return (
    <nav aria-label="Hauptnavigation" className="flex flex-col gap-1">
      <p className="mb-2 text-xs text-neutral-500">
        Rolle: {rollen.map((r) => ROLLEN_NAMEN[r]).join(", ")}
      </p>
      {bereiche.map((b) => (
        <span key={b} className="rounded-md px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">
          {BEREICH_NAMEN[b]}
        </span>
      ))}
    </nav>
  );
}
