import { AUSWAHL_KATEGORIEN } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { auswahlListe } from "@/module/cover/auswahl";
import { darfProduktstammBearbeiten } from "@/module/cover/produktstamm";
import { Eintrag, NeuerEintrag } from "./formular";

export const dynamic = "force-dynamic";

export default async function CoverAuswahl() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const bearbeiten = darfProduktstammBearbeiten(sitzung.rollen);
  const liste = await auswahlListe(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="COVER-Auswahllisten"
        unter="Werte, die AVOR bei der Ausführung einer COVER-Anlage wählt. Die Listen pflegt SIO selbst; nicht mehr verwendete Einträge auf inaktiv setzen (bestehende Anlagen behalten sie)."
      />
      {AUSWAHL_KATEGORIEN.map((k) => {
        const eintraege = liste.filter((e) => e.kategorie === k.kategorie);
        return (
          <Karte key={k.kategorie} titel={k.name} className="mb-4">
            <div data-liste={k.kategorie} className="flex flex-col gap-2">
              <p className="text-sm text-neutral-600">{`${k.beschreibung}. ${k.artikel ? "Jeder Eintrag ist ein Artikel (Artikelnummer aus dem Artikelstamm). " : ""}In Ci40: «${k.ci40}».`}</p>
              {eintraege.length === 0 && <p className="text-sm text-neutral-500">Noch keine Einträge.</p>}
              {bearbeiten ? (
                eintraege.map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center gap-2">
                    <Eintrag e={e} mitArtikel={k.artikel} />
                    {k.kategorie === "verschluss" && <Link href={`/cover/auswahl/verschluss/${e.id}`} className="text-sm" data-verschluss-link>{`Bearbeitungen (${e.bearbeitungen.length})`}</Link>}
                  </div>
                ))
              ) : (
                <ul className="text-sm">
                  {eintraege.map((e) => <li key={e.id} className={e.aktiv ? "" : "text-neutral-400"}>{`${e.bezeichnung}${e.standard ? " (Standard)" : ""}${e.wasserschlitze ? " (Wasserschlitze)" : ""}${e.artikel ? ` · ${e.artikel.nummer} ${e.artikel.bezeichnung}` : ""}${e.aktiv ? "" : " (inaktiv)"}`}{k.kategorie === "verschluss" && <> · <Link href={`/cover/auswahl/verschluss/${e.id}`}>{`Bearbeitungen (${e.bearbeitungen.length})`}</Link></>}</li>)}
                </ul>
              )}
              {bearbeiten && <NeuerEintrag kategorie={k.kategorie} mitArtikel={k.artikel} />}
            </div>
          </Karte>
        );
      })}
    </Rahmen>
  );
}
