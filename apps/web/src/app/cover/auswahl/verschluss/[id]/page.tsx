import { CI40_VERSCHLUSS_EINKAUF, CI40_VERSCHLUSS_VORLAGEN } from "@sio/cover";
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
import { VerschlussEinkaufFormular } from "./einkauf";
import { VerschlussBearbeitungen } from "./formular";

export const dynamic = "force-dynamic";

export default async function VerschlussSeite({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const { id } = await params;
  const v = (await auswahlListe(db as unknown as Db)).find((e) => e.id === id && e.kategorie === "verschluss");
  if (!v) notFound();
  const arten = (await bearbeitungsarten(db as unknown as Db)).filter((b) => b.ziel === "glas").map((b) => ({ nummer: b.nummer, name: b.name, aktiv: b.aktiv }));
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel={`Verschluss: ${v.bezeichnung}`}
        unter="Bohrbilder im Glas (für die Glasbestellung) und Einkauf Seil oder Drehgriff je Öffnungsflügel. Vorlagen aus Ci40 übernehmen und anpassen."
      />
      <p className="mb-4 text-sm">
        <Link href="/cover/auswahl">← Auswahllisten</Link>
      </p>
      <Karte titel="Bohrbilder im Glas">
        {arten.length === 0 ? (
          <p className="text-sm text-amber-700">
            Noch keine Bearbeitungsarten am Glas. Zuerst unter <Link href="/cover/bearbeitungsarten">Bearbeitungsarten</Link> aus Ci40 übernehmen.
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
          Die Bohrbilder macht der Glaslieferant; sie kommen mit Zeichnung in die Glasbestellung. Die Ausschnitte im Laufprofil sind verschlussunabhängig und kommen immer beim Öffnungsflügel. Die Lagen werden noch nicht gerechnet (offene Frage 49).
        </p>
      </Karte>
      <Karte titel="Einkauf Seil und Drehgriff" className="mt-6">
        <VerschlussEinkaufFormular
          id={v.id}
          wert={v.einkauf}
          vorlagen={CI40_VERSCHLUSS_EINKAUF.map((x) => ({ id: x.ci40Id, name: `${x.kurz}: ${x.name}${x.aktiv ? "" : " (inaktiv)"}`, einkauf: x.einkauf }))}
          bearbeiten={darfProduktstammBearbeiten(sitzung.rollen)}
        />
      </Karte>
    </Rahmen>
  );
}
