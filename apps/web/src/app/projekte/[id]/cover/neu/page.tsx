import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { anlageRegeln, darfAnlageBearbeiten, glasRegeln, systemeFuerAnlage } from "@/module/cover/anlage";
import { auswahlFuerAnlage } from "@/module/cover/auswahl";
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
  const [systeme, r, auswahl, gr] = await Promise.all([
    systemeFuerAnlage(db as unknown as Db),
    anlageRegeln(db as unknown as Db),
    auswahlFuerAnlage(db as unknown as Db, null),
    glasRegeln(db as unknown as Db),
  ]);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf zurueck={<Link href={`/projekte/${p.id}`}>‹ {p.bezeichnung}</Link>} titel="Neue COVER-Anlage" unter={<span className="font-mono">{p.nummer}</span>} />
      {!r.ok ? (
        <p className="text-sm text-neutral-600">
          {`Vorgabewert «${r.fehlt}» fehlt.`} Der Administrator spielt ihn unter <Link href="/verwaltung/vorgaben">Vorgabewerte</Link> ein.
        </p>
      ) : systeme.length === 0 ? (
        <p className="text-sm text-neutral-600">
          Noch kein aktives COVER-System. Zuerst unter <Link href="/cover/systeme">COVER-Systeme</Link> eines anlegen.
        </p>
      ) : (
        <AnlageFormular projektId={p.id} systeme={systeme} start={null} regeln={r.regeln} auswahl={auswahl} glasRegeln={gr.ok ? gr.regeln : null} />
      )}
    </Rahmen>
  );
}
