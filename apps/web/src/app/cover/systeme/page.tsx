import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfProduktstammBearbeiten, systeme, teileDerArt } from "@/module/cover/produktstamm";
import { Ci40Formular, SystemFormular } from "./formular";
import { CI40_TEILE } from "@sio/cover";

export const dynamic = "force-dynamic";

export default async function CoverSysteme() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const bearbeiten = darfProduktstammBearbeiten(sitzung.rollen);
  const d = db as unknown as Db;
  const [liste, glasleisten, laufprofile, glastypen] = await Promise.all([systeme(d), teileDerArt(d, "glasleiste"), teileDerArt(d, "laufprofil"), teileDerArt(d, "glastyp")]);
  const teil = (t: { artikelId: string; nummer: string; bezeichnung: string }) => <Link href={`/material/artikel/${t.artikelId}`}>{`${t.nummer} ${t.bezeichnung}`}</Link>;
  const fehlt = glasleisten.length === 0 || laufprofile.length === 0 || glastypen.length === 0;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="COVER-Systeme"
        unter="Ein System legt fest, welches Glasleistenprofil und welche Laufprofile zusammengehören und welche Glastypen erlaubt sind. Die technischen Masse stehen am jeweiligen Artikel."
      />
      {bearbeiten && (
        <Karte titel="Neues System" className="mb-6">
          {fehlt ? (
            <p className="text-sm text-neutral-600">
              Zuerst im <Link href="/material/artikel">Artikelstamm</Link> mindestens ein Glasleistenprofil, ein Laufprofil und einen Glastyp als COVER-Teil kennzeichnen (Karte «COVER» am Artikel).
            </p>
          ) : (
            <SystemFormular s={null} glasleisten={glasleisten} laufprofile={laufprofile} glastypen={glastypen} />
          )}
        </Karte>
      )}
      {bearbeiten && (
        <Karte titel="Startwerte aus Ci40" className="mb-6">
          <p className="mb-3 text-sm text-neutral-600">
            Legt {CI40_TEILE.filter((t) => t.art === "laufprofil").length} Laufprofile, {CI40_TEILE.filter((t) => t.art === "glasleiste").length} Glasleistenprofile und{" "}
            {CI40_TEILE.filter((t) => t.art === "glastyp").length} Glastypen aus den Ci40-Stammdaten als Artikel mit ihren technischen Massen an. Bestehende Artikel und bereits
            erfasste Masse bleiben unverändert. Die Werte sind ein Startpunkt und müssen geprüft werden; Systeme legst du danach selbst an.
          </p>
          <Ci40Formular />
        </Karte>
      )}
      {liste.length === 0 && <p className="text-sm text-neutral-500">Noch keine Systeme erfasst.</p>}
      {liste.map((s) => (
        <Karte key={s.id} titel={`${s.name}${s.aktiv ? "" : " (inaktiv)"}`} className="mb-4">
          {bearbeiten ? (
            <SystemFormular
              s={{ id: s.id, name: s.name, aktiv: s.aktiv, glasleisteId: s.glasleiste.artikelId, laufprofilUntenId: s.laufprofilUnten.artikelId, laufprofilObenId: s.laufprofilOben.artikelId, laufprofilOben2Id: s.laufprofilOben2?.artikelId ?? "", glastypIds: s.glastypen.map((g) => g.artikelId) }}
              glasleisten={glasleisten}
              laufprofile={laufprofile}
              glastypen={glastypen}
            />
          ) : (
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-neutral-500">Glasleistenprofil</dt><dd>{teil(s.glasleiste)}</dd>
              <dt className="text-neutral-500">Laufprofil unten</dt><dd>{teil(s.laufprofilUnten)}</dd>
              <dt className="text-neutral-500">Laufprofil oben</dt><dd>{teil(s.laufprofilOben)}</dd>
              {s.laufprofilOben2 && <><dt className="text-neutral-500">Zweites Profil oben</dt><dd>{teil(s.laufprofilOben2)}</dd></>}
              <dt className="text-neutral-500">Glastypen</dt><dd>{s.glastypen.map((g) => `${g.nummer} ${g.bezeichnung}`).join(", ")}</dd>
            </dl>
          )}
        </Karte>
      ))}
    </Rahmen>
  );
}
