import { ROLLEN_NAMEN } from "@sio/rechte";
import type { ReactNode } from "react";
import type { Sitzung } from "@/lib/sitzung";
import { Abmelden } from "./abmelden";
import { Navigation } from "./navigation";

/** breit: volle Breite für Arbeitsmasken (COVER-Innovator), sonst Inhalt mittig bis 6xl. */
export function Rahmen({ sitzung, children, breit = false }: { sitzung: Sitzung; children: ReactNode; breit?: boolean }) {
  const initialen = sitzung.name
    .split(/\s+/)
    .map((t) => t[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="grid min-h-screen grid-cols-[248px_1fr]">
      <aside className="sticky top-0 flex h-screen flex-col border-r border-linie bg-neutral-100/70 px-3 py-5 backdrop-blur-xl">
        <div className="mb-6 flex items-end gap-2 px-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sio-logo.svg" alt="SIO" className="h-6 w-auto" />
          <span className="text-[13px] font-medium tracking-wide text-neutral-500">ERP</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <Navigation rollen={sitzung.rollen} />
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-neutral-300 text-xs font-semibold text-neutral-700">{initialen}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{sitzung.name}</div>
            <div className="truncate text-xs text-neutral-500">{sitzung.rollen.map((r) => ROLLEN_NAMEN[r]).join(", ")}</div>
          </div>
          <Abmelden />
        </div>
      </aside>
      <main className={breit ? "min-w-0 px-6 py-6" : "min-w-0 px-10 py-8"}>
        <div className={breit ? "mx-auto max-w-[1800px]" : "mx-auto max-w-6xl"}>{children}</div>
      </main>
    </div>
  );
}
