import { Navigation } from "@/components/navigation";
import { aktuelleSitzung } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

export default function Startseite() {
  const sitzung = aktuelleSitzung();

  if (!sitzung) {
    return (
      <main className="mx-auto max-w-md p-12">
        <h1 className="text-2xl font-semibold">SIO ERP</h1>
        <p className="mt-4 text-neutral-600">Bitte anmelden. Die Anmeldung wird im nächsten Schritt eingerichtet.</p>
      </main>
    );
  }

  return (
    <div className="grid min-h-screen grid-cols-[240px_1fr]">
      <aside className="border-r border-neutral-200 p-4">
        <p className="mb-6 text-lg font-semibold">SIO ERP</p>
        <Navigation rollen={sitzung.rollen} />
      </aside>
      <main className="p-8">
        <h1 className="text-2xl font-semibold">Übersicht</h1>
        <p className="mt-2 text-neutral-600">Die Module folgen Etappe für Etappe.</p>
      </main>
    </div>
  );
}
