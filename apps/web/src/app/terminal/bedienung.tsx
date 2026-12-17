"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { stundenMinuten } from "@/module/zeit/berechnung";
import type { TerminalPerson } from "@/module/zeit/terminal";
import { amTerminalAnmelden, amTerminalAusfuehren } from "@/module/zeit/terminal-aktionen";

type Schritt = { art: "badge" } | { art: "pin"; badge: string } | { art: "person"; ticket: string; person: TerminalPerson } | { art: "fertig"; text: string; fehler: boolean };

const RUHE_MS = 30000;
const FERTIG_MS = 4000;
const ZUSTAND: Record<TerminalPerson["zustand"], string> = { aus: "Nicht angemeldet", anwesend: "Anwesend", pause: "In der Pause" };

function Uhr() {
  const [jetzt, setJetzt] = useState<Date | null>(null);
  useEffect(() => {
    setJetzt(new Date());
    const i = setInterval(() => setJetzt(new Date()), 1000);
    return () => clearInterval(i);
  }, []);
  if (!jetzt) return null;
  return (
    <div className="text-right">
      <div className="text-4xl font-semibold tabular-nums">{jetzt.toLocaleTimeString("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" })}</div>
      <div className="text-sm text-neutral-500">{jetzt.toLocaleDateString("de-CH", { timeZone: "Europe/Zurich", weekday: "long", day: "numeric", month: "long" })}</div>
    </div>
  );
}

export function Bedienung({ bezeichnung, tablet }: { bezeichnung: string; tablet: boolean }) {
  const [schritt, setSchritt] = useState<Schritt>({ art: "badge" });
  const [pin, setPin] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [gang, setGang] = useState("");
  const badgeFeld = useRef<HTMLInputElement>(null);
  const ruhe = useRef<ReturnType<typeof setTimeout> | null>(null);

  const zurueck = useCallback(() => {
    setSchritt({ art: "badge" });
    setPin("");
    setGang("");
    setFehler(null);
  }, []);

  // Nach einer Weile ohne Eingabe zurück zum Anfang (nächste Person)
  useEffect(() => {
    if (ruhe.current) clearTimeout(ruhe.current);
    if (schritt.art === "badge") return;
    ruhe.current = setTimeout(zurueck, schritt.art === "fertig" ? FERTIG_MS : RUHE_MS);
    return () => {
      if (ruhe.current) clearTimeout(ruhe.current);
    };
  }, [schritt, pin, gang, zurueck]);

  useEffect(() => {
    if (schritt.art === "badge") badgeFeld.current?.focus();
  }, [schritt]);

  async function pinSenden() {
    if (schritt.art !== "pin" || pin.length < 4 || laeuft) return;
    setLaeuft(true);
    const a = await amTerminalAnmelden(schritt.badge, pin);
    setLaeuft(false);
    setPin("");
    if (a.ok) {
      setFehler(null);
      setSchritt({ art: "person", ticket: a.ticket, person: a.person });
    } else setSchritt({ art: "fertig", text: a.fehler, fehler: true });
  }

  async function ausfuehren(aktion: string) {
    if (schritt.art !== "person" || laeuft) return;
    setLaeuft(true);
    const a = await amTerminalAusfuehren(schritt.ticket, aktion, aktion === "gang_start" ? gang : null);
    setLaeuft(false);
    if (a.ok) setSchritt({ art: "fertig", text: `${a.meldung ?? "Erledigt"}, ${a.person.name}`, fehler: false });
    else if (a.abmelden) setSchritt({ art: "fertig", text: a.fehler, fehler: true });
    else setFehler(a.fehler);
  }

  // PIN auch über die Tastatur
  useEffect(() => {
    if (schritt.art !== "pin") return;
    const t = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPin((p) => (p.length < 8 ? p + e.key : p));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Escape") zurueck();
    };
    window.addEventListener("keydown", t);
    return () => window.removeEventListener("keydown", t);
  }, [schritt, zurueck]);

  const gross = "min-h-20 rounded-2xl px-6 text-2xl font-semibold";

  return (
    <main className="flex min-h-screen flex-col bg-neutral-100 p-6 select-none sm:p-10">
      <header className="mb-8 flex items-start justify-between">
        <div className="flex items-end gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sio-logo.svg" alt="SIO" className="h-8 w-auto" />
          <span className="text-sm text-neutral-500">{bezeichnung}</span>
        </div>
        <Uhr />
      </header>

      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        {schritt.art === "badge" && (
          <form
            className="karte p-10 text-center"
            onSubmit={(e) => {
              e.preventDefault();
              const b = badgeFeld.current?.value.trim() ?? "";
              if (badgeFeld.current) badgeFeld.current.value = "";
              if (b) setSchritt({ art: "pin", badge: b });
            }}
          >
            <h1 className="text-3xl font-semibold">Badge an den Leser halten</h1>
            <p className="mt-3 text-neutral-500">Danach PIN eingeben.</p>
            <input
              ref={badgeFeld}
              name="badge"
              aria-label="Badge"
              autoComplete="off"
              inputMode="none"
              onBlur={() => setTimeout(() => badgeFeld.current?.focus(), 50)}
              className="mx-auto mt-8 w-64 text-center text-lg tracking-widest"
              placeholder="Badge"
            />
          </form>
        )}

        {schritt.art === "pin" && (
          <div className="karte p-8 text-center">
            <h1 className="text-2xl font-semibold">PIN eingeben</h1>
            <div className="mt-4 h-10 text-4xl tracking-[0.5em]" aria-label="PIN-Stellen">{"•".repeat(pin.length) || " "}</div>
            <div className="mx-auto mt-6 grid max-w-xs grid-cols-3 gap-3">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((z) => (
                <button key={z} type="button" data-neutral className={gross} onClick={() => setPin((p) => (p.length < 8 ? p + z : p))}>{z}</button>
              ))}
              <button type="button" data-neutral className="min-h-20 rounded-2xl px-2 text-base" onClick={zurueck}>Abbrechen</button>
              <button type="button" data-neutral className={gross} onClick={() => setPin((p) => (p.length < 8 ? `${p}0` : p))}>0</button>
              <button type="button" data-primaer className={gross} disabled={pin.length < 4 || laeuft} onClick={pinSenden}>OK</button>
            </div>
          </div>
        )}

        {schritt.art === "person" && (
          <div className="karte p-8">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="text-3xl font-semibold">{schritt.person.name}</h1>
              <span className="text-lg text-neutral-500">{ZUSTAND[schritt.person.zustand]}</span>
            </div>
            <div className="mt-2 text-neutral-600">
              Heute {stundenMinuten(schritt.person.istHeute)} · Saldo {stundenMinuten(schritt.person.saldo)}
              {schritt.person.laufend && <> · läuft: {schritt.person.laufend}</>}
            </div>
            <div className="mt-8 grid grid-cols-2 gap-4">
              {schritt.person.zustand === "aus" && <button type="button" data-primaer className={`${gross} col-span-2`} disabled={laeuft} onClick={() => ausfuehren("kommen")}>Kommen</button>}
              {schritt.person.zustand === "anwesend" && (
                <>
                  <button type="button" data-neutral className={gross} disabled={laeuft} onClick={() => ausfuehren("pause_beginn")}>Pause</button>
                  <button type="button" data-primaer className={gross} disabled={laeuft} onClick={() => ausfuehren("gehen")}>Gehen</button>
                </>
              )}
              {schritt.person.zustand === "pause" && (
                <>
                  <button type="button" data-primaer className={gross} disabled={laeuft} onClick={() => ausfuehren("pause_ende")}>Pause Ende</button>
                  <button type="button" data-neutral className={gross} disabled={laeuft} onClick={() => ausfuehren("gehen")}>Gehen</button>
                </>
              )}
            </div>
            {tablet && schritt.person.zustand === "anwesend" && (
              <div className="mt-8 border-t border-linie pt-6">
                <h2 className="mb-3 text-lg font-semibold">Arbeitsgang</h2>
                <div className="flex flex-wrap gap-3">
                  <select aria-label="Arbeitsgang" value={gang} onChange={(e) => setGang(e.target.value)} className="min-h-14 flex-1 text-lg">
                    <option value="">Arbeitsgang wählen</option>
                    {[...new Set(schritt.person.gaenge.map((g) => g.gruppe))].map((gr) => (
                      <optgroup key={gr} label={gr}>
                        {schritt.person.gaenge.filter((g) => g.gruppe === gr).map((g) => <option key={g.id} value={g.id}>{g.text}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <button type="button" data-primaer className="min-h-14 rounded-2xl px-6 text-lg" disabled={!gang || laeuft} onClick={() => ausfuehren("gang_start")}>Starten</button>
                  {schritt.person.laufend && <button type="button" data-neutral className="min-h-14 rounded-2xl px-6 text-lg" disabled={laeuft} onClick={() => ausfuehren("gang_stopp")}>Stoppen</button>}
                </div>
              </div>
            )}
            {fehler && <p role="alert" className="mt-6 text-lg text-red-700">{fehler}</p>}
            <button type="button" data-neutral className="mt-8 min-h-14 w-full rounded-2xl text-lg" onClick={zurueck}>Fertig</button>
          </div>
        )}

        {schritt.art === "fertig" && (
          <div className={`karte p-12 text-center ${schritt.fehler ? "text-red-700" : "text-neutral-900"}`} onClick={zurueck}>
            <span role={schritt.fehler ? "alert" : "status"} className="text-3xl font-semibold">{schritt.text}</span>
          </div>
        )}
      </section>
    </main>
  );
}
