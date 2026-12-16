import { redirect } from "next/navigation";
import { microsoftAktiv } from "@/lib/auth";
import { aktuelleSitzung } from "@/lib/sitzung";
import { AnmeldeFormular } from "./formular";

export const dynamic = "force-dynamic";

export default async function Anmelden() {
  if (await aktuelleSitzung()) redirect("/");
  return (
    <main className="mx-auto max-w-sm p-12">
      <h1 className="text-2xl font-semibold">SIO ERP</h1>
      <AnmeldeFormular microsoft={microsoftAktiv} />
    </main>
  );
}
