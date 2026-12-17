import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageBearbeiten, systemeFuerAnlage } from "@/module/cover/anlage";
import { projektLesen } from "@/module/projekte/projekte";
import { AnlageFormular } from "../../../../cover/anlage-formular";

export const dynamic = "force-dynamic";

export default async function NeueAnlage({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAnlageBearbeiten(sitzung.rollen)) redirect("/");
  const { id } = await params;
  const p = await projektLesen(db as unknown as Db, id);
  if (!p) notFound();
  const systeme = await systemeFuerAnlage(db as unknown as Db);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf zurueck={<Link href={`/projekte/${p.id}`}>‹ {p.bezeichnung}</Link>} titel="Neue COVER-Anlage" unter={<span className="font-mono">{p.nummer}</span>} />
      {systeme.length === 0 ? (
        <p className="text-sm text-neutral-600">
          Noch kein aktives COVER-System. Zuerst unter <Link href="/cover/systeme">COVER-Systeme</Link> eines anlegen.
        </p>
      ) : (
        <AnlageFormular projektId={p.id} systeme={systeme} start={null} />
      )}
    </Rahmen>
  );
}
