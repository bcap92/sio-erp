"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavGruppe {
  titel: string | null;
  eintraege: { href: string | null; text: string }[];
}

export function NavListe({ gruppen }: { gruppen: NavGruppe[] }) {
  const pfad = usePathname();
  const passt = (href: string) => (href === "/" ? pfad === "/" : pfad === href || pfad.startsWith(`${href}/`));
  // Nur der längste passende Eintrag ist aktiv (z. B. /zeit/mitarbeitende nicht zusätzlich /zeit).
  const bester = gruppen
    .flatMap((g) => g.eintraege.map((e) => e.href))
    .filter((h): h is string => h !== null && passt(h))
    .sort((a, b) => b.length - a.length)[0];
  const aktiv = (href: string) => href === bester;
  return (
    <nav aria-label="Hauptnavigation" className="flex flex-col gap-5">
      {gruppen.map((g, i) => (
        <div key={g.titel ?? i} className="flex flex-col gap-0.5">
          {g.titel && <p className="mb-1 px-3 text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">{g.titel}</p>}
          {g.eintraege.map((e) =>
            e.href ? (
              <Link
                key={e.href}
                href={e.href}
                aria-current={aktiv(e.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-[14px] transition ${
                  aktiv(e.href) ? "bg-white font-medium text-marke-700 shadow-sm ring-1 ring-black/5" : "text-neutral-700 hover:bg-black/5"
                }`}
              >
                {e.text}
              </Link>
            ) : (
              <span key={e.text} className="px-3 py-1.5 text-[14px] text-neutral-400" title="folgt in einer späteren Etappe">
                {e.text}
              </span>
            ),
          )}
        </div>
      ))}
    </nav>
  );
}
