import { CI40_VERSCHLUSS_VORLAGEN } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { auswahlListe } from "@/module/cover/auswahl";
import { bearbeitungsarten } from "@/module/cover/bearbeitungsarten";
import { darfProduktstammBearbeiten } from "@/module/cover/produktstamm";
import { VerschlussBearbeitungen } from "./formular";

export const dynamic = "force-dynamic";

export default async function VerschlussSeite({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const { id } = await params;
  const v = (await auswahlListe(db as unknown as Db)).find((e) => e.id === id && e.kategorie === "verschluss");
  if (!v) notFound();
  const arten = (await bearbeitungsarten(db as unknown as Db)).map((b) => ({ nummer: b.nummer, name: b.name, aktiv: b.aktiv, glas: b.ziel === "glas" }));
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel={`Verschluss: ${v.bezeichnung}`}
        unter="Bearbeitungen, die dieser Verschluss im Laufprofil verlangt (am Öffnungsflügel oder am 2. Flügel). Vorlage aus Ci40 übernehmen und anpassen."
      />
      <p className="mb-4 text-sm">
        <Link href="/cover/auswahl">← Auswahllisten</Link>
      </p>
      <Karte titel="Bearbeitungen">
        {arten.length === 0 ? (
          <p className="text-sm text-amber-700">
            Noch keine Bearbeitungsarten. Zuerst unter <Link href="/cover/bearbeitungsarten">Bearbeitungsarten</Link> aus Ci40 übernehmen.
          </p>
        ) : (
          <VerschlussBearbeitungen
            id={v.id}
            liste={v.bearbeitungen}
            arten={arten}
            vorlagen={CI40_VERSCHLUSS_VORLAGEN.map((x) => ({ id: x.ci40Id, name: x.name, bearbeitungen: x.bearbeitungen }))}
            bearbeiten={darfProduktstammBearbeiten(sitzung.rollen)}
          />
        )}
        <p className="mt-2 text-xs text-neutral-500">
          Bearbeitungen am Glas (Bohrbilder Drehgriff, ARCOS, Junior Office) macht der Glaslieferant: sie kommen mit Zeichnung in die Glasbestellung, nicht in den Maschinenjob. Bearbeitungen am Laufprofil (Ausschnitte) kommen in den Job. Die Lagen werden noch nicht gerechnet (offene Frage 49).
        </p>
      </Karte>
    </Rahmen>
  );
}
