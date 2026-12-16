import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { heute } from "@/module/material/artikel";
import { VORGABE_BEREICH_NAMEN, vorgabenListe } from "@/module/material/vorgaben";
import { EinspielenFormular, VorgabeFormular } from "./formulare";

export const dynamic = "force-dynamic";

export default async function Vorgabewerte() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "einstellungen", "bearbeiten")) redirect("/");
  const stichtag = heute();
  const liste = await vorgabenListe(db as unknown as Db, undefined, stichtag);

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Vorgabewerte</h1>
      <p className="mt-2 text-neutral-600">
        Technische COVER-Masse und Kalkulationswerte. Ein neuer Wert gilt ab dem gewählten Datum; frühere Berechnungen bleiben nachvollziehbar.
      </p>
      {!liste.some((v) => v.bereich === "cover_technik") && (
        <>
          <p className="mt-6 text-neutral-600">
            Noch keine Vorgabewerte. Die Startwerte aus Ci40 (Stand Oktober 2026) sind ungeprüft und müssen einzeln kontrolliert werden.
          </p>
          <EinspielenFormular />
        </>
      )}
      {liste.length > 0 && (
        <table className="mt-6 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="py-2 pr-3">Bereich</th>
              <th className="pr-3">Bezeichnung</th>
              <th className="pr-3">Einheit</th>
              <th className="pr-3">Herkunft</th>
              <th>Wert</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((v) => (
              <tr key={v.schluessel} className="border-b align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{VORGABE_BEREICH_NAMEN[v.bereich]}</td>
                <td className="pr-3">{v.bezeichnung}</td>
                <td className="pr-3">{v.einheit ?? ""}</td>
                <td className="pr-3 text-xs text-neutral-500">{v.herkunft ?? ""}</td>
                <td className="py-1">
                  <VorgabeFormular schluessel={v.schluessel} wert={v.wert} heute={stichtag} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Rahmen>
  );
}
