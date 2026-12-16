import { redirect } from "next/navigation";
import { Abmelden } from "@/components/abmelden";
import { Rahmen } from "@/components/rahmen";
import { aktuelleSitzung } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

export default async function Startseite() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");

  if (sitzung.rollen.length === 0) {
    return (
      <main className="mx-auto max-w-md p-12">
        <h1 className="text-2xl font-semibold">Noch kein Zugriff</h1>
        <p className="mt-4 text-neutral-600">
          Hallo {sitzung.name}, du bist angemeldet, hast aber noch keine Rolle. Der Administrator muss dir zuerst eine Rolle zuteilen.
        </p>
        <Abmelden />
      </main>
    );
  }

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Übersicht</h1>
      <p className="mt-2 text-neutral-600">Die Module folgen Etappe für Etappe.</p>
    </Rahmen>
  );
}
