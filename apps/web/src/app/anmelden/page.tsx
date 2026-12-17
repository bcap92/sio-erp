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
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-marke-600 text-lg font-bold text-white shadow-md">SIO</div>
          <h1 className="text-2xl font-semibold">Anmelden bei SIO ERP</h1>
        </div>
        <div className="karte">
          <AnmeldeFormular microsoft={microsoftAktiv} />
        </div>
      </div>
    </main>
  );
}
