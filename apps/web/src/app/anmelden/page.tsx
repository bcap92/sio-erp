import { redirect } from "next/navigation";
import { microsoftAktiv } from "@/lib/auth";
import { aktuelleSitzung } from "@/lib/sitzung";
import { AnmeldeFormular } from "./formular";

export const dynamic = "force-dynamic";

export default async function Anmelden() {
  if (await aktuelleSitzung()) redirect("/");
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sio-logo.svg" alt="SIO" className="mb-6 h-12 w-auto" />
          <h1 className="text-2xl font-semibold">Anmelden bei SIO ERP</h1>
        </div>
        <div className="karte">
          <AnmeldeFormular microsoft={microsoftAktiv} />
        </div>
      </div>
    </main>
  );
}
