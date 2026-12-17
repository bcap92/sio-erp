import type { Db } from "@sio/db";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfTerminalsVerwalten, terminals } from "@/module/zeit/terminal";
import { EinrichtenFormular, UmschaltenFormular } from "./formulare";

export const dynamic = "force-dynamic";

const zeit = (d: Date | null) => (d ? d.toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" }) : "–");

export default async function Terminals() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfTerminalsVerwalten(sitzung.rollen)) redirect("/");
  const liste = await terminals(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Terminals"
        unter="Stempelgeräte mit RFID-Badge und PIN: Badge-Terminal am Eingang, Tablets an den Arbeitsplätzen. Badges und PINs teilt die Personalabteilung bei der Person zu."
      />
      <Karte titel="Neues Gerät einrichten" className="mb-6">
        <p className="mb-4 text-sm text-neutral-600">
          Diese Seite im Browser des Geräts öffnen (Tablet oder Terminal-PC mit USB-Badgeleser) und hier einrichten. Das Gerät erhält einen geheimen Schlüssel,
          Sie werden dort abgemeldet und das Gerät zeigt danach die Stempelansicht (Adresse /terminal).
        </p>
        <EinrichtenFormular />
      </Karte>
      <div className="karte overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr><th className="py-3 pr-3 pl-5">Bezeichnung</th><th className="pr-3">Art</th><th className="pr-3">Eingerichtet</th><th className="pr-3">Zuletzt benutzt</th><th className="pr-3">Status</th><th className="pr-5"></th></tr>
          </thead>
          <tbody>
            {liste.length === 0 && <tr><td colSpan={6} className="py-4 pl-5 text-neutral-500">Noch keine Geräte eingerichtet.</td></tr>}
            {liste.map((t) => (
              <tr key={t.id}>
                <td className="py-2 pr-3 pl-5 font-medium">{t.bezeichnung}</td>
                <td className="pr-3">{t.art === "tablet" ? "Tablet" : "Badge-Terminal"}</td>
                <td className="pr-3">{zeit(t.angelegtAm)}</td>
                <td className="pr-3">{zeit(t.zuletztGesehen)}</td>
                <td className="pr-3">{t.aktiv ? "aktiv" : <span className="text-neutral-400">gesperrt</span>}</td>
                <td className="py-1 pr-5"><UmschaltenFormular id={t.id} aktiv={t.aktiv} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Rahmen>
  );
}
