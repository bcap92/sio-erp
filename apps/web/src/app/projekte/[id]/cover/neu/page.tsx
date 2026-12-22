import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { anlagenZuProjekt, anlageRegeln, darfAnlageBearbeiten, glasRegeln, systemeFuerAnlage } from "@/module/cover/anlage";
import { auswahlFuerAnlage } from "@/module/cover/auswahl";
import { projektLesen } from "@/module/projekte/projekte";
import { AnlageFormular } from "../../../../cover/anlage-formular";
import { CoverMaske } from "../../../../cover/maske";

export const dynamic = "force-dynamic";

export default async function NeueAnlage({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAnlageBearbeiten(sitzung.rollen)) redirect("/");
  const { id } = await params;
  const p = await projektLesen(db as unknown as Db, id);
  if (!p) notFound();
  const [systeme, r, auswahl, gr, anlagen] = await Promise.all([
    systemeFuerAnlage(db as unknown as Db),
    anlageRegeln(db as unknown as Db),
    auswahlFuerAnlage(db as unknown as Db, null),
    glasRegeln(db as unknown as Db),
    anlagenZuProjekt(db as unknown as Db, id),
  ]);
  return (
    <Rahmen sitzung={sitzung} breit>
      <CoverMaske projekt={{ id: p.id, nummer: p.nummer, bezeichnung: p.bezeichnung }} anlagen={anlagen.map((a) => ({ id: a.id, bezeichnung: a.bezeichnung, kurztext: a.kurztext }))} aktiv={null} bereich="konfiguration" neuErlaubt bereiche={false}>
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
      </CoverMaske>
    </Rahmen>
  );
}
