import { PROFIL_ART_TEXT } from "@sio/cover";
import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { anlageFertigung } from "@/module/cover/fertigung";
import { emmegiDatei } from "@/module/cover/emmegi";
import { klebeanlageDatei } from "@/module/cover/klebeanlage";
import { bearbeitungenText, endeText, mmText } from "@/module/cover/fertigung-text";

export const dynamic = "force-dynamic";

/** Profilliste und Sägeliste der Anlage für die Werkstatt (Ci40 Werkauftrag COVER). */
export default async function Fertigung({ params }: { params: Promise<{ id: string; anlageId: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAnlageLesen(sitzung.rollen)) redirect("/");
  const { id, anlageId } = await params;
  const f = await anlageFertigung(db as unknown as Db, anlageId);
  if (!f || f.projektId !== id) notFound();
  const [kleb, emm] = await Promise.all([klebeanlageDatei(db as unknown as Db, id, [anlageId]), emmegiDatei(db as unknown as Db, id, [anlageId])]);
  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        zurueck={<Link href={`/projekte/${id}/cover/${anlageId}`}>‹ {f.anlage}</Link>}
        titel="Profilliste und Sägeliste"
        unter={`${f.projekt} · ${f.anlage} · Anzahl ${f.anzahl}`}
        aktionen={<a href={`/projekte/${id}/cover/${anlageId}/fertigung/pdf`} target="_blank" rel="noreferrer" className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">PDF</a>}
      />
      {f.offen.length > 0 && (
        <ul className="karte mb-6 list-disc pl-10 text-sm text-amber-800">
          {f.offen.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <div className="flex flex-col gap-6">
        {emm && (
          <Karte titel="NC-Daten Emmegi (Laufprofile)">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>{emm.bloecke} Profilblöcke (Stück je Aufspannung A/C) · Datei {emm.dateiname}</span>
              <a href={`/projekte/${id}/cover/emmegi?anlage=${anlageId}`} className="rounded-full border border-linie bg-white px-4 py-1.5 font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Emmegi-Job herunterladen</a>
            </div>
            <p className="mt-2 text-xs text-neutral-500">Makros und Aufspannung aus dem Bearbeitungsstamm (Emmegi-Vorlagen). Stopper und Führungsprofil folgen.</p>
            {emm.offen.length > 0 && (
              <ul className="mt-3 list-disc pl-6 text-sm text-amber-800">
                {emm.offen.map((o) => <li key={o}>{o}</li>)}
              </ul>
            )}
          </Karte>
        )}
        {kleb && (
          <Karte titel="Glas-XML für die Klebeanlage">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>{kleb.scheiben} Scheiben mit GRP oben und unten · Datei {kleb.dateiname}</span>
              <span className="flex gap-2">
                <a href={`/projekte/${id}/cover/klebeanlage?anlage=${anlageId}`} className="rounded-full border border-linie bg-white px-4 py-1.5 font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Glas-XML herunterladen</a>
                <a href={`/projekte/${id}/cover/klebeanlage?anlage=${anlageId}&zip=1`} className="rounded-full border border-linie bg-white px-4 py-1.5 font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">XML mit Montagebildern (ZIP)</a>
              </span>
            </div>
            <p className="mt-3 text-sm">
              Montagebilder (Scheiben mit Bohrungen):{" "}
              {kleb.bilder.length === 0
                ? "keine"
                : kleb.bilder.map((b, i) => (
                    <span key={b.nummer}>
                      {i > 0 && " · "}
                      <a href={`/projekte/${id}/cover/klebeanlage/bild/${b.nummer}?anlage=${anlageId}`} target="_blank" rel="noreferrer">
                        {b.nummer} {b.name}
                      </a>
                    </span>
                  ))}
            </p>
            {kleb.offen.length > 0 && (
              <ul className="mt-3 list-disc pl-6 text-sm text-amber-800">
                {kleb.offen.map((o) => <li key={o}>{o}</li>)}
              </ul>
            )}
          </Karte>
        )}
        <Karte titel="Profilliste">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="pr-3">Stück</th><th className="pr-3">Profil</th><th className="pr-3 text-right">Menge</th><th className="pr-3 text-right">Aussen (mm)</th><th className="pr-3 text-right">Innen (mm)</th><th className="pr-3">Schnitt links</th><th className="pr-3">Schnitt rechts</th><th>Bearbeitungen ab links (mm)</th>
                </tr>
              </thead>
              <tbody>
                {f.stuecke.map((s) => (
                  <tr key={s.name} className="align-top">
                    <td className="py-1 pr-3 font-mono">{s.name}</td>
                    <td className="pr-3">{PROFIL_ART_TEXT[s.art]}</td>
                    <td className="pr-3 text-right tabular-nums">{s.menge}</td>
                    <td className="pr-3 text-right tabular-nums">{mmText(s.aussen)}</td>
                    <td className="pr-3 text-right tabular-nums">{mmText(s.innen)}</td>
                    <td className="pr-3">{endeText(s.links)}</td>
                    <td className="pr-3">{endeText(s.rechts)}</td>
                    <td className="text-xs">{bearbeitungenText(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Karte>
        {f.listen.map((l) => {
          const a = f.profile[l.art];
          return (
            <Karte key={l.art} titel={`Sägeliste ${PROFIL_ART_TEXT[l.art]}${a ? ` · ${a.nummer} ${a.bezeichnung}` : ""} · Stange ${l.stange} mm`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left"><th className="pr-3">Stange</th><th className="pr-3">Stücke (mm)</th><th className="pr-3 text-right">belegt</th><th className="text-right">Rest</th></tr>
                </thead>
                <tbody>
                  {(l.stangen ?? []).map((s, i) => (
                    <tr key={i} className="align-top">
                      <td className="py-1 pr-3">{i + 1}</td>
                      <td className="pr-3">{s.teile.map((t) => `${t.id} ${t.laenge}`).join(" · ")}</td>
                      <td className="pr-3 text-right tabular-nums">{s.belegt}</td>
                      <td className="text-right tabular-nums">{s.rest}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-neutral-500">Längen auf ganze mm aufgerundet (längere Kante). Ohne Schnittbreite und Mindestrest wie Ci40 (offene Frage 7).</p>
            </Karte>
          );
        })}
      </div>
    </Rahmen>
  );
}
