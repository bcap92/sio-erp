import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { kontakteAuswahl } from "@/module/kontakte/kontakte";
import { mitarbeitendeAuswahl } from "@/module/verwaltung/benutzer";
import { ProjektFormular } from "../formular";

export const dynamic = "force-dynamic";

export default async function NeuesProjekt({ searchParams }: { searchParams: Promise<{ endkunde?: string; besteller?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "bearbeiten")) redirect("/projekte");
  const { endkunde = "", besteller = "" } = await searchParams;
  const [kontakte, fachpartner, mitarbeitende] = await Promise.all([
    kontakteAuswahl(db as unknown as Db),
    kontakteAuswahl(db as unknown as Db, "fachpartner"),
    mitarbeitendeAuswahl(db as unknown as Db),
  ]);
  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="mb-2 text-2xl font-semibold">Neues Projekt</h1>
      <p className="mb-6 text-neutral-600">Die Projektnummer wird beim Speichern vergeben. Fehlt ein Kontakt, zuerst unter Kontakte erfassen.</p>
      <ProjektFormular
        start={{ rolle_endkunde: endkunde, rolle_besteller: besteller, verantwortlichId: sitzung.benutzerId }}
        kontakte={kontakte}
        fachpartner={fachpartner}
        mitarbeitende={mitarbeitende}
      />
    </Rahmen>
  );
}
