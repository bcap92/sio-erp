import type { ReactNode } from "react";

/** Weisse Karte mit Titel; der Grundbaustein jeder Seite. */
export function Karte({ titel, aktion, children, className = "" }: { titel?: string; aktion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`karte ${className}`}>
      {(titel || aktion) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {titel && <h2 className="text-base font-semibold tracking-tight">{titel}</h2>}
          {aktion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Seitenkopf: kleine Rückverweise, grosser Titel, Untertitel, Aktionen rechts. */
export function Seitenkopf({ zurueck, titel, unter, aktionen }: { zurueck?: ReactNode; titel: ReactNode; unter?: ReactNode; aktionen?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {zurueck && <div className="mb-1 text-sm">{zurueck}</div>}
        <h1 className="text-3xl font-semibold">{titel}</h1>
        {unter && <div className="mt-1 text-[15px] text-neutral-500">{unter}</div>}
      </div>
      {aktionen && <div className="flex flex-wrap items-center gap-2">{aktionen}</div>}
    </header>
  );
}

const TOENE = {
  grau: "bg-neutral-100 text-neutral-600",
  blau: "bg-marke-50 text-marke-700",
  gruen: "bg-emerald-50 text-emerald-700",
  orange: "bg-amber-50 text-amber-700",
  rot: "bg-red-50 text-red-700",
  violett: "bg-violet-50 text-violet-700",
} as const;
export type Ton = keyof typeof TOENE;

/** Status als Etikett: Farbe nie allein, immer mit Text. */
export function Etikett({ ton, children }: { ton: Ton; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TOENE[ton]}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
    {children}
  </span>;
}

export const PROJEKT_STATUS_TON: Record<string, Ton> = {
  anfrage: "grau",
  offerte: "blau",
  auftrag: "violett",
  produktion: "orange",
  montage: "orange",
  abgerechnet: "gruen",
  abgeschlossen: "gruen",
  verloren: "rot",
};
export const BELEG_STATUS_TON: Record<string, Ton> = { entwurf: "grau", abgeschlossen: "gruen", storniert: "rot" };

/** Kennzahl-Kachel: eine Zahl, ein Satz darunter. */
export function Kennzahl({ titel, wert, unter }: { titel: string; wert: ReactNode; unter?: ReactNode }) {
  return (
    <div className="karte p-5">
      <div className="text-sm text-neutral-500">{titel}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight">{wert}</div>
      {unter && <div className="mt-1 text-sm text-neutral-500">{unter}</div>}
    </div>
  );
}

/** Feldliste Begriff → Wert in zwei Spalten. */
export function Felder({ zeilen }: { zeilen: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2.5 text-[15px]">
      {zeilen.map(([t, w]) => (
        <div key={t} className="contents">
          <dt className="text-neutral-500">{t}</dt>
          <dd>{w ?? <span className="text-neutral-300">–</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
