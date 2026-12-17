import { eigenschaftText } from "@sio/cover";
import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Felder, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { anlageLesen, darfAnlageBearbeiten, darfAnlageLesen, systemeFuerAnlage } from "@/module/cover/anlage";
import { projektLesen } from "@/module/projekte/projekte";
import { AnlageFormular } from "../../../../cover/anlage-formular";
import { AnlageSkizze } from "../../../../cover/skizze";

export const dynamic = "force-dynamic";

const mm = (v: number | null) => (v === null ? "–" : `${eigenschaftText("mm", v)} mm`);
const grad = (v: number | null) => (v === null ? "–" : `${eigenschaftText("grad", v)}°`);
const BEWEGUNG = { fest: "fest", links: "← links", rechts: "→ rechts" } as const;

export default async function Anlage({ params }: { params: Promise<{ id: string; anlageId: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAnlageLesen(sitzung.rollen)) redirect("/");
  const { id, anlageId } = await params;
  const [p, a] = await Promise.all([projektLesen(db as unknown as Db, id), anlageLesen(db as unknown as Db, anlageId)]);
  if (!p || !a || a.projektId !== p.id) notFound();
  const bearbeiten = darfAnlageBearbeiten(sitzung.rollen);

  let inhalt: React.ReactNode;
  if (bearbeiten) {
    const systeme = await systemeFuerAnlage(db as unknown as Db);
    // Ein inzwischen inaktives System bleibt für diese Anlage wählbar.
    if (!systeme.some((s) => s.id === a.systemId)) systeme.push({ id: a.systemId, name: `${a.systemName} (inaktiv)`, glastypen: [{ id: a.glastypId, text: a.glastyp }] });
    inhalt = (
      <AnlageFormular
        projektId={p.id}
        systeme={systeme}
        start={{ id: a.id, bezeichnung: a.bezeichnung, systemId: a.systemId, glastypId: a.glastypId, oberflaeche: a.oberflaeche ?? "", bemerkung: a.bemerkung ?? "", eingabe: a.eingabe }}
      />
    );
  } else {
    inhalt = (
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-6">
          <Karte titel="Anlage">
            <Felder zeilen={[["System", a.systemName], ["Glastyp", a.glastyp], ["Höhe", mm(a.eingabe.hoehe)], ["Oberfläche", a.oberflaeche], ["Bemerkung", a.bemerkung]]} />
          </Karte>
          <Karte titel="Seiten">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="pr-4">Seite</th><th className="pr-4">Länge</th><th className="pr-4">Winkel</th><th className="pr-4">Wand</th><th>Paneele</th>
                </tr>
              </thead>
              <tbody>
                {a.eingabe.seiten.map((s, i) => (
                  <tr key={i}>
                    <td className="pr-4">{i + 1}</td>
                    <td className="pr-4">{mm(s.laenge)}</td>
                    <td className="pr-4">{grad(s.winkelNaechste)}</td>
                    <td className="pr-4">{[s.wandLinks !== null && `links ${grad(s.wandLinks)}`, s.wandRechts !== null && `rechts ${grad(s.wandRechts)}`, s.wandabstand !== null && `Abstand ${mm(s.wandabstand)}`].filter(Boolean).join(", ") || "–"}</td>
                    <td>{s.paneele.map((q) => `${BEWEGUNG[q.bewegung]}${q.fluegel ? ` (Flügel ${q.oeffnet === "aussen" ? "aussen" : "innen"})` : ""}`).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Karte>
        </div>
        <Karte titel="Skizze von oben">
          <AnlageSkizze eingabe={a.eingabe} />
        </Karte>
      </div>
    );
  }

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf zurueck={<Link href={`/projekte/${p.id}`}>‹ {p.bezeichnung}</Link>} titel={a.bezeichnung} unter={<span><span className="font-mono">{p.nummer}</span> · {a.kurztext}</span>} />
      {inhalt}
    </Rahmen>
  );
}
