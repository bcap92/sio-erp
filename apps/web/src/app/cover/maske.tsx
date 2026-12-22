import Link from "next/link";
import type { ReactNode } from "react";

/** Bereiche der COVER-Maske, wie die Arbeitsbereiche im Ci40-Hauptfenster (Auftrag/Layout, Preise, Einkauf, Produktion). */
export const COVER_BEREICHE = [
  { bereich: "konfiguration", text: "Konfiguration 3D" },
  { bereich: "bearbeitungen", text: "Zuschnitt und Bearbeitungen" },
  { bereich: "preise", text: "Preise" },
  { bereich: "einkauf", text: "Einkauf" },
  { bereich: "fertigung", text: "Fertigung" },
] as const;
export type CoverBereich = (typeof COVER_BEREICHE)[number]["bereich"];

export function coverBereich(wert: string | string[] | undefined): CoverBereich {
  return COVER_BEREICHE.find((b) => b.bereich === wert)?.bereich ?? "konfiguration";
}

const KNOPF = "rounded-full border border-linie bg-white px-3 py-1 text-xs font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50";

/**
 * Eine Maske für den ganzen COVER-Auftrag (wie Ci40): links der Auftrag mit seinen Anlagen, oben die Bereiche von der
 * 3D-Konfiguration bis Einkauf und Fertigung, darunter der Bereich der gewählten Anlage. Wechsel von Anlage oder
 * Bereich behält den jeweils anderen.
 */
export function CoverMaske({
  projekt,
  anlagen,
  aktiv,
  bereich,
  neuErlaubt,
  bereiche = true,
  children,
}: {
  projekt: { id: string; nummer: string; bezeichnung: string };
  anlagen: { id: string; bezeichnung: string; kurztext: string }[];
  /** gewählte Anlage; null = neue Anlage */
  aktiv: string | null;
  bereich: CoverBereich;
  neuErlaubt: boolean;
  /** Bereichsreiter zeigen (bei neuer Anlage nur Konfiguration) */
  bereiche?: boolean;
  children: ReactNode;
}) {
  const aktuell = anlagen.find((a) => a.id === aktiv);
  return (
    <div className="grid gap-5 lg:grid-cols-[230px_1fr]" data-cover-maske>
      <aside className="flex flex-col gap-3">
        <div>
          <Link href={`/projekte/${projekt.id}`} className="text-sm no-underline">‹ Projekt</Link>
          <div className="mt-1 font-mono text-xs text-neutral-500">{projekt.nummer}</div>
          <div className="font-semibold leading-tight">{projekt.bezeichnung}</div>
        </div>
        <nav className="karte flex flex-col gap-0.5 p-2" aria-label="Anlagen">
          <div className="px-2 pb-1 text-xs font-medium tracking-wide text-neutral-500 uppercase">Anlagen</div>
          {anlagen.map((a, i) => (
            <Link
              key={a.id}
              href={`/projekte/${projekt.id}/cover/${a.id}?bereich=${bereich}`}
              aria-current={a.id === aktiv ? "page" : undefined}
              className={`rounded-md px-2 py-1.5 text-sm no-underline ${a.id === aktiv ? "bg-blue-100 font-medium text-neutral-900" : "text-neutral-800 hover:bg-neutral-100"}`}
            >
              <span className="mr-1 text-neutral-400 tabular-nums">{i + 1}</span> {a.bezeichnung}
              <span className="block truncate text-xs text-neutral-500">{a.kurztext}</span>
            </Link>
          ))}
          {anlagen.length === 0 && <p className="px-2 py-1 text-sm text-neutral-500">Noch keine Anlage.</p>}
          {neuErlaubt && (
            <Link
              href={`/projekte/${projekt.id}/cover/neu`}
              aria-current={aktiv === null ? "page" : undefined}
              className={`mt-1 rounded-md px-2 py-1.5 text-sm font-medium no-underline ${aktiv === null ? "bg-blue-100" : "hover:bg-neutral-100"}`}
            >
              + Neue Anlage
            </Link>
          )}
        </nav>
        {anlagen.length > 0 && (
          <div className="karte flex flex-col gap-2 p-3 text-sm">
            <div className="text-xs font-medium tracking-wide text-neutral-500 uppercase">Ganzer Auftrag</div>
            <a href={`/projekte/${projekt.id}/cover/emmegi`} className={KNOPF}>Emmegi-Job (alle Anlagen)</a>
            <a href={`/projekte/${projekt.id}/cover/klebeanlage?zip=1`} className={KNOPF}>Glas-XML und Montagebilder</a>
          </div>
        )}
      </aside>
      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{aktuell?.bezeichnung ?? "Neue COVER-Anlage"}</h1>
          {aktuell && <span className="text-sm text-neutral-600">{aktuell.kurztext}</span>}
        </div>
        {bereiche && aktuell && (
          <nav className="mb-5 flex flex-wrap gap-1 rounded-xl bg-neutral-100 p-1" aria-label="Bereiche">
            {COVER_BEREICHE.map((b) => (
              <Link
                key={b.bereich}
                href={`/projekte/${projekt.id}/cover/${aktuell.id}?bereich=${b.bereich}`}
                aria-current={b.bereich === bereich ? "page" : undefined}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium no-underline ${b.bereich === bereich ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600 hover:text-neutral-900"}`}
              >
                {b.text}
              </Link>
            ))}
          </nav>
        )}
        {children}
      </section>
    </div>
  );
}
