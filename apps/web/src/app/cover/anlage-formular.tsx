"use client";

import {
  eigenschaftLesen,
  eigenschaftText,
  paneelAnzahlAutomatisch,
  seiteGlasLaenge,
  seiteAbzugEnden,
  eckenOhneRegel,
  eckAbzug,
  stossKorrektur,
  paneelBreiten,
  anlageGlas,
  type GlasRegeln,
  type GrpEnde,
  AUSFUEHRUNG_AUSWAHL,
  AUSFUEHRUNG_SCHALTER,
  PANEEL_AUSWAHL,
  PANEEL_MASSE,
  SEITE_MASSE,
  SEITE_SCHALTER,
  SEITE_ZAEHLER,
  ZUSATZ_LAGEN,
  leereAusfuehrung,
  teillaengenSumme,
  type SeiteDetails,
  type ZusatzLage,
  type Zusatzbauteil,
  type AnlageAusfuehrung,
  type AusfuehrungAuswahlFeld,
  type AusfuehrungSchalter,
  type AuswahlKategorie,
  type AnlageRegeln,
  type AnlageEingabe,
  type Aufteilung,
  type FluegelRichtung,
  type PaneelBewegung,
} from "@sio/cover";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Status } from "@/components/status";
import { anlageEntfernen, anlageKopierenSichern, anlageSichern, type CoverStatus } from "@/module/cover/aktionen";
import { Anlage3d, type Auswahl } from "./anlage-3d";

const leer: CoverStatus = {};

export interface SystemOption {
  id: string;
  name: string;
  glastypen: { id: string; text: string; glasstaerke: number | null }[];
  untenBreite: number | null;
  untenHoehe: number | null;
  obenBreite: number | null;
  obenHoehe: number | null;
}

export interface AnlageStart {
  id: string;
  bezeichnung: string;
  systemId: string;
  glastypId: string;
  oberflaeche: string;
  bemerkung: string;
  eingabe: AnlageEingabe;
  /** Änderungsstand beim Öffnen (Schutz gegen Überschreiben) */
  stand: string;
}

/** Eintrag einer Auswahlliste, wie ihn das Formular braucht (aktive und die bei dieser Anlage schon gewählten). */
export interface AuswahlOption {
  id: string;
  kategorie: AuswahlKategorie;
  bezeichnung: string;
  aktiv: boolean;
  standard: boolean;
}

/** Neue Anlage: je Auswahlfeld der aktive Standard der Liste, sonst leer. */
function standardAusfuehrung(optionen: AuswahlOption[]): AnlageAusfuehrung {
  const a = leereAusfuehrung();
  for (const d of AUSFUEHRUNG_AUSWAHL) a[d.feld] = optionen.find((o) => o.kategorie === d.kategorie && o.aktiv && o.standard)?.id ?? null;
  return a;
}

/** Ausführung als Texte im Formular; Auswahl und Schalter direkt. */
interface AusfuehrungText {
  anzahl: string;
  lieferdatum: string;
  hoeheLpoAussen: string;
  hoeheBalustrade: string;
  wahl: Record<AusfuehrungAuswahlFeld, string>;
  schalter: Record<AusfuehrungSchalter, boolean>;
}

function ausfuehrungText(a: AnlageAusfuehrung): AusfuehrungText {
  return {
    anzahl: String(a.anzahl),
    lieferdatum: a.lieferdatum ?? "",
    hoeheLpoAussen: zuText(a.hoeheLpoAussen, "mm"),
    hoeheBalustrade: zuText(a.hoeheBalustrade, "mm"),
    wahl: Object.fromEntries(AUSFUEHRUNG_AUSWAHL.map((d) => [d.feld, a[d.feld] ?? ""])) as Record<AusfuehrungAuswahlFeld, string>,
    schalter: Object.fromEntries(AUSFUEHRUNG_SCHALTER.map((d) => [d.feld, a[d.feld]])) as Record<AusfuehrungSchalter, boolean>,
  };
}

function ausfuehrungAus(t: AusfuehrungText): AnlageAusfuehrung {
  const anzahl = t.anzahl.trim();
  const a: AnlageAusfuehrung = {
    ...leereAusfuehrung(),
    anzahl: /^\d+$/.test(anzahl) ? Number(anzahl) : 0,
    lieferdatum: t.lieferdatum || null,
    hoeheLpoAussen: zuZahl(t.hoeheLpoAussen, "mm"),
    hoeheBalustrade: zuZahl(t.hoeheBalustrade, "mm"),
  };
  for (const d of AUSFUEHRUNG_AUSWAHL) a[d.feld] = t.wahl[d.feld] || null;
  for (const d of AUSFUEHRUNG_SCHALTER) a[d.feld] = t.schalter[d.feld];
  return a;
}

interface PaneelText {
  bewegung: PaneelBewegung;
  fluegel: boolean;
  oeffnet: FluegelRichtung | null;
  /** Fixmass als Text; leer = Breite wird aufgeteilt */
  fix: string;
  /** Paneel-Details: Auswahl-Ids (leer = keine) und Masse als Text (leer = nicht angegeben) */
  wahl: Partial<Record<(typeof PANEEL_AUSWAHL)[number]["feld"], string>>;
  masse: Partial<Record<(typeof PANEEL_MASSE)[number]["feld"], string>>;
  zusatz: ZusatzText[];
}

interface SeiteText {
  laenge: string;
  winkel: string;
  wandLinks: string;
  wandRechts: string;
  wandabstand: string;
  /** Korrektur je Stoss (mm); leer = Vorgabewert */
  korrektur: string;
  aufteilung: Aufteilung;
  paneele: PaneelText[];
  /** Abweichend von der Anlage; leer = wie Anlage */
  anordnung: string;
  entwaesserung: string;
  /** Seiten-Reiter (Allgemein-Zusätze, Teillängen, Zusatzbauteile) */
  details: DetailsText;
}

type SeiteSchalter = (typeof SEITE_SCHALTER)[number]["feld"];
type SeiteMass = (typeof SEITE_MASSE)[number]["feld"];
type SeiteZaehler = (typeof SEITE_ZAEHLER)[number]["feld"];

interface ZusatzText {
  /** Artikelnummer, wie AVOR sie tippt; der Server sucht den Artikel */
  nummer: string;
  /** Bezeichnung des gespeicherten Artikels (nur Anzeige) */
  text: string;
  menge: string;
  lage: ZusatzLage;
  pos: string;
  laenge: string;
}

interface DetailsText {
  schalter: Record<SeiteSchalter, boolean>;
  masse: Record<SeiteMass, string>;
  /** leer = automatisch */
  zaehler: Record<SeiteZaehler, string>;
  /** null = automatisch, sonst die Längen von links nach rechts */
  tlUnten: string[] | null;
  tlOben: string[] | null;
  zusatz: ZusatzText[];
}

export type ArtikelTexte = Record<string, { nummer: string; bezeichnung: string }>;

function detailsText(s: SeiteDetails | null, artikel: ArtikelTexte): DetailsText {
  return {
    schalter: Object.fromEntries(SEITE_SCHALTER.map((d) => [d.feld, s?.[d.feld] ?? false])) as Record<SeiteSchalter, boolean>,
    masse: Object.fromEntries(SEITE_MASSE.map((d) => [d.feld, zuText(s?.[d.feld] ?? null, "mm")])) as Record<SeiteMass, string>,
    zaehler: Object.fromEntries(SEITE_ZAEHLER.map((d) => [d.feld, s?.[d.feld] == null ? "" : String(s[d.feld])])) as Record<SeiteZaehler, string>,
    tlUnten: s?.teillaengenUnten ? s.teillaengenUnten.map((x) => zuText(x, "mm")) : null,
    tlOben: s?.teillaengenOben ? s.teillaengenOben.map((x) => zuText(x, "mm")) : null,
    zusatz: zusatzText(s?.zusatzbauteile, artikel),
  };
}

function zusatzText(z: Zusatzbauteil[] | undefined, artikel: ArtikelTexte): ZusatzText[] {
  return (z ?? []).map((b) => ({
    nummer: artikel[b.artikelId]?.nummer ?? "",
    text: artikel[b.artikelId]?.bezeichnung ?? "",
    menge: String(b.menge),
    lage: b.lage,
    pos: zuText(b.positionX, "mm"),
    laenge: zuText(b.laenge, "mm"),
  }));
}

/** Zusatzbauteile mit Artikelnummer (der Server setzt die Artikel-Id). */
const zusatzAus = (z: ZusatzText[]) =>
  z.map((b) => ({
    artikelNummer: b.nummer,
    menge: /^\d+$/.test(b.menge.trim()) ? Number(b.menge.trim()) : 0,
    lage: b.lage,
    positionX: zuZahl(b.pos, "mm"),
    laenge: zuZahl(b.laenge, "mm"),
  }));

/** Zähler: leer = automatisch (null), sonst ganze Zahl; Ungültiges als -1, damit die Prüfung es meldet. */
const zuAnzahl = (t: string) => (t.trim() ? (/^\d+$/.test(t.trim()) ? Number(t.trim()) : -1) : null);

/** Seiten-Reiter für die Eingabe; Zusatzbauteile mit Artikelnummer (der Server setzt die Artikel-Id). */
function detailsAus(d: DetailsText) {
  return {
    ...Object.fromEntries(SEITE_SCHALTER.map((x) => [x.feld, d.schalter[x.feld]])),
    ...Object.fromEntries(SEITE_MASSE.map((x) => [x.feld, zuZahl(d.masse[x.feld], "mm")])),
    ...Object.fromEntries(SEITE_ZAEHLER.map((x) => [x.feld, zuAnzahl(d.zaehler[x.feld])])),
    teillaengenUnten: d.tlUnten ? d.tlUnten.map((t) => zuZahl(t, "mm") ?? -1) : null,
    teillaengenOben: d.tlOben ? d.tlOben.map((t) => zuZahl(t, "mm") ?? -1) : null,
    zusatzbauteile: zusatzAus(d.zusatz),
    // artikelNummer statt artikelId: der Server löst die Nummer vor dem Prüfen auf (zusatzNummernAufloesen)
  } as unknown as SeiteDetails;
}

const BEWEGUNG_TEXT: Record<PaneelBewegung, string> = { fest: "fest", links: "schiebt nach links", rechts: "schiebt nach rechts" };
const BEWEGUNG_KURZ: Record<PaneelBewegung, string> = { fest: "fest", links: "← links", rechts: "→ rechts" };

const zuText = (v: number | null, einheit: "mm" | "grad") => (v === null ? "" : eigenschaftText(einheit, v));
/**
 * Leeres Feld = null, ungültige Eingabe = ein Wert ausserhalb des gültigen Bereichs (die Prüfung meldet ihn dann,
 * statt ihn zu verschlucken). Beim Knickwinkel sind negative Werte gültig, daher dort ein grosser Wert.
 */
const zuZahl = (t: string, einheit: "mm" | "grad", ungueltig = -1): number | null => (t.trim() ? (eigenschaftLesen(einheit, t) ?? ungueltig) : null);
const UNGUELTIGER_KNICK = 99999;
const mmText = (zehntel: number) => `${eigenschaftText("mm", zehntel)} mm`;

const neuesPaneel = (): PaneelText => ({ bewegung: "fest", fluegel: false, oeffnet: null, fix: "", wahl: {}, masse: {}, zusatz: [] });
const neueSeite = (): SeiteText => ({ laenge: "", winkel: "90", wandLinks: "", wandRechts: "", wandabstand: "", korrektur: "", aufteilung: "automatisch", paneele: [neuesPaneel()], anordnung: "", entwaesserung: "", details: detailsText(null, {}) });

/** Fixmass eines Paneels in Zehntelmillimetern, null wenn frei oder ungültig. */
const fixWert = (p: PaneelText) => {
  const z = zuZahl(p.fix, "mm");
  return z !== null && z > 0 ? z : null;
};

/** Passt die Anzahl Paneele an: hinten anhängen oder hinten freie Paneele wegnehmen (Fixmass-Paneele bleiben). */
function aufAnzahl(paneele: PaneelText[], n: number): PaneelText[] {
  const neu = [...paneele];
  while (neu.length < n) neu.push(neuesPaneel());
  for (let i = neu.length - 1; neu.length > n && i >= 0; i--) if (!neu[i]!.fix.trim()) neu.splice(i, 1);
  while (neu.length > n) neu.pop();
  return neu;
}

/** Bei automatischer Aufteilung die Anzahl nach Länge und Fixmassen nachführen. */
function abgleichen(s: SeiteText, regeln: AnlageRegeln, abzugEnden: number): SeiteText {
  if (s.aufteilung !== "automatisch") return s;
  const laenge = zuZahl(s.laenge, "mm");
  const eigen = zuZahl(s.korrektur, "mm");
  if (laenge === null || laenge <= 0 || (eigen !== null && eigen < 0)) return s;
  const fix = s.paneele.map(fixWert).filter((x): x is number => x !== null);
  return { ...s, paneele: aufAnzahl(s.paneele, paneelAnzahlAutomatisch(laenge - abzugEnden, fix, regeln.paneelMaxBreite, eigen ?? regeln.korrekturJeStoss, regeln.grpUeberstand)) };
}

function eingabeAus(hoehe: string, seiten: SeiteText[], ausfuehrung: AusfuehrungText): AnlageEingabe {
  return {
    hoehe: zuZahl(hoehe, "mm") ?? 0,
    ausfuehrung: ausfuehrungAus(ausfuehrung),
    seiten: seiten.map((s, i) => {
      const erste = i === 0;
      const letzte = i === seiten.length - 1;
      return {
        laenge: zuZahl(s.laenge, "mm") ?? 0,
        winkelNaechste: letzte ? null : (zuZahl(s.winkel, "grad", UNGUELTIGER_KNICK) ?? UNGUELTIGER_KNICK),
        wandLinks: erste ? zuZahl(s.wandLinks, "grad") : null,
        wandRechts: letzte ? zuZahl(s.wandRechts, "grad") : null,
        wandabstand: erste || letzte ? zuZahl(s.wandabstand, "mm") : null,
        korrekturJeStoss: zuZahl(s.korrektur, "mm"),
        aufteilung: s.aufteilung,
        paneele: s.paneele.map((p) => ({
          bewegung: p.bewegung,
          fixBreite: zuZahl(p.fix, "mm"),
          fluegel: p.fluegel,
          oeffnet: p.fluegel ? (p.oeffnet ?? "innen") : null,
          ...Object.fromEntries(PANEEL_AUSWAHL.filter((d) => p.wahl[d.feld]).map((d) => [d.feld, p.wahl[d.feld]!])),
          ...Object.fromEntries(
            PANEEL_MASSE.filter((d) => p.masse[d.feld]?.trim() && (p.fluegel || !d.nurFluegel)).map((d) => [d.feld, zuZahl(p.masse[d.feld]!, "mm")]),
          ),
          ...(p.zusatz.length ? { zusatzbauteile: zusatzAus(p.zusatz) as unknown as Zusatzbauteil[] } : {}),
        })),
        anordnungUnten: s.anordnung || null,
        entwaesserung: s.entwaesserung || null,
        ...detailsAus(s.details),
      };
    }),
  };
}

/** Einträge der Struktur: flach wie ein Baum, nicht als Knopf-Pille. */
const baum = (aktiv: boolean, extra = "") =>
  `w-full justify-start rounded-md border-0 px-2 py-1 text-left shadow-none ${aktiv ? "bg-blue-100 hover:bg-blue-100" : "bg-transparent"} ${extra}`;

function Feld({ titel, wert, setzen, einheit, hilfe, breit = "w-28" }: { titel: string; wert: string; setzen: (v: string) => void; einheit: string; hilfe?: string; breit?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm" title={hilfe}>
      {`${titel} (${einheit})`}
      <input inputMode="decimal" value={wert} onChange={(e) => setzen(e.target.value)} className={breit} />
      {hilfe && <span className="text-xs text-neutral-500">{hilfe}</span>}
    </label>
  );
}

export function AnlageFormular({
  projektId,
  systeme,
  start,
  regeln: regelnBasis,
  auswahl: optionen,
  artikel = {},
  glasRegeln = null,
}: {
  projektId: string;
  systeme: SystemOption[];
  start: AnlageStart | null;
  regeln: AnlageRegeln;
  auswahl: AuswahlOption[];
  /** Artikel der gespeicherten Zusatzbauteile */
  artikel?: ArtikelTexte;
  /** Regeln für Glas- und GRP-Masse (Anzeige beim angewählten GRP); null = Vorgabe fehlt */
  glasRegeln?: GlasRegeln | null;
}) {
  const [status, aktion, laeuft] = useActionState(anlageSichern, leer);
  const [loeschStatus, loeschen, loeschLaeuft] = useActionState(anlageEntfernen, leer);
  const [kopieStatus, kopieren, kopieLaeuft] = useActionState(anlageKopierenSichern, leer);
  const [systemId, setSystemId] = useState(start?.systemId ?? (systeme.length === 1 ? systeme[0]!.id : ""));
  const [glastypId, setGlastypId] = useState(start?.glastypId ?? "");
  // Alle Felder gesteuert: React setzt ein Formular nach dem Absenden zurück, auch wenn der Server einen Fehler meldet.
  const [bezeichnung, setBezeichnung] = useState(start?.bezeichnung ?? "");
  // frühere Freitext-Angabe (vor den Auswahllisten); bleibt gespeichert, bis jemand sie leert
  const [oberflaeche, setOberflaeche] = useState(start?.oberflaeche ?? "");
  const [ausfuehrung, setAusfuehrung] = useState<AusfuehrungText>(ausfuehrungText(start?.eingabe.ausfuehrung ?? standardAusfuehrung(optionen)));
  const [bemerkung, setBemerkung] = useState(start?.bemerkung ?? "");
  const [hoehe, setHoehe] = useState(start ? zuText(start.eingabe.hoehe, "mm") : "");
  const [seiten, setSeiten] = useState<SeiteText[]>(
    start
      ? start.eingabe.seiten.map((s) => ({
          laenge: zuText(s.laenge, "mm"),
          winkel: zuText(s.winkelNaechste, "grad") || "90",
          wandLinks: zuText(s.wandLinks, "grad"),
          wandRechts: zuText(s.wandRechts, "grad"),
          wandabstand: zuText(s.wandabstand, "mm"),
          korrektur: zuText(s.korrekturJeStoss, "mm"),
          aufteilung: s.aufteilung,
          paneele: s.paneele.map((p) => ({
            bewegung: p.bewegung,
            fluegel: p.fluegel,
            oeffnet: p.oeffnet,
            fix: zuText(p.fixBreite, "mm"),
            wahl: Object.fromEntries(PANEEL_AUSWAHL.map((d) => [d.feld, p[d.feld] ?? ""])),
            masse: Object.fromEntries(PANEEL_MASSE.map((d) => [d.feld, zuText(p[d.feld] ?? null, "mm")])),
            zusatz: zusatzText(p.zusatzbauteile, artikel),
          })),
          anordnung: s.anordnungUnten ?? "",
          entwaesserung: s.entwaesserung ?? "",
          details: detailsText(s, artikel),
        }))
      : [neueSeite()],
  );
  const [auswahl, setAuswahl] = useState<Auswahl>(start ? null : { seite: 1 });
  const [reiter, setReiter] = useState<Reiter>("allgemein");

  const system = systeme.find((s) => s.id === systemId);
  const eingabe = useMemo(() => eingabeAus(hoehe, seiten, ausfuehrung), [hoehe, seiten, ausfuehrung]);
  const ausf = (f: (a: AusfuehrungText) => AusfuehrungText) => setAusfuehrung((alt) => f(alt));
  const masse = useMemo(
    () => ({
      untenBreite: system?.untenBreite ?? null,
      untenHoehe: system?.untenHoehe ?? null,
      obenBreite: system?.obenBreite ?? null,
      obenHoehe: system?.obenHoehe ?? null,
      glasstaerke: system?.glastypen.find((g) => g.id === glastypId)?.glasstaerke ?? null,
    }),
    [system, glastypId],
  );

  // Glasstärke des gewählten Glastyps gehört zu den Regeln (Glasabzug an Ecken nach aussen)
  const regeln = useMemo(() => ({ ...regelnBasis, glasstaerke: masse.glasstaerke }), [regelnBasis, masse.glasstaerke]);
  const glasRegelnMitGlas = useMemo(() => (glasRegeln ? { ...glasRegeln, glasstaerke: masse.glasstaerke } : null), [glasRegeln, masse.glasstaerke]);

  const seiteAendern = (i: number, f: (s: SeiteText) => SeiteText) =>
    setSeiten((alt) => {
      const neu = alt.map((s, j) => (j === i ? f(s) : s));
      const e = eingabeAus(hoehe, neu, ausfuehrung).seiten;
      return neu.map((s, j) => (j === i ? abgleichen(s, regeln, seiteAbzugEnden(e, j, regeln)) : s));
    });
  const paneelAendern = (i: number, k: number, f: (p: PaneelText) => PaneelText) =>
    seiteAendern(i, (s) => ({ ...s, paneele: s.paneele.map((p, j) => (j === k ? f(p) : p)) }));
  const breitenVon = (i: number) => {
    const s = eingabe.seiten[i];
    return s ? paneelBreiten(seiteGlasLaenge(eingabe.seiten, i, regeln), s.paneele) : null;
  };

  const glas = useMemo(() => {
    if (!glasRegelnMitGlas) return null;
    try {
      return anlageGlas(eingabe, glasRegelnMitGlas);
    } catch {
      return null;
    }
  }, [eingabe, glasRegelnMitGlas]);

  const si = auswahl ? auswahl.seite - 1 : -1;
  const seite = si >= 0 ? seiten[si] : undefined;
  const pk = auswahl?.paneel !== undefined ? auswahl.paneel - 1 : -1;
  const paneel = seite && pk >= 0 ? seite.paneele[pk] : undefined;

  return (
    <form action={aktion} className="flex flex-col gap-6">
      {start && <input type="hidden" name="id" value={start.id} />}
      {start && <input type="hidden" name="stand" value={status.stand ?? start.stand} />}
      <input type="hidden" name="projektId" value={projektId} />
      <input type="hidden" name="eingabe" value={JSON.stringify(eingabe)} />

      <div className="karte flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Bezeichnung
          <input name="bezeichnung" required value={bezeichnung} onChange={(e) => setBezeichnung(e.target.value)} placeholder="z. B. Wintergarten Süd" className="w-64" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          System
          <select name="systemId" value={systemId} onChange={(e) => { setSystemId(e.target.value); setGlastypId(""); }} required className="w-48">
            <option value="">wählen</option>
            {systeme.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Glastyp
          <select name="glastypId" value={glastypId} onChange={(e) => setGlastypId(e.target.value)} required className="w-64" disabled={!system}>
            <option value="">wählen</option>
            {system?.glastypen.map((g) => <option key={g.id} value={g.id}>{g.text}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm" title="Höhe wie im Ci40-Feld «Höhe»; Element- und Glashöhe werden mit Vorgabewerten abgezogen">
          Höhe (mm)
          <input inputMode="decimal" value={hoehe} onChange={(e) => setHoehe(e.target.value)} className="w-28" />
        </label>
        <label className="flex flex-col gap-1 text-sm" title="Anzahl gleicher Anlagen">
          Anzahl
          <input inputMode="numeric" aria-label="Anzahl" value={ausfuehrung.anzahl} onChange={(e) => ausf((a) => ({ ...a, anzahl: e.target.value }))} className="w-20" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Lieferdatum
          <input type="date" aria-label="Lieferdatum" value={ausfuehrung.lieferdatum} onChange={(e) => ausf((a) => ({ ...a, lieferdatum: e.target.value }))} className="w-40" />
        </label>
        <input type="hidden" name="oberflaeche" value={oberflaeche} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[13rem_minmax(0,1fr)_21rem]">
        {/* Struktur wie in Ci40: Anlage > Seiten > Paneele */}
        <nav className="karte flex flex-col gap-1 self-start p-3 text-sm" aria-label="Struktur" data-struktur>
          <span className="mb-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">Struktur</span>
          <button type="button" data-neutral data-wahl="anlage" onClick={() => setAuswahl(null)} className={baum(auswahl === null, "font-semibold")}>
            {bezeichnung || "Anlage"}
          </button>
          {seiten.map((s, i) => {
            const b = breitenVon(i);
            return (
              <div key={i} className="flex flex-col pl-2">
                <button
                  type="button"
                  data-neutral
                  data-wahl={`s${i + 1}`}
                  onClick={() => setAuswahl({ seite: i + 1 })}
                  className={baum(auswahl?.seite === i + 1 && auswahl.paneel === undefined)}
                >
                  {`Seite ${i + 1}`}
                  <span className="ml-1 text-neutral-500">{s.laenge ? `${s.laenge} mm` : ""}</span>
                </button>
                {s.paneele.map((p, k) => (
                  <button
                    key={k}
                    type="button"
                    data-neutral
                    data-wahl={`s${i + 1}p${k + 1}`}
                    onClick={() => setAuswahl({ seite: i + 1, paneel: k + 1 })}
                    className={baum(auswahl?.seite === i + 1 && auswahl.paneel === k + 1, "ml-3 w-[calc(100%-0.75rem)] py-0.5 text-xs")}
                  >
                    <span className={p.fluegel ? "text-marke-700" : ""}>{`${k + 1} ${BEWEGUNG_KURZ[p.bewegung]}`}</span>
                    <span className="ml-1 text-neutral-500">
                      {b ? `${eigenschaftText("mm", b[k]!)}` : ""}
                      {p.fix.trim() ? " fix" : ""}
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
          <button type="button" data-neutral className="mt-2 text-sm" onClick={() => { setSeiten((alt) => [...alt, neueSeite()]); setAuswahl({ seite: seiten.length + 1 }); }}>
            + Seite
          </button>
        </nav>

        <div className="karte p-3">
          <Anlage3d eingabe={eingabe} masse={masse} auswahl={auswahl} onWahl={setAuswahl} hoehe="h-[34rem]" />
        </div>

        {/* Eigenschaften des gewählten Elements */}
        <div className="karte flex flex-col gap-4 self-start" data-eigenschaften>
          {!seite && (
            <>
              <h3 className="text-base font-semibold tracking-tight">Anlage</h3>
              <p className="text-sm text-neutral-600">
                {`${seiten.length} ${seiten.length === 1 ? "Seite" : "Seiten"}, ${seiten.reduce((n, s) => n + s.paneele.length, 0)} Paneele. Seite oder Paneel in der Struktur oder im 3D anklicken, um es zu bearbeiten.`}
              </p>
              <p className="text-xs text-neutral-500">{`Automatische Aufteilung: Glas höchstens ${mmText(regeln.paneelMaxBreite)} breit; je Elementstoss werden ${mmText(regeln.korrekturJeStoss)}, je Paneel 2 × ${mmText(regeln.grpUeberstand)} Überstand GRP, je Ende der Anlage ${mmText(regeln.luftWandende)} Luft und je Ecke der Eckabzug (90°: ${mmText(eckAbzug(900, regeln) ?? 0)}) abgezogen (Vorgabewerte).`}</p>
              {eckenOhneRegel(eingabe.seiten, regeln).map((h) => (
                <p key={h} className="text-xs text-amber-700" data-ecke-offen>
                  {h}
                </p>
              ))}
              <Ausfuehrung t={ausfuehrung} setzen={ausf} optionen={optionen} />
              {oberflaeche && (
                <p className="text-xs text-neutral-600">
                  {`Frühere Angabe Oberfläche: «${oberflaeche}». `}
                  <button type="button" data-neutral className="text-xs" onClick={() => setOberflaeche("")}>entfernen</button>
                </p>
              )}
            </>
          )}

          {seite && !paneel && (
            <>
              <h3 className="text-base font-semibold tracking-tight">{`Seite ${si + 1}`}</h3>
              <div className="flex gap-1 rounded-lg bg-neutral-100 p-1 text-sm" role="tablist" aria-label="Reiter der Seite">
                {REITER.map((r) => (
                  <button
                    key={r.reiter}
                    type="button"
                    role="tab"
                    aria-selected={reiter === r.reiter}
                    data-neutral
                    data-reiter={r.reiter}
                    onClick={() => setReiter(r.reiter)}
                    className={`flex-1 rounded-md border-0 px-2 py-1 shadow-none ${reiter === r.reiter ? "bg-white font-medium" : "bg-transparent"}`}
                  >
                    {r.titel}
                  </button>
                ))}
              </div>
              {reiter === "teillaengen" && <Teillaengen seite={seite} setzen={(f) => seiteAendern(si, (x) => ({ ...x, details: f(x.details) }))} />}
              {reiter === "zusatz" && (
                <Zusatzbauteile liste={seite.details.zusatz} lage="unten" setzen={(f) => seiteAendern(si, (x) => ({ ...x, details: { ...x.details, zusatz: f(x.details.zusatz) } }))} />
              )}
              {reiter === "allgemein" && (
              <>
              <div className="flex flex-wrap gap-3">
                <Feld titel="Länge" einheit="mm" hilfe="Aussenmass der Anlage" wert={seite.laenge} setzen={(v) => seiteAendern(si, (x) => ({ ...x, laenge: v }))} />
                {si < seiten.length - 1 && (
                  <Feld titel="Knick zur nächsten Seite" einheit="°" hilfe="0 = gerade, 90 = Ecke nach innen, negativ = nach aussen" wert={seite.winkel} setzen={(v) => seiteAendern(si, (x) => ({ ...x, winkel: v }))} />
                )}
                {si === 0 && <Feld titel="Wand links" einheit="°" hilfe="leer = kein Wandanschluss" wert={seite.wandLinks} setzen={(v) => seiteAendern(si, (x) => ({ ...x, wandLinks: v }))} />}
                {si === seiten.length - 1 && <Feld titel="Wand rechts" einheit="°" hilfe="leer = kein Wandanschluss" wert={seite.wandRechts} setzen={(v) => seiteAendern(si, (x) => ({ ...x, wandRechts: v }))} />}
                {(si === 0 || si === seiten.length - 1) && (
                  <Feld titel="Wandabstand" einheit="mm" wert={seite.wandabstand} setzen={(v) => seiteAendern(si, (x) => ({ ...x, wandabstand: v }))} />
                )}
                <Feld
                  titel="Korrektur je Stoss"
                  einheit="mm"
                  hilfe={`leer = Vorgabe ${mmText(regeln.korrekturJeStoss)}, wird je Elementstoss von der Länge abgezogen`}
                  wert={seite.korrektur}
                  setzen={(v) => seiteAendern(si, (x) => ({ ...x, korrektur: v }))}
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <Abweichung titel="Anordnung LP unten" kategorie="anordnung" wert={seite.anordnung} anlage={ausfuehrung.wahl.anordnungUnten} optionen={optionen} setzen={(v) => seiteAendern(si, (x) => ({ ...x, anordnung: v }))} />
                <Abweichung titel="Entwässerung" kategorie="entwaesserung" wert={seite.entwaesserung} anlage={ausfuehrung.wahl.entwaesserung} optionen={optionen} setzen={(v) => seiteAendern(si, (x) => ({ ...x, entwaesserung: v }))} />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-sm">
                  Aufteilung
                  <select value={seite.aufteilung} onChange={(e) => seiteAendern(si, (x) => ({ ...x, aufteilung: e.target.value as Aufteilung }))}>
                    <option value="automatisch">{`automatisch (max. ${eigenschaftText("mm", regeln.paneelMaxBreite)} mm)`}</option>
                    <option value="anzahl">Anzahl eingeben</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  Anzahl Paneele
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={seite.paneele.length}
                    disabled={seite.aufteilung === "automatisch"}
                    onChange={(e) => {
                      const n = Math.min(30, Math.max(1, Number(e.target.value) || 1));
                      seiteAendern(si, (x) => ({ ...x, paneele: aufAnzahl(x.paneele, n) }));
                    }}
                    className="w-20"
                  />
                </label>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="pr-2">Nr.</th>
                    <th className="pr-2">Bewegung</th>
                    <th className="text-right">Breite</th>
                  </tr>
                </thead>
                <tbody>
                  {seite.paneele.map((p, k) => {
                    const b = breitenVon(si);
                    return (
                      <tr key={k} className="cursor-pointer hover:bg-neutral-50" onClick={() => setAuswahl({ seite: si + 1, paneel: k + 1 })}>
                        <td className="pr-2">{k + 1}</td>
                        <td className={`pr-2 ${p.fluegel ? "text-marke-700" : ""}`}>{`${BEWEGUNG_KURZ[p.bewegung]}${p.fluegel ? ", Flügel" : ""}`}</td>
                        <td className="text-right">{b ? `${mmText(b[k]!)}${p.fix.trim() ? " fix" : ""}` : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <SeiteAllgemein d={seite.details} setzen={(f) => seiteAendern(si, (x) => ({ ...x, details: f(x.details) }))} />
              {seiten.length > 1 && (
                <button
                  type="button"
                  data-neutral
                  className="self-start text-sm"
                  onClick={() => {
                    setSeiten((alt) => alt.filter((_, j) => j !== si));
                    setAuswahl(null);
                  }}
                >
                  Seite entfernen
                </button>
              )}
              </>
              )}
            </>
          )}

          {seite && paneel && auswahl?.grp && (
            <GrpEigenschaften
              seite={si + 1}
              paneel={pk + 1}
              lage={auswahl.grp}
              masse={glas?.[si]?.paneele?.[pk] ?? null}
              offen={glasRegeln ? (glas?.[si]?.offen ?? []) : ["Vorgabewerte für Glas und GRP fehlen."]}
              farbe={optionen.find((o) => o.id === ausfuehrung.wahl[auswahl.grp === "oben" ? "oberflaecheGrpOben" : "oberflaecheGrpUnten"])?.bezeichnung ?? null}
              waehlen={setAuswahl}
            />
          )}

          {seite && paneel && !auswahl?.grp && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold tracking-tight">{`Seite ${si + 1}, Paneel ${pk + 1}`}</h3>
                <span className="flex gap-1">
                  <button type="button" data-neutral aria-label="voriges Paneel" disabled={pk === 0} onClick={() => setAuswahl({ seite: si + 1, paneel: pk })}>‹</button>
                  <button type="button" data-neutral aria-label="nächstes Paneel" disabled={pk === seite.paneele.length - 1} onClick={() => setAuswahl({ seite: si + 1, paneel: pk + 2 })}>›</button>
                </span>
              </div>
              <label className="flex flex-col gap-1 text-sm">
                Bewegung
                <select aria-label="Bewegung" value={paneel.bewegung} onChange={(e) => paneelAendern(si, pk, (x) => ({ ...x, bewegung: e.target.value as PaneelBewegung }))}>
                  {(Object.keys(BEWEGUNG_TEXT) as PaneelBewegung[]).map((b) => <option key={b} value={b}>{BEWEGUNG_TEXT[b]}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={paneel.fluegel} onChange={(e) => paneelAendern(si, pk, (x) => ({ ...x, fluegel: e.target.checked, oeffnet: e.target.checked ? (x.oeffnet ?? "innen") : null }))} />
                  Öffnungsflügel
                </label>
                {paneel.fluegel && (
                  <select aria-label="öffnet" value={paneel.oeffnet ?? "innen"} onChange={(e) => paneelAendern(si, pk, (x) => ({ ...x, oeffnet: e.target.value as FluegelRichtung }))}>
                    <option value="innen">öffnet nach innen</option>
                    <option value="aussen">öffnet nach aussen</option>
                  </select>
                )}
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={paneel.fix.trim() !== ""}
                    onChange={(e) => {
                      const jetzt = breitenVon(si)?.[pk];
                      paneelAendern(si, pk, (x) => ({ ...x, fix: e.target.checked ? (jetzt ? eigenschaftText("mm", jetzt) : "800") : "" }));
                    }}
                  />
                  Breite fix
                </label>
                {paneel.fix.trim() !== "" && (
                  <Feld titel="Fixmass" einheit="mm" hilfe="Die übrigen Paneele teilen sich den Rest." wert={paneel.fix} setzen={(v) => paneelAendern(si, pk, (x) => ({ ...x, fix: v }))} />
                )}
                <span className="text-neutral-600">{`Breite: ${(() => { const b = breitenVon(si); return b ? mmText(b[pk]!) : "–"; })()} (ohne Abzüge)`}</span>
              </div>
              <div className="flex flex-col gap-3 border-t border-neutral-200 pt-3" data-paneel-details>
                <h4 className="text-sm font-semibold">Details</h4>
                {PANEEL_AUSWAHL.map((d) => {
                  const wert = paneel.wahl[d.feld] ?? "";
                  const liste = optionen.filter((o) => o.kategorie === d.kategorie && (o.aktiv || o.id === wert));
                  return (
                    <label key={d.feld} className="flex flex-col gap-1 text-sm">
                      {d.titel}
                      <select aria-label={d.titel} value={wert} onChange={(e) => paneelAendern(si, pk, (x) => ({ ...x, wahl: { ...x.wahl, [d.feld]: e.target.value } }))}>
                        <option value="">{liste.length ? "–" : "– (Liste leer)"}</option>
                        {liste.map((o) => <option key={o.id} value={o.id}>{o.aktiv ? o.bezeichnung : `${o.bezeichnung} (inaktiv)`}</option>)}
                      </select>
                    </label>
                  );
                })}
                <div className="flex flex-wrap gap-3">
                  {PANEEL_MASSE.filter((d) => paneel.fluegel || !d.nurFluegel).map((d) => (
                    <Feld
                      key={d.feld}
                      titel={d.titel}
                      einheit="mm"
                      hilfe={d.hilfe}
                      wert={paneel.masse[d.feld] ?? ""}
                      setzen={(v) => paneelAendern(si, pk, (x) => ({ ...x, masse: { ...x.masse, [d.feld]: v } }))}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 text-sm">
                <span className="font-semibold">GRP</span>
                {(["oben", "unten"] as const).map((l) => (
                  <button key={l} type="button" data-neutral className="text-sm" onClick={() => setAuswahl({ seite: si + 1, paneel: pk + 1, grp: l })}>
                    {`GRP ${l}`}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-3 border-t border-neutral-200 pt-3" data-paneel-zusatz>
                <h4 className="text-sm font-semibold">Zusatzbauteile</h4>
                <Zusatzbauteile liste={paneel.zusatz} lage="paneel" setzen={(f) => paneelAendern(si, pk, (x) => ({ ...x, zusatz: f(x.zusatz) }))} />
              </div>
              <button type="button" data-neutral className="self-start text-sm" onClick={() => setAuswahl({ seite: si + 1 })}>
                ‹ zur Seite
              </button>
            </>
          )}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Bemerkung
        <textarea name="bemerkung" rows={2} value={bemerkung} onChange={(e) => setBemerkung(e.target.value)} />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={laeuft}>{start ? "Speichern" : "Anlage anlegen"}</button>
        <Status s={status} />
        {start && (
          <button
            type="submit"
            formAction={kopieren}
            formNoValidate
            data-neutral
            disabled={kopieLaeuft}
            className="ml-auto text-sm"
            title="Legt eine Kopie im selben Projekt an (wie gespeichert, ohne ungespeicherte Änderungen) und öffnet sie."
          >
            Anlage kopieren
          </button>
        )}
        <Status s={kopieStatus} />
        {start && (
          <button type="submit" formAction={loeschen} formNoValidate data-neutral disabled={loeschLaeuft} className="text-sm">
            Anlage löschen
          </button>
        )}
        <Status s={loeschStatus} />
      </div>
      <p className="text-xs text-neutral-500">
        Eingaben nach Ci40, Bedeutung teils noch zu bestätigen (offene Frage 35). Breiten ohne Abzüge für Profile, Fugen und Ecken: die folgen mit der Massberechnung (C3).
      </p>
    </form>
  );
}

const winkelText = (e: GrpEnde | null) => (e ? `${eigenschaftText("grad", e.winkel)}°` : "offen");

/** Eigenschaften eines angewählten GRP wie in Ci40: Länge innen/aussen und Schnittwinkel (nur Anzeige, gerechnet aus Vorgaben). */
function GrpEigenschaften({
  seite,
  paneel,
  lage,
  masse,
  offen,
  farbe,
  waehlen,
}: {
  seite: number;
  paneel: number;
  lage: "oben" | "unten";
  masse: { grp: number | null; grpAussen: number | null; grpLinks: GrpEnde | null; grpRechts: GrpEnde | null } | null;
  offen: string[];
  farbe: string | null;
  waehlen: (a: Auswahl) => void;
}) {
  const zeilen: [string, string][] = [
    ["Lage", lage === "oben" ? "oben" : "unten"],
    ["Farbe", farbe ?? "–"],
    ["Länge innen", masse?.grp != null ? mmText(masse.grp) : "offen"],
    ["Länge aussen", masse?.grpAussen != null ? mmText(masse.grpAussen) : "offen"],
    ["Winkel links", winkelText(masse?.grpLinks ?? null)],
    ["Winkel rechts", winkelText(masse?.grpRechts ?? null)],
  ];
  const hinweis = offen.filter((t) => t.startsWith(`Paneel ${paneel}:`) || !t.startsWith("Paneel "));
  return (
    <div className="flex flex-col gap-3" data-grp-eigenschaften>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold tracking-tight">{`Seite ${seite}, Paneel ${paneel}, GRP ${lage}`}</h3>
        <button type="button" data-neutral className="text-sm" onClick={() => waehlen({ seite, paneel, grp: lage === "oben" ? "unten" : "oben" })}>
          {lage === "oben" ? "GRP unten" : "GRP oben"}
        </button>
      </div>
      <table className="text-sm">
        <tbody>
          {zeilen.map(([k, v]) => (
            <tr key={k} className="border-b border-neutral-100">
              <td className="py-1 pr-3 text-neutral-500">{k}</td>
              <td className="py-1 text-right tabular-nums" data-grp-wert={k}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {hinweis.map((t) => <p key={t} className="text-xs text-amber-700">{t}</p>)}
      <p className="text-xs text-neutral-500">
        Nur zur Kontrolle, gerechnet aus den Vorgabewerten (Glasbreite + Überstand je Ende; aussen = innen + GRP-Tiefe am Schnitt / tan Winkel). Oben und unten sind gleich lang.
      </p>
      <button type="button" data-neutral className="self-start text-sm" onClick={() => waehlen({ seite, paneel })}>
        ‹ zum Paneel
      </button>
    </div>
  );
}

/** Ausführung der Anlage im Eigenschaftenfeld: Höhen, Auswahlen aus den Listen, Schalter (Ci40-Auftragsmaske). */
function Ausfuehrung({ t, setzen, optionen }: { t: AusfuehrungText; setzen: (f: (a: AusfuehrungText) => AusfuehrungText) => void; optionen: AuswahlOption[] }) {
  const leer = AUSFUEHRUNG_AUSWAHL.filter((d) => !optionen.some((o) => o.kategorie === d.kategorie && o.aktiv));
  return (
    <div className="flex flex-col gap-3 border-t border-neutral-200 pt-3" data-ausfuehrung>
      <h4 className="text-sm font-semibold">Ausführung</h4>
      <div className="flex flex-wrap gap-3">
        <Feld titel="Höhe LP oben aussen" einheit="mm" hilfe="leer = nicht angegeben" wert={t.hoeheLpoAussen} setzen={(v) => setzen((a) => ({ ...a, hoeheLpoAussen: v }))} />
        <Feld titel="Höhe Balustrade" einheit="mm" hilfe="leer = keine" wert={t.hoeheBalustrade} setzen={(v) => setzen((a) => ({ ...a, hoeheBalustrade: v }))} />
      </div>
      <div className="grid grid-cols-1 gap-2">
        {AUSFUEHRUNG_AUSWAHL.map((d) => {
          const liste = optionen.filter((o) => o.kategorie === d.kategorie && (o.aktiv || o.id === t.wahl[d.feld]));
          return (
            <label key={d.feld} className="flex flex-col gap-1 text-sm">
              {d.titel}
              <select aria-label={d.titel} value={t.wahl[d.feld]} onChange={(e) => setzen((a) => ({ ...a, wahl: { ...a.wahl, [d.feld]: e.target.value } }))}>
                <option value="">{liste.length ? "–" : "– (Liste leer)"}</option>
                {liste.map((o) => <option key={o.id} value={o.id}>{o.aktiv ? o.bezeichnung : `${o.bezeichnung} (inaktiv)`}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      <div className="flex flex-col gap-1 text-sm">
        {AUSFUEHRUNG_SCHALTER.map((d) => (
          <label key={d.feld} className="flex items-center gap-2">
            <input type="checkbox" checked={t.schalter[d.feld]} onChange={(e) => setzen((a) => ({ ...a, schalter: { ...a.schalter, [d.feld]: e.target.checked } }))} />
            {d.titel}
          </label>
        ))}
      </div>
      {leer.length > 0 && (
        <p className="text-xs text-neutral-500">
          {"Leere Listen werden unter "}
          <Link href="/cover/auswahl">COVER-Auswahllisten</Link>
          {" gepflegt."}
        </p>
      )}
    </div>
  );
}

/** Auswahl, die von der Anlage abweichen darf: leer = wie Anlage (mit dem Wert der Anlage in Klammern). */
function Abweichung({
  titel,
  kategorie,
  wert,
  anlage,
  optionen,
  setzen,
}: {
  titel: string;
  kategorie: AuswahlKategorie;
  wert: string;
  anlage: string;
  optionen: AuswahlOption[];
  setzen: (v: string) => void;
}) {
  const liste = optionen.filter((o) => o.kategorie === kategorie && (o.aktiv || o.id === wert));
  const anlageText = optionen.find((o) => o.id === anlage)?.bezeichnung ?? "–";
  return (
    <label className="flex flex-col gap-1 text-sm">
      {titel}
      <select aria-label={titel} value={wert} onChange={(e) => setzen(e.target.value)} className="w-56">
        <option value="">{`wie Anlage (${anlageText})`}</option>
        {liste.map((o) => <option key={o.id} value={o.id}>{o.aktiv ? o.bezeichnung : `${o.bezeichnung} (inaktiv)`}</option>)}
      </select>
    </label>
  );
}

type Reiter = "allgemein" | "teillaengen" | "zusatz";
const REITER: readonly { reiter: Reiter; titel: string }[] = [
  { reiter: "allgemein", titel: "Allgemein" },
  { reiter: "teillaengen", titel: "Teillängen" },
  { reiter: "zusatz", titel: "Zusatzbauteile" },
];
type DetailsSetzen = (f: (d: DetailsText) => DetailsText) => void;

/** Weitere Angaben der Seite wie Ci40 (Eckmontage, Überstand, Wasserschlitze, Zähler). */
function SeiteAllgemein({ d, setzen }: { d: DetailsText; setzen: DetailsSetzen }) {
  return (
    <div className="flex flex-col gap-3 border-t border-neutral-200 pt-3" data-seite-allgemein>
      <div className="flex flex-col gap-1 text-sm">
        {SEITE_SCHALTER.map((x) => (
          <label key={x.feld} className="flex items-center gap-2">
            <input type="checkbox" checked={d.schalter[x.feld]} onChange={(e) => setzen((a) => ({ ...a, schalter: { ...a.schalter, [x.feld]: e.target.checked } }))} />
            {x.titel}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {SEITE_MASSE.map((x) => (
          <Feld key={x.feld} titel={x.titel} einheit="mm" hilfe="leer = nicht angegeben" wert={d.masse[x.feld]} setzen={(v) => setzen((a) => ({ ...a, masse: { ...a.masse, [x.feld]: v } }))} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {SEITE_ZAEHLER.map((x) => (
          <label key={x.feld} className="flex flex-col gap-1 text-sm">
            {`Anzahl ${x.titel}`}
            <input
              inputMode="numeric"
              aria-label={`Anzahl ${x.titel}`}
              placeholder="automatisch"
              value={d.zaehler[x.feld]}
              onChange={(e) => setzen((a) => ({ ...a, zaehler: { ...a.zaehler, [x.feld]: e.target.value } }))}
              className="w-28"
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-neutral-500">Leere Anzahl = wird berechnet (mit der Massberechnung). Bedeutung der Felder: offene Frage 42.</p>
    </div>
  );
}

/** Teillängen der Laufprofile unten und oben: automatisch oder von Hand, von links nach rechts. */
function Teillaengen({ seite, setzen }: { seite: SeiteText; setzen: DetailsSetzen }) {
  const laenge = zuZahl(seite.laenge, "mm");
  return (
    <div className="flex flex-col gap-4" data-teillaengen>
      {(["tlUnten", "tlOben"] as const).map((k) => {
        const liste = seite.details[k];
        const titel = k === "tlUnten" ? "Laufprofil unten" : "Laufprofil oben";
        const summe = liste ? teillaengenSumme(liste.map((t) => zuZahl(t, "mm") ?? 0)) : null;
        const aendern = (f: (l: string[]) => string[] | null) => setzen((a) => ({ ...a, [k]: f(a[k] ?? []) }));
        return (
          <div key={k} className="flex flex-col gap-2 text-sm" data-tl={k}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{titel}</span>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={`${titel} von Hand`}
                  checked={liste !== null}
                  onChange={(e) => aendern(() => (e.target.checked ? [laenge !== null && laenge > 0 ? eigenschaftText("mm", laenge) : ""] : null))}
                />
                von Hand
              </label>
            </div>
            {liste === null ? (
              <p className="text-xs text-neutral-500">Automatisch: Teilung nach Stangenlänge (mit der Massberechnung).</p>
            ) : (
              <>
                {liste.map((t, j) => (
                  <div key={j} className="flex items-center gap-2">
                    <span className="w-6 text-neutral-500">{j + 1}</span>
                    <input inputMode="decimal" aria-label={`${titel} Teil ${j + 1}`} value={t} onChange={(e) => aendern((l) => l.map((x, i) => (i === j ? e.target.value : x)))} className="w-28" />
                    <span className="text-neutral-500">mm</span>
                    {liste.length > 1 && (
                      <button type="button" data-neutral aria-label={`Teil ${j + 1} entfernen`} className="text-xs" onClick={() => aendern((l) => l.filter((_, i) => i !== j))}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex items-center gap-3">
                  <button type="button" data-neutral className="text-xs" onClick={() => aendern((l) => [...l, ""])}>
                    + Teil
                  </button>
                  <span className={`text-xs ${summe !== null && laenge !== null && summe !== laenge ? "text-amber-700" : "text-neutral-500"}`}>
                    {`Summe ${summe === null ? "–" : mmText(summe)}${laenge !== null ? ` von ${mmText(laenge)}` : ""}`}
                  </span>
                </div>
              </>
            )}
          </div>
        );
      })}
      <p className="text-xs text-neutral-500">Ob die Summe der Seitenlänge entsprechen muss (Gehrung, Überstand), klärt offene Frage 42.</p>
    </div>
  );
}

const neuerZusatz = (lage: ZusatzLage): ZusatzText => ({ nummer: "", text: "", menge: "1", lage, pos: "", laenge: "" });

/** Zusatzbauteile einer Seite oder eines Paneels: Artikel aus dem Artikelstamm mit Menge, Lage, Position und Länge. */
function Zusatzbauteile({ liste, lage, setzen }: { liste: ZusatzText[]; lage: ZusatzLage; setzen: (f: (l: ZusatzText[]) => ZusatzText[]) => void }) {
  const aendern = (j: number, f: (b: ZusatzText) => ZusatzText) => setzen((l) => l.map((b, i) => (i === j ? f(b) : b)));
  return (
    <div className="flex flex-col gap-3 text-sm" data-zusatz>
      {liste.length === 0 && <p className="text-neutral-600">Keine Zusatzbauteile.</p>}
      {liste.map((b, j) => (
        <div key={j} className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-2" data-zusatz-zeile={j + 1}>
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              Artikelnummer
              <input className="w-full min-w-0" aria-label={`Zusatzbauteil ${j + 1} Artikelnummer`} value={b.nummer} onChange={(e) => aendern(j, (x) => ({ ...x, nummer: e.target.value, text: "" }))} />
            </label>
            <label className="flex flex-col gap-1">
              Menge
              <input inputMode="numeric" aria-label={`Zusatzbauteil ${j + 1} Menge`} value={b.menge} onChange={(e) => aendern(j, (x) => ({ ...x, menge: e.target.value }))} className="w-16" />
            </label>
            <button type="button" data-neutral aria-label={`Zusatzbauteil ${j + 1} entfernen`} className="text-xs" onClick={() => setzen((l) => l.filter((_, i) => i !== j))}>
              ×
            </button>
          </div>
          {b.text && <span className="text-xs text-neutral-600">{b.text}</span>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              Lage
              <select aria-label={`Zusatzbauteil ${j + 1} Lage`} value={b.lage} onChange={(e) => aendern(j, (x) => ({ ...x, lage: e.target.value as ZusatzLage }))}>
                {ZUSATZ_LAGEN.map((l) => <option key={l.lage} value={l.lage}>{l.text}</option>)}
              </select>
            </label>
            <Feld titel="Position" einheit="mm" breit="w-24" wert={b.pos} setzen={(v) => aendern(j, (x) => ({ ...x, pos: v }))} />
            <Feld titel="Länge" einheit="mm" breit="w-24" wert={b.laenge} setzen={(v) => aendern(j, (x) => ({ ...x, laenge: v }))} />
          </div>
        </div>
      ))}
      <button type="button" data-neutral className="self-start text-sm" onClick={() => setzen((l) => [...l, neuerZusatz(lage)])}>
        + Zusatzbauteil
      </button>
      <p className="text-xs text-neutral-500">{`Position ab ${lage === "paneel" ? "Paneelkante" : "Seitenanfang"}, Länge bei Profilteilen; leer = nicht angegeben. Kommt mit C4/C6 in Stückliste und Fertigung.`}</p>
    </div>
  );
}
