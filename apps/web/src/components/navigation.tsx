import { BEREICH_NAMEN, darf, sichtbareBereiche, type Bereich, type Rolle } from "@sio/rechte";
import { darfAbsenzFreigeben } from "@/module/zeit/absenzen";
import { darfZeitAndereSehen } from "@/module/zeit/zeit";
import { NavListe, type NavGruppe } from "./nav-liste";

/** Bereiche, die schon Seiten haben; die übrigen folgen in späteren Etappen. */
function links(rollen: readonly Rolle[], b: Bereich): { href: string; text: string }[] | null {
  if (b === "kontakte_projekte")
    return [
      { href: "/projekte", text: "Projekte" },
      { href: "/kontakte", text: "Kontakte" },
    ];
  if (b === "werkauftrag_planung")
    return [
      { href: "/planung/werkauftraege", text: "Werkaufträge" },
      { href: "/planung/belastung", text: "Belastung" },
      { href: "/planung/arbeitsplaene", text: "Arbeitspläne" },
      { href: "/planung/arbeitsplaetze", text: "Arbeitsplätze" },
    ];
  if (b === "material")
    return [
      { href: "/material/lager", text: "Lagerbestand" },
      ...(darf(rollen, "material", "bearbeiten")
        ? [
            { href: "/material/bestellvorschlag", text: "Bestellvorschlag" },
            { href: "/material/bestellungen", text: "Bestellungen" },
            { href: "/cover/glasbestellungen", text: "Glasbestellungen" },
            { href: "/cover/verschlussbestellungen", text: "Seil und Drehgriff" },
            { href: "/material/inventur", text: "Inventur" },
          ]
        : []),
      { href: "/material/artikel", text: "Artikelstamm" },
      { href: "/cover/systeme", text: "COVER-Systeme" },
      { href: "/cover/auswahl", text: "COVER-Auswahllisten" },
      { href: "/cover/bearbeitungsarten", text: "COVER-Bearbeitungsarten" },
    ];
  if (b === "zeit_eigene")
    return [
      { href: "/zeit", text: "Meine Zeit" },
      { href: "/zeit/auftrag", text: "Auftragszeit" },
      { href: "/zeit/absenzen", text: "Ferien und Absenzen" },
      { href: "/zeit/feiertage", text: "Feiertage" },
    ];
  if (b === "zeit_andere")
    return [
      ...(darfAbsenzFreigeben(rollen)
        ? [
            { href: "/zeit/antraege", text: "Anträge" },
            { href: "/zeit/abschluss", text: "Monatsabschluss" },
          ]
        : []),
      ...(darfZeitAndereSehen(rollen) ? [{ href: "/zeit/mitarbeitende", text: "Zeiten Mitarbeitende" }] : []),
    ];
  if (b === "einstellungen" && darf(rollen, "einstellungen", "bearbeiten"))
    return [
      { href: "/verwaltung/benutzer", text: "Benutzer und Rollen" },
      { href: "/verwaltung/vorgaben", text: "Vorgabewerte" },
      { href: "/verwaltung/einheiten", text: "Einheiten" },
      { href: "/verwaltung/zahlungsempfaenger", text: "Zahlungsempfänger" },
      { href: "/verwaltung/terminals", text: "Terminals" },
    ];
  return null;
}

export function Navigation({ rollen }: { rollen: readonly Rolle[] }) {
  const bereiche = sichtbareBereiche(rollen);
  const arbeit: NavGruppe = { titel: null, eintraege: [{ href: "/", text: "Übersicht" }] };
  const spaeter: NavGruppe = { titel: "Folgt", eintraege: [] };
  let verwaltung: NavGruppe | null = null;
  for (const b of bereiche) {
    const l = links(rollen, b);
    if (!l) {
      spaeter.eintraege.push({ href: null, text: BEREICH_NAMEN[b] });
      continue;
    }
    if (b === "einstellungen") verwaltung = { titel: "Verwaltung", eintraege: l };
    else arbeit.eintraege.push(...l);
  }
  const gruppen = [arbeit, verwaltung, spaeter.eintraege.length ? spaeter : null].filter((g): g is NavGruppe => g !== null);
  return <NavListe gruppen={gruppen} />;
}
