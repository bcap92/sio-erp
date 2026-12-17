import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { absenzenVon, ferienkonto } from "@/module/zeit/absenzen";
import { ABSENZ_ARTEN, tagVon } from "@/module/zeit/berechnung";
import { AbsenzFormular } from "../absenz-formulare";
import { AbsenzListe, FerienKennzahlen } from "../absenz-anzeige";

export const dynamic = "force-dynamic";

export default async function MeineAbsenzen({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "zeit_eigene", "bearbeiten")) redirect("/");
  const d = db as unknown as Db;
  const heute = tagVon(new Date());
  const j = (await searchParams).jahr;
  const jahr = j && /^\d{4}$/.test(j) ? Number(j) : Number(heute.slice(0, 4));
  const [konto, liste] = await Promise.all([ferienkonto(d, sitzung.benutzerId, jahr), absenzenVon(d, sitzung.benutzerId, jahr)]);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Ferien und Absenzen"
        unter="Anträge gibt die Geschäftsleitung oder die Personalabteilung frei. Bewilligte Absenzen schreiben das Tagessoll gut; Kompensation geht zulasten der Gleitzeit."
        aktionen={
          <div className="flex items-center gap-3 text-sm">
            <Link href={`/zeit/absenzen?jahr=${jahr - 1}`} aria-label="Vorjahr">‹</Link>
            <span className="font-medium">{jahr}</span>
            <Link href={`/zeit/absenzen?jahr=${jahr + 1}`} aria-label="Folgejahr">›</Link>
          </div>
        }
      />
      <FerienKennzahlen k={konto} />
      <Karte titel="Antrag stellen" className="mb-6">
        <AbsenzFormular heute={heute} arten={ABSENZ_ARTEN} />
      </Karte>
      <AbsenzListe liste={liste} eigene />
    </Rahmen>
  );
}
