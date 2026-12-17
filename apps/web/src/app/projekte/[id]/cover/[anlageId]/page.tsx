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
import { Anlage3d } from "../../../../cover/anlage-3d";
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
    // Ein inzwischen inaktives System bleibt für diese Anlage wählbar.
    const systeme = (await systemeFuerAnlage(db as unknown as Db, true)).filter((s) => s.aktiv || s.id === a.systemId);
    inhalt = (
      <AnlageFormular
        projektId={p.id}
        systeme={systeme}
        start={{ id: a.id, bezeichnung: a.bezeichnung, systemId: a.systemId, glastypId: a.glastypId, oberflaeche: a.oberflaeche ?? "", bemerkung: a.bemerkung ?? "", eingabe: a.eingabe }}
      />
    );
  } else {
    const sys = (await systemeFuerAnlage(db as unknown as Db, true)).find((s) => s.id === a.systemId);
    const masse = {
      untenBreite: sys?.untenBreite ?? null,
      untenHoehe: sys?.untenHoehe ?? null,
      obenBreite: sys?.obenBreite ?? null,
      obenHoehe: sys?.obenHoehe ?? null,
      glasstaerke: sys?.glastypen.find((g) => g.id === a.glastypId)?.glasstaerke ?? null,
    };
    inhalt = (
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Karte titel="Anlage">
            <Felder zeilen={[["System", a.systemName], ["Glastyp", a.glastyp], ["Höhe", mm(a.eingabe.hoehe)], ["Oberfläche", a.oberflaeche], ["Bemerkung", a.bemerkung]]} />
          </Karte>
          <Karte titel="Seiten">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="pr-4">Seite</th><th className="pr-4">Länge</th><th className="pr-4">Knick</th><th className="pr-4">Wand</th><th>Paneele</th>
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
        <div className="flex flex-col gap-6">
          <Karte titel="3D-Ansicht">
            <Anlage3d eingabe={a.eingabe} masse={masse} />
          </Karte>
          <Karte titel="Skizze von oben">
            <AnlageSkizze eingabe={a.eingabe} />
          </Karte>
        </div>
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
