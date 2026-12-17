"use client";

import { eigenschaftLesen, eigenschaftText, type AnlageEingabe, type FluegelRichtung, type PaneelBewegung, type PaneelEingabe } from "@sio/cover";
import { useActionState, useMemo, useState } from "react";
import { Status } from "@/components/status";
import { anlageEntfernen, anlageSichern, type CoverStatus } from "@/module/cover/aktionen";
import { Anlage3d } from "./anlage-3d";
import { AnlageSkizze } from "./skizze";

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
}

interface SeiteText {
  laenge: string;
  winkel: string;
  wandLinks: string;
  wandRechts: string;
  wandabstand: string;
  paneele: PaneelEingabe[];
}

const BEWEGUNG_TEXT: Record<PaneelBewegung, string> = { fest: "fest", links: "schiebt nach links", rechts: "schiebt nach rechts" };

const zuText = (v: number | null, einheit: "mm" | "grad") => (v === null ? "" : eigenschaftText(einheit, v));
/**
 * Leeres Feld = null, ungültige Eingabe = ein Wert ausserhalb des gültigen Bereichs (die Prüfung meldet ihn dann,
 * statt ihn zu verschlucken). Beim Knickwinkel sind negative Werte gültig, daher dort ein grosser Wert.
 */
const zuZahl = (t: string, einheit: "mm" | "grad", ungueltig = -1): number | null => (t.trim() ? (eigenschaftLesen(einheit, t) ?? ungueltig) : null);
const UNGUELTIGER_KNICK = 99999;

const neuesPaneel = (): PaneelEingabe => ({ bewegung: "fest", fluegel: false, oeffnet: null });
const neueSeite = (): SeiteText => ({ laenge: "", winkel: "90", wandLinks: "", wandRechts: "", wandabstand: "", paneele: [neuesPaneel(), neuesPaneel()] });

function eingabeAus(hoehe: string, seiten: SeiteText[]): AnlageEingabe {
  return {
    hoehe: zuZahl(hoehe, "mm") ?? 0,
    seiten: seiten.map((s, i) => {
      const erste = i === 0;
      const letzte = i === seiten.length - 1;
      return {
        laenge: zuZahl(s.laenge, "mm") ?? 0,
        winkelNaechste: letzte ? null : (zuZahl(s.winkel, "grad", UNGUELTIGER_KNICK) ?? UNGUELTIGER_KNICK),
        wandLinks: erste ? zuZahl(s.wandLinks, "grad") : null,
        wandRechts: letzte ? zuZahl(s.wandRechts, "grad") : null,
        wandabstand: erste || letzte ? zuZahl(s.wandabstand, "mm") : null,
        paneele: s.paneele,
      };
    }),
  };
}

function Feld({ titel, wert, setzen, einheit, breit = "w-24", hilfe }: { titel: string; wert: string; setzen: (v: string) => void; einheit: string; breit?: string; hilfe?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm" title={hilfe}>
      {`${titel} (${einheit})`}
      <input inputMode="decimal" value={wert} onChange={(e) => setzen(e.target.value)} className={breit} />
    </label>
  );
}

export function AnlageFormular({ projektId, systeme, start }: { projektId: string; systeme: SystemOption[]; start: AnlageStart | null }) {
  const [status, aktion, laeuft] = useActionState(anlageSichern, leer);
  const [loeschStatus, loeschen, loeschLaeuft] = useActionState(anlageEntfernen, leer);
  const [systemId, setSystemId] = useState(start?.systemId ?? (systeme.length === 1 ? systeme[0]!.id : ""));
  const [glastypId, setGlastypId] = useState(start?.glastypId ?? "");
  // Alle Felder gesteuert: React setzt ein Formular nach dem Absenden zurück, auch wenn der Server einen Fehler meldet.
  const [bezeichnung, setBezeichnung] = useState(start?.bezeichnung ?? "");
  const [oberflaeche, setOberflaeche] = useState(start?.oberflaeche ?? "");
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
          paneele: s.paneele,
        }))
      : [neueSeite()],
  );
  const system = systeme.find((s) => s.id === systemId);
  const eingabe = useMemo(() => eingabeAus(hoehe, seiten), [hoehe, seiten]);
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

  const seiteAendern = (i: number, f: (s: SeiteText) => SeiteText) => setSeiten((alt) => alt.map((s, j) => (j === i ? f(s) : s)));
  const paneelAendern = (i: number, k: number, f: (p: PaneelEingabe) => PaneelEingabe) =>
    seiteAendern(i, (s) => ({ ...s, paneele: s.paneele.map((p, j) => (j === k ? f(p) : p)) }));

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <form action={aktion} className="flex flex-col gap-6">
        {start && <input type="hidden" name="id" value={start.id} />}
        <input type="hidden" name="projektId" value={projektId} />
        <input type="hidden" name="eingabe" value={JSON.stringify(eingabe)} />

        <div className="flex flex-wrap items-end gap-3">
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
          <Feld titel="Höhe" einheit="mm" wert={hoehe} setzen={setHoehe} hilfe="Lichte Höhe zwischen den Laufprofilen" />
          <label className="flex flex-col gap-1 text-sm">
            Oberfläche
            <input name="oberflaeche" value={oberflaeche} onChange={(e) => setOberflaeche(e.target.value)} placeholder="z. B. RAL 7016" className="w-40" />
          </label>
        </div>

        <div className="flex flex-col gap-4">
          {seiten.map((s, i) => {
            const erste = i === 0;
            const letzte = i === seiten.length - 1;
            return (
              <fieldset key={i} className="rounded-xl border border-neutral-200 p-4" data-seite={i + 1}>
                <legend className="px-1 text-sm font-semibold">Seite {i + 1}</legend>
                <div className="flex flex-wrap items-end gap-3">
                  <Feld titel="Länge" einheit="mm" hilfe="Aussenmass der Anlage (Aussenkante Laufprofile)" wert={s.laenge} setzen={(v) => seiteAendern(i, (x) => ({ ...x, laenge: v }))} />
                  {!letzte && <Feld titel="Knick zur nächsten Seite" einheit="°" wert={s.winkel} setzen={(v) => seiteAendern(i, (x) => ({ ...x, winkel: v }))} hilfe="0° = gerade weiter, 90° = rechtwinklige Ecke, negativ = Knick nach aussen" />}
                  {erste && <Feld titel="Wand links" einheit="°" wert={s.wandLinks} setzen={(v) => seiteAendern(i, (x) => ({ ...x, wandLinks: v }))} hilfe="leer = kein Wandanschluss" />}
                  {letzte && <Feld titel="Wand rechts" einheit="°" wert={s.wandRechts} setzen={(v) => seiteAendern(i, (x) => ({ ...x, wandRechts: v }))} hilfe="leer = kein Wandanschluss" />}
                  {(erste || letzte) && <Feld titel="Wandabstand" einheit="mm" wert={s.wandabstand} setzen={(v) => seiteAendern(i, (x) => ({ ...x, wandabstand: v }))} hilfe="zusätzlicher Abstand zur Wand" />}
                  {seiten.length > 1 && (
                    <button type="button" data-neutral className="ml-auto text-sm" onClick={() => setSeiten((alt) => alt.filter((_, j) => j !== i))}>
                      Seite entfernen
                    </button>
                  )}
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <span className="text-sm text-neutral-600">Paneele (von links nach rechts, Blick von innen)</span>
                  {s.paneele.map((p, k) => (
                    <div key={k} className="flex flex-wrap items-center gap-3 text-sm" data-paneel={k + 1}>
                      <span className="w-6 text-right text-neutral-500">{k + 1}</span>
                      <select aria-label={`Seite ${i + 1}, Paneel ${k + 1}: Bewegung`} value={p.bewegung} onChange={(e) => paneelAendern(i, k, (x) => ({ ...x, bewegung: e.target.value as PaneelBewegung }))}>
                        {(Object.keys(BEWEGUNG_TEXT) as PaneelBewegung[]).map((b) => <option key={b} value={b}>{BEWEGUNG_TEXT[b]}</option>)}
                      </select>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={p.fluegel} onChange={(e) => paneelAendern(i, k, (x) => ({ ...x, fluegel: e.target.checked, oeffnet: e.target.checked ? (x.oeffnet ?? "innen") : null }))} />
                        Öffnungsflügel
                      </label>
                      {p.fluegel && (
                        <select aria-label={`Seite ${i + 1}, Paneel ${k + 1}: öffnet`} value={p.oeffnet ?? "innen"} onChange={(e) => paneelAendern(i, k, (x) => ({ ...x, oeffnet: e.target.value as FluegelRichtung }))}>
                          <option value="innen">öffnet nach innen</option>
                          <option value="aussen">öffnet nach aussen</option>
                        </select>
                      )}
                      {s.paneele.length > 1 && (
                        <button type="button" data-neutral className="text-neutral-500" aria-label={`Paneel ${k + 1} entfernen`} onClick={() => seiteAendern(i, (x) => ({ ...x, paneele: x.paneele.filter((_, j) => j !== k) }))}>
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <div>
                    <button type="button" data-neutral className="text-sm" onClick={() => seiteAendern(i, (x) => ({ ...x, paneele: [...x.paneele, neuesPaneel()] }))}>
                      + Paneel
                    </button>
                  </div>
                </div>
              </fieldset>
            );
          })}
          <div>
            <button type="button" data-neutral className="text-sm" onClick={() => setSeiten((alt) => [...alt, neueSeite()])}>
              + Seite
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          Bemerkung
          <textarea name="bemerkung" rows={2} value={bemerkung} onChange={(e) => setBemerkung(e.target.value)} />
        </label>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={laeuft}>{start ? "Speichern" : "Anlage anlegen"}</button>
          <Status s={status} />
        </div>
        <p className="text-xs text-neutral-500">
          Eingaben wie in Ci40, Bedeutung noch durch SIO zu bestätigen. Gerechnet wird noch nichts: Paneelbreiten, Glasmasse und Profile folgen, sobald die Regeln bestätigt sind.
        </p>
      </form>

      <div className="flex flex-col gap-4 self-start xl:sticky xl:top-6">
        <div className="karte">
          <h3 className="mb-3 text-base font-semibold tracking-tight">3D-Ansicht</h3>
          <Anlage3d eingabe={eingabe} masse={masse} />
        </div>
        <div className="karte">
          <h3 className="mb-3 text-base font-semibold tracking-tight">Skizze von oben</h3>
          <AnlageSkizze eingabe={eingabe} />
          <p className="mt-3 text-xs text-neutral-500">Paneele gleichmässig geteilt, nur zur Kontrolle. Rot = Öffnungsflügel, grau gestrichelt = Wand.</p>
        </div>
        {start && (
          <form action={loeschen} className="flex items-center gap-3">
            <input type="hidden" name="id" value={start.id} />
            <button type="submit" data-neutral disabled={loeschLaeuft} className="text-sm">Anlage löschen</button>
            <Status s={loeschStatus} />
          </form>
        )}
      </div>
    </div>
  );
}
