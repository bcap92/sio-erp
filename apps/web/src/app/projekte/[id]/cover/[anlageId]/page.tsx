import { AUSFUEHRUNG_AUSWAHL, AUSFUEHRUNG_SCHALTER, PANEEL_AUSWAHL, PANEEL_MASSE, SEITE_MASSE, SEITE_SCHALTER, SEITE_ZAEHLER, ZUSATZ_LAGEN, type SeiteEingabe, type Zusatzbauteil, eigenschaftText, paneelBreiten, seiteGlasLaenge, stossKorrektur } from "@sio/cover";
import type { Db } from "@sio/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Felder, Karte, Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { eckRegeln, modulRegeln, scharnierRegeln, wasserschlitzRegeln, anlageLesen, anlageRegeln, darfAnlageBearbeiten, glasRegeln, darfAnlageLesen, systemeFuerAnlage, zusatzArtikelTexte } from "@/module/cover/anlage";
import { auswahlFuerAnlage, auswahlTexte, entwaesserungMitWasserschlitzen } from "@/module/cover/auswahl";
import { projektLesen } from "@/module/projekte/projekte";
import { bestellungenZurAnlage } from "@/module/cover/verschlussbestellung";
import { anlageVorkalkulation, darfVorkalkulationSehen } from "@/module/cover/vorkalkulation";
import { darf } from "@sio/rechte";
import { VorkalkKarte } from "../../../../cover/vorkalk-karte";
import { AnlageFormular } from "../../../../cover/anlage-formular";
import { Anlage3d } from "../../../../cover/anlage-3d";
import { AnlageSkizze } from "../../../../cover/skizze";
import { ZuschnittKarte } from "../../../../cover/zuschnitt-karte";
import { GlasKarte } from "../../../../cover/glas-karte";
import { BearbeitungenKarte } from "../../../../cover/bearbeitungen-karte";

export const dynamic = "force-dynamic";

const mm = (v: number | null) => (v === null ? "–" : `${eigenschaftText("mm", v)} mm`);
const grad = (v: number | null) => (v === null ? "–" : `${eigenschaftText("grad", v)}°`);
/** Hat die Seite Angaben aus den Seiten-Reitern (sonst keine Zeile)? */
const hatDetails = (s: SeiteEingabe) =>
  SEITE_SCHALTER.some((x) => s[x.feld]) ||
  [...SEITE_MASSE, ...SEITE_ZAEHLER].some((x) => s[x.feld] != null) ||
  !!s.teillaengenUnten ||
  !!s.teillaengenOben ||
  (s.zusatzbauteile?.length ?? 0) > 0;
/** Zusatzbauteil in einer Zeile: «2 × 100004 Endkappe (Laufprofil oben, Länge 250 mm)». */
const zusatzKurz = (b: Zusatzbauteil, artikel: Record<string, { nummer: string; bezeichnung: string }>) => {
  const art = artikel[b.artikelId];
  const lage = ZUSATZ_LAGEN.find((l) => l.lage === b.lage)?.text ?? b.lage;
  return `${b.menge} × ${art ? `${art.nummer} ${art.bezeichnung}` : "?"} (${[lage, b.positionX !== null && `bei ${mm(b.positionX)}`, b.laenge !== null && `Länge ${mm(b.laenge)}`].filter(Boolean).join(", ")})`;
};
const BESTELLT_ART = { glas: "Glas", seil: "Seil", drehgriff: "Drehgriff" } as const;
const BEWEGUNG = { fest: "fest", links: "← links", rechts: "→ rechts" } as const;

export default async function Anlage({ params }: { params: Promise<{ id: string; anlageId: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darfAnlageLesen(sitzung.rollen)) redirect("/");
  const { id, anlageId } = await params;
  const [p, a] = await Promise.all([projektLesen(db as unknown as Db, id), anlageLesen(db as unknown as Db, anlageId)]);
  if (!p || !a || a.projektId !== p.id) notFound();
  const bearbeiten = darfAnlageBearbeiten(sitzung.rollen);
  const bestellt = await bestellungenZurAnlage(db as unknown as Db, a.id);
  const vorkalk = darfVorkalkulationSehen(sitzung.rollen) ? await anlageVorkalkulation(db as unknown as Db, a.id) : null;
  const anlageSystem = (await systemeFuerAnlage(db as unknown as Db, true)).find((s) => s.id === a.systemId);
  const breiten = { unten: anlageSystem?.untenBreite ?? null, oben: anlageSystem?.obenBreite ?? null };
  const glasstaerke = anlageSystem?.glastypen.find((g) => g.id === a.glastypId)?.glasstaerke ?? null;

  let inhalt: React.ReactNode;
  if (bearbeiten) {
    // Ein inzwischen inaktives System bleibt für diese Anlage wählbar.
    const [alle, r, auswahl, artikel] = await Promise.all([
      systemeFuerAnlage(db as unknown as Db, true),
      anlageRegeln(db as unknown as Db),
      auswahlFuerAnlage(db as unknown as Db, a.eingabe),
      zusatzArtikelTexte(db as unknown as Db, a.eingabe),
    ]);
    const gr = await glasRegeln(db as unknown as Db);
    const systeme = alle.filter((s) => s.aktiv || s.id === a.systemId);
    inhalt = !r.ok ? (
      <p className="text-sm text-neutral-600">{`Vorgabewert «${r.fehlt}» fehlt. Der Administrator spielt ihn unter Vorgabewerte ein.`}</p>
    ) : (
      <AnlageFormular
        projektId={p.id}
        systeme={systeme}
        start={{ id: a.id, bezeichnung: a.bezeichnung, systemId: a.systemId, glastypId: a.glastypId, oberflaeche: a.oberflaeche ?? "", bemerkung: a.bemerkung ?? "", eingabe: a.eingabe, stand: a.geaendertAm.toISOString() }}
        regeln={r.regeln}
        auswahl={auswahl}
        artikel={artikel}
        glasRegeln={gr.ok ? gr.regeln : null}
      />
    );
  } else {
    const sys = (await systemeFuerAnlage(db as unknown as Db, true)).find((s) => s.id === a.systemId);
    const regeln = await anlageRegeln(db as unknown as Db);
    const texte = await auswahlTexte(db as unknown as Db, a.eingabe);
    const artikel = await zusatzArtikelTexte(db as unknown as Db, a.eingabe);
    const af = a.eingabe.ausfuehrung;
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
            <Felder
              zeilen={[
                ["System", a.systemName],
                ["Glastyp", a.glastyp],
                ["Höhe", mm(a.eingabe.hoehe)],
                ["Anzahl", String(af.anzahl)],
                ["Lieferdatum", af.lieferdatum ? af.lieferdatum.split("-").reverse().join(".") : "–"],
                ...(a.oberflaeche ? [["Oberfläche (frühere Angabe)", a.oberflaeche] as [string, string]] : []),
                ["Bemerkung", a.bemerkung],
              ]}
            />
          </Karte>
          <Karte titel="Ausführung">
            <Felder
              zeilen={[
                ["Höhe LP oben aussen", mm(af.hoeheLpoAussen)],
                ["Höhe Balustrade", mm(af.hoeheBalustrade)],
                ...AUSFUEHRUNG_AUSWAHL.map((d): [string, string] => [d.titel, af[d.feld] ? (texte.get(af[d.feld]!) ?? "?") : "–"]),
                ...AUSFUEHRUNG_SCHALTER.map((d): [string, string] => [d.titel, af[d.feld] ? "ja" : "nein"]),
              ]}
            />
          </Karte>
          <Karte titel="Seiten">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="pr-4">Seite</th><th className="pr-4">Länge</th><th className="pr-4">Korrektur je Stoss</th><th className="pr-4">Knick</th><th className="pr-4">Wand</th><th className="pr-4">Abweichend</th><th>Paneele</th>
                </tr>
              </thead>
              <tbody>
                {a.eingabe.seiten.map((s, i) => (
                  <tr key={i}>
                    <td className="pr-4">{i + 1}</td>
                    <td className="pr-4">{mm(s.laenge)}</td>
                    <td className="pr-4">{s.korrekturJeStoss === null ? "Vorgabe" : mm(s.korrekturJeStoss)}</td>
                    <td className="pr-4">{grad(s.winkelNaechste)}</td>
                    <td className="pr-4">{[s.wandLinks !== null && `links ${grad(s.wandLinks)}`, s.wandRechts !== null && `rechts ${grad(s.wandRechts)}`, s.wandabstand !== null && `Abstand ${mm(s.wandabstand)}`].filter(Boolean).join(", ") || "–"}</td>
                    <td className="pr-4">{[s.anordnungUnten && `Anordnung ${texte.get(s.anordnungUnten) ?? "?"}`, s.entwaesserung && `Entwässerung ${texte.get(s.entwaesserung) ?? "?"}`].filter(Boolean).join(", ") || "–"}</td>
                    <td>
                      {(() => {
                        const b = regeln.ok ? paneelBreiten(seiteGlasLaenge(a.eingabe.seiten, i, { ...regeln.regeln, glasstaerke }), s.paneele) : null;
                        return s.paneele
                          .map((q, k) => `${BEWEGUNG[q.bewegung]}${b ? ` ${eigenschaftText("mm", b[k]!)}` : ""}${q.fixBreite !== null ? " fix" : ""}${q.fluegel ? ` (Flügel ${q.oeffnet === "aussen" ? "aussen" : "innen"})` : ""}${(() => {
                            const d = [
                              ...PANEEL_AUSWAHL.filter((x) => q[x.feld]).map((x) => `${x.titel} ${texte.get(q[x.feld]!) ?? "?"}`),
                              ...PANEEL_MASSE.filter((x) => q[x.feld] != null).map((x) => `${x.titel} ${eigenschaftText("mm", q[x.feld]!)} mm`),
                              ...(q.zusatzbauteile ?? []).map((b) => zusatzKurz(b, artikel)),
                            ];
                            return d.length ? ` [${d.join(", ")}]` : "";
                          })()}`)
                          .join(" · ");
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Karte>
          {a.eingabe.seiten.some(hatDetails) && (
            <Karte titel="Seiten: weitere Angaben">
              <ul className="flex flex-col gap-2 text-sm" data-seiten-details>
                {a.eingabe.seiten.map((s, i) => {
                  if (!hatDetails(s)) return null;
                  const teile = [
                    ...SEITE_SCHALTER.filter((x) => s[x.feld]).map((x) => x.titel),
                    ...SEITE_MASSE.filter((x) => s[x.feld] != null).map((x) => `${x.titel} ${mm(s[x.feld]!)}`),
                    ...SEITE_ZAEHLER.filter((x) => s[x.feld] != null).map((x) => `${x.titel} ${s[x.feld]}`),
                    ...(s.teillaengenUnten ? [`Teillängen unten ${s.teillaengenUnten.map((t) => eigenschaftText("mm", t)).join(" + ")} mm`] : []),
                    ...(s.teillaengenOben ? [`Teillängen oben ${s.teillaengenOben.map((t) => eigenschaftText("mm", t)).join(" + ")} mm`] : []),
                    ...(s.zusatzbauteile ?? []).map((b) => zusatzKurz(b, artikel)),
                  ];
                  return <li key={i}>{`Seite ${i + 1}: ${teile.join(" · ")}`}</li>;
                })}
              </ul>
            </Karte>
          )}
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
      <Seitenkopf zurueck={<Link href={`/projekte/${p.id}`}>‹ {p.bezeichnung}</Link>} titel={a.bezeichnung}
        unter={<span><span className="font-mono">{p.nummer}</span> · {a.kurztext}</span>}
        aktionen={<Link href={`/projekte/${p.id}/cover/${a.id}/fertigung`} className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Profil- und Sägeliste</Link>}
      />
      {bestellt.length > 0 && (
        <p className="karte mb-6 text-sm text-amber-800">
          Schon bestellt:{" "}
          {bestellt.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ", "}
              <Link href={b.art === "glas" ? `/cover/glasbestellungen/${b.id}` : `/cover/verschlussbestellungen/${b.id}`}>{BESTELLT_ART[b.art]} {b.nummer}</Link>
            </span>
          ))}
          . Änderungen an Massen, Glas oder Verschlüssen ändern diese Bestellungen nicht; bei Bedarf stornieren und neu bestellen.
        </p>
      )}
      {inhalt}
      <div className="mt-6 flex flex-col gap-6">
        {vorkalk && <VorkalkKarte id={a.id} k={vorkalk} offerte={darf(sitzung.rollen, "belege", "bearbeiten")} />}
        <ZuschnittKarte eingabe={a.eingabe} breiten={breiten} namen={{ unten: "Laufprofil unten", oben: "Laufprofil oben" }} />
        <GlasKarte eingabe={a.eingabe} regeln={await glasRegeln(db as unknown as Db)} glasstaerke={glasstaerke} />
        <BearbeitungenKarte
          eingabe={a.eingabe}
          breiten={breiten}
          regeln={await wasserschlitzRegeln(db as unknown as Db)}
          mitWasserschlitzen={[...(await entwaesserungMitWasserschlitzen(db as unknown as Db))]}
          module={await (async () => {
            const [r, m] = [await anlageRegeln(db as unknown as Db), await modulRegeln(db as unknown as Db)];
            return r.ok && m ? { regeln: { ...r.regeln, glasstaerke }, modul: m, scharnier: await scharnierRegeln(db as unknown as Db) } : null;
          })()}
          ecken={await eckRegeln(db as unknown as Db)}
        />
      </div>
    </Rahmen>
  );
}
