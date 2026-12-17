import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { firmenAuswahl } from "@/module/kontakte/kontakte";
import { KontaktFormular } from "../formular";

export const dynamic = "force-dynamic";

export default async function NeuerKontakt({ searchParams }: { searchParams: Promise<{ art?: string; firma?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "bearbeiten")) redirect("/kontakte");
  const { art, firma } = await searchParams;
  const person = art === "person";
  const firmen = person ? await firmenAuswahl(db as unknown as Db) : [];

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="mb-6 text-2xl font-semibold">{person ? "Neue Person" : "Neue Firma"}</h1>
      <KontaktFormular
        werte={{ art: person ? "person" : "firma", firmaId: person ? (firma ?? null) : null, ...(darfPreiseSehen(sitzung.rollen) ? { rabatt: "", zahlungsfrist: "" } : {}) }}
        firmen={firmen}
      />
    </Rahmen>
  );
}
