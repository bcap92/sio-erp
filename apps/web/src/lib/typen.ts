import type { Rolle } from "@sio/rechte";

/** Wer eine Aktion ausführt: Benutzer-ID und Rollen (Rechte werden in jeder Fachfunktion geprüft). */
export interface Ausfuehrend {
  id: string;
  rollen: readonly Rolle[];
}

/** Ergebnis einer Fachfunktion: Wert oder verständliche Fehlermeldung für die Oberfläche. */
export type Ergebnis<T> = { ok: true; wert: T } | { ok: false; fehler: string };
