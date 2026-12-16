import type { ReactNode } from "react";
import type { Sitzung } from "@/lib/sitzung";
import { Abmelden } from "./abmelden";
import { Navigation } from "./navigation";

export function Rahmen({ sitzung, children }: { sitzung: Sitzung; children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-[240px_1fr]">
      <aside className="border-r border-neutral-200 p-4">
        <p className="text-lg font-semibold">SIO ERP</p>
        <p className="mb-6 text-sm text-neutral-500">{sitzung.name}</p>
        <Navigation rollen={sitzung.rollen} />
        <Abmelden />
      </aside>
      <main className="p-8">{children}</main>
    </div>
  );
}
