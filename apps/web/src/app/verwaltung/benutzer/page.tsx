import type { Db } from "@sio/db";
import { darfRollenZuteilen } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { alleBenutzer } from "@/module/verwaltung/benutzer";
import { KontoFormular, RollenFormular } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Benutzerverwaltung() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfRollenZuteilen(sitzung.rollen)) redirect("/");

  const benutzer = await alleBenutzer(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Benutzer und Rollen</h1>
      <p className="mt-2 text-neutral-600">
        Rollen teilt nur der Administrator zu. Eine Person kann mehrere Rollen haben; die Rechte addieren sich.
        Büro-Mitarbeitende erscheinen hier nach ihrer ersten Anmeldung mit Microsoft 365.
      </p>
      <div className="mt-6 flex flex-col gap-3">
        {benutzer.map((b) => (
          <RollenFormular key={b.id} benutzer={b} />
        ))}
      </div>
      <h2 className="mt-10 text-lg font-semibold">Konto mit Benutzername anlegen (z. B. Montage)</h2>
      <KontoFormular />
    </Rahmen>
  );
}
