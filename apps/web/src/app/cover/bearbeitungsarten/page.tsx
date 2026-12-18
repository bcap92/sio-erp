import { BEARBEITUNG_LAGE_TEXT, BEARBEITUNG_ZIEL_TEXT, CI40_BEARBEITUNGSARTEN, type BearbeitungZiel } from "@sio/cover";
import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { bearbeitungsarten } from "@/module/cover/bearbeitungsarten";
import { darfProduktstammBearbeiten } from "@/module/cover/produktstamm";
import { BearbeitungsartFormular, Ci40BearbeitungenFormular } from "./formular";

export const dynamic = "force-dynamic";

const ZIELE: BearbeitungZiel[] = ["laufprofil", "grp", "glas"];

export default async function CoverBearbeitungsarten() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "lesen")) redirect("/");
  const bearbeiten = darfProduktstammBearbeiten(sitzung.rollen);
  const liste = await bearbeitungsarten(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="COVER-Bearbeitungsarten"
        unter="Bohrungen, Fräsungen, Schlitze und Schnitte an Laufprofil, GRP und Glas mit ihren Werten und NC-Vorlagen je Maschine. Die Werte (z. B. Abstände) pflegt SIO hier; die Berechnung liest sie von hier oder aus den Vorgabewerten."
      />
      {bearbeiten && liste.length < CI40_BEARBEITUNGSARTEN.length && (
        <Karte titel="Startwerte aus Ci40" className="mb-6">
          <p className="mb-3 text-sm text-neutral-600">
            {`Übernimmt die ${CI40_BEARBEITUNGSARTEN.length} Bearbeitungsarten aus dem Ci40-Bearbeitungsstamm (Export 18.12.2026) mit Eigenschaften und NC-Codes für Emmegi und Mecal. Vorhandene bleiben unverändert.`}
          </p>
          <Ci40BearbeitungenFormular />
        </Karte>
      )}
      {liste.length === 0 && <p className="text-sm text-neutral-500">Noch keine Bearbeitungsarten erfasst.</p>}
      {ZIELE.map((ziel) => {
        const arten = liste.filter((b) => b.ziel === ziel);
        if (!arten.length) return null;
        return (
          <Karte key={ziel} titel={`${BEARBEITUNG_ZIEL_TEXT[ziel]} (${arten.length})`} className="mb-4">
            <ul className="flex flex-col divide-y divide-neutral-100" data-ziel={ziel}>
              {arten.map((b) => (
                <li key={b.id} className={`py-3 ${b.aktiv ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-mono text-xs text-neutral-500">{b.nummer}</span>
                    <span className="font-medium">{b.name}</span>
                    <span className="text-xs text-neutral-500">{[`Lage ${BEARBEITUNG_LAGE_TEXT[b.lage] ?? b.lage}`, `Ebene ${b.ebene}`, b.zweiteAufspannung && "2. Aufspannung", b.rollenplan && `Rollenplan ${b.rollenplan}`, !b.aktiv && "inaktiv"].filter(Boolean).join(" · ")}</span>
                  </div>
                  {b.beschreibung && <p className="text-xs text-neutral-600">{b.beschreibung}</p>}
                  <div className="mt-2">
                    {bearbeiten ? (
                      <BearbeitungsartFormular id={b.id} aktiv={b.aktiv} eigenschaften={b.eigenschaften} />
                    ) : (
                      b.eigenschaften.length > 0 && <p className="text-sm">{b.eigenschaften.map((e) => `${e.name || e.code}: ${e.wert || "–"}`).join(" · ")}</p>
                    )}
                  </div>
                  {b.nc.length > 0 && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer text-neutral-500">{`NC-Vorlagen: ${b.nc.map((n) => n.maschine).join(", ")}`}</summary>
                      {b.nc.map((n, i) => (
                        <div key={i} className="mt-1">
                          <span className="font-medium">{n.maschine}</span>
                          <pre className="whitespace-pre-wrap break-all rounded bg-neutral-50 p-2 font-mono">{n.code.split(n.code.includes("|") ? "|" : ";").filter((z) => z.trim()).join("\n")}</pre>
                        </div>
                      ))}
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </Karte>
        );
      })}
    </Rahmen>
  );
}
