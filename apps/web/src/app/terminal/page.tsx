import type { Metadata } from "next";
import { aktuellesTerminal } from "@/lib/terminal-geraet";
import { Bedienung } from "./bedienung";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "SIO Terminal" };

/** Stempelgerät (Badge-Terminal oder Tablet): ohne persönliche Anmeldung, nur mit eingerichtetem Gerät. */
export default async function Terminal() {
  const t = await aktuellesTerminal();
  if (!t)
    return (
      <main className="grid min-h-screen place-items-center bg-neutral-100 p-8 text-center">
        <div className="karte max-w-md p-8">
          <h1 className="text-xl font-semibold">Gerät nicht eingerichtet</h1>
          <p className="mt-2 text-neutral-600">Dieses Gerät ist nicht oder nicht mehr als Stempelterminal eingerichtet. Der Administrator richtet es unter Verwaltung › Terminals ein.</p>
        </div>
      </main>
    );
  return <Bedienung bezeichnung={t.bezeichnung} tablet={t.art === "tablet"} />;
}
