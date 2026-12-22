import { anlageZuschnitt, eigenschaftText, type AnlageEingabe, type ProfilBreiten, type ProfilEnde, type ProfilZuschnitt } from "@sio/cover";
import { Karte } from "@/components/ui";

const mm = (v: number | null) => (v === null ? "–" : eigenschaftText("mm", v));
const ENDE: Record<ProfilEnde["art"], string> = { ecke: "Ecke", gerade: "gerade", wand: "Wand", frei: "frei", stoss: "Stoss" };
const ende = (e: ProfilEnde | null) => (e ? `${eigenschaftText("grad", e.winkel)}° ${ENDE[e.art]}` : "offen");

/** Zuschnitt der Laufprofile je Seite (C3, nur Regeln, die durch Referenzanlagen belegt sind). */
export function ZuschnittKarte({ eingabe, breiten, namen }: { eingabe: AnlageEingabe; breiten: ProfilBreiten; namen: { unten: string; oben: string; oben2?: string } }) {
  const z = anlageZuschnitt(eingabe, breiten);
  const zeile = (seite: number, name: string, p: ProfilZuschnitt | null) => (
    <tr key={`${seite}-${name}`}>
      <td className="pr-4">{seite}</td>
      <td className="pr-4">{name}</td>
      <td className="pr-4 text-right">{p ? mm(p.aussen) : "–"}</td>
      <td className="pr-4 text-right">{p ? mm(p.innen) : "–"}</td>
      <td className="pr-4">{p ? ende(p.links) : "–"}</td>
      <td>{p ? ende(p.rechts) : "–"}</td>
    </tr>
  );
  const offen = [...new Set(z.flatMap((s, i) => s.offen.map((o) => `Seite ${i + 1}: ${o}`)))];
  return (
    <Karte titel="Zuschnitt Laufprofile (vorläufig)">
      <table className="w-full text-sm" data-zuschnitt>
        <thead>
          <tr className="text-left">
            <th className="pr-4">Seite</th>
            <th className="pr-4">Profil</th>
            <th className="pr-4 text-right">Aussen (mm)</th>
            <th className="pr-4 text-right">Innen (mm)</th>
            <th className="pr-4">Schnitt links</th>
            <th>Schnitt rechts</th>
          </tr>
        </thead>
        <tbody>{z.flatMap((s, i) => [zeile(i + 1, namen.unten, s.unten), zeile(i + 1, namen.oben, s.oben), ...(s.oben2 !== undefined ? [zeile(i + 1, namen.oben2 ?? "Zweites Profil oben", s.oben2)] : [])])}</tbody>
      </table>
      {offen.length > 0 && (
        <ul className="mt-2 text-xs text-amber-700">
          {offen.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-neutral-500">
        Aus den Regeln, die Referenzanlage R1 belegt: Aussen = Seitenlänge, Gehrung = (180° − Knick) / 2, Innen = Aussen − Breite / tan(Schnitt). Profil-Zusatzlängen, Paneel- und Glasmasse folgen, sobald die Regeln bestätigt sind.
      </p>
    </Karte>
  );
}
