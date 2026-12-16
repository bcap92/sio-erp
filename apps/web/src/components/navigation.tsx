import { BEREICH_NAMEN, ROLLEN_NAMEN, darf, sichtbareBereiche, type Bereich, type Rolle } from "@sio/rechte";
import Link from "next/link";

const LINK = "rounded-md px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100";

/** Bereiche, die schon Seiten haben; die übrigen folgen in späteren Etappen. */
function links(rollen: readonly Rolle[], b: Bereich): { href: string; text: string }[] | null {
  if (b === "kontakte_projekte")
    return [
      { href: "/projekte", text: "Projekte" },
      { href: "/kontakte", text: "Kontakte" },
    ];
  if (b === "material") return [{ href: "/material/artikel", text: "Artikelstamm" }];
  if (b === "einstellungen" && darf(rollen, "einstellungen", "bearbeiten"))
    return [
      { href: "/verwaltung/benutzer", text: "Benutzer und Rollen" },
      { href: "/verwaltung/vorgaben", text: "Vorgabewerte" },
      { href: "/verwaltung/einheiten", text: "Einheiten" },
      { href: "/verwaltung/zahlungsempfaenger", text: "Zahlungsempfänger" },
    ];
  return null;
}

export function Navigation({ rollen }: { rollen: readonly Rolle[] }) {
  const bereiche = sichtbareBereiche(rollen);
  return (
    <nav aria-label="Hauptnavigation" className="flex flex-col gap-1">
      <p className="mb-2 text-xs text-neutral-500">Rolle: {rollen.map((r) => ROLLEN_NAMEN[r]).join(", ")}</p>
      <Link href="/" className={LINK}>
        Übersicht
      </Link>
      {bereiche.flatMap((b) => {
        const l = links(rollen, b);
        if (!l)
          return [
            <span key={b} className="rounded-md px-3 py-2 text-sm text-neutral-400" title="folgt in einer späteren Etappe">
              {BEREICH_NAMEN[b]}
            </span>,
          ];
        return l.map((x) => (
          <Link key={x.href} href={x.href} className={LINK}>
            {x.text}
          </Link>
        ));
      })}
    </nav>
  );
}
