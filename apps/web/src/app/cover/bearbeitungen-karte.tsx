import { anlageBearbeitungen, BEARBEITUNG_TEXT, eigenschaftText, type AnlageEingabe, type AnlageRegeln, type ModulRegeln, type ProfilBreiten, type ScharnierRegeln, type EckRegeln, type WasserschlitzRegeln } from "@sio/cover";
import { Karte } from "@/components/ui";

const mm = (v: number) => eigenschaftText("mm", v);

/** Bearbeitungen je Laufprofil (C4, bisher seitliche Wasserschlitze, aus Referenzanlagen R1/R2 belegt). */
export function BearbeitungenKarte({
  eingabe,
  breiten,
  regeln,
  mitWasserschlitzen,
  module,
  ecken = null,
}: {
  eingabe: AnlageEingabe;
  breiten: ProfilBreiten;
  regeln: WasserschlitzRegeln | null;
  mitWasserschlitzen: string[];
  module: { regeln: AnlageRegeln; modul: ModulRegeln; scharnier?: ScharnierRegeln | null } | null;
  ecken?: EckRegeln | null;
}) {
  const ids = new Set(mitWasserschlitzen);
  const b = anlageBearbeitungen(eingabe, breiten, regeln, (id) => ids.has(id), module, ecken);
  const zeilen = b.flatMap((s, i) =>
    (["unten", "oben"] as const).flatMap((lage) => {
      const liste = s[lage];
      if (!liste.length) return [];
      const arten = [...new Set(liste.map((x) => x.art))];
      return arten.map((art) => {
        const xs = liste.filter((x) => x.art === art).map((x) => x.x);
        return (
          <tr key={`${i}-${lage}-${art}`}>
            <td className="pr-4">{i + 1}</td>
            <td className="pr-4">{lage === "unten" ? "Laufprofil unten" : "Laufprofil oben"}</td>
            <td className="pr-4">{BEARBEITUNG_TEXT[art]}</td>
            <td className="pr-4 text-right">{xs.length}</td>
            <td>{xs.map(mm).join(" · ")}</td>
          </tr>
        );
      });
    }),
  );
  const fluegel = b.flatMap((s, i) =>
    s.fluegel.map((f) => `Seite ${i + 1}, Paneel ${f.paneel + 1}: Drehpunkt ${mm(f.drehpunkt)}, Ausschnitt ${mm(f.ausschnitt)}, Öffnungseinheit ${f.paneeleEinheit} Paneele`),
  );
  const offen = [...new Set(b.flatMap((s, i) => s.offen.map((o) => `Seite ${i + 1}: ${o}`)))];
  return (
    <Karte titel="Bearbeitungen (vorläufig)">
      {zeilen.length ? (
        <table className="w-full text-sm" data-bearbeitungen>
          <thead>
            <tr className="text-left">
              <th className="pr-4">Seite</th>
              <th className="pr-4">Profil</th>
              <th className="pr-4">Bearbeitung</th>
              <th className="pr-4 text-right">Anzahl</th>
              <th>Lage ab Profilanfang (mm)</th>
            </tr>
          </thead>
          <tbody>{zeilen}</tbody>
        </table>
      ) : (
        <p className="text-sm text-neutral-500">Keine Bearbeitungen gerechnet. Seitliche Wasserschlitze kommen, wenn die Entwässerung in der Auswahlliste mit «Wasserschlitze» markiert ist.</p>
      )}
      {fluegel.length > 0 && (
        <ul className="mt-2 text-xs text-neutral-600" data-fluegel>
          {fluegel.map((o) => <li key={o}>Öffnungsflügel {o}</li>)}
        </ul>
      )}
      {offen.length > 0 && (
        <ul className="mt-2 text-xs text-amber-700">
          {offen.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-neutral-500">
        Wasserschlitze: erster und letzter je Start ab Profilende, dazwischen gleichmässig mit höchstens dem grössten Abstand (Vorgaben). Module bei Schiebepaneelen 26 mm nach der Glaskante in Schieberichtung, am Seitenende 200 mm (Ecke) bzw. 130 mm (Wand); Öffnungsflügel am Wandende: Alu-Modul am Drehpunkt, 2. Modul 149 mm daneben (ab 4 Paneelen), Alu-Modul 64.7 mm vor dem Ausschnitt; Montageloch oben 40 mm daneben, unten an der Modulstelle; Bohrungen Scharnierverschluss ab Drehpunkt je 180 mm (eine je 6 Paneele), Öffnungs-Anschlag 90 mm davor, Ausschnitt oben und unten (alles Vorgaben). an 90°-Ecken Eckwinkel 53.1 mm und Niete 13 mm ab Ecke. Bohrbilder der Verschlüsse folgen.
      </p>
    </Karte>
  );
}
