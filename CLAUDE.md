# SIO ERP – Regeln für Claude

Neues All-in-One-System der SIO AG (Schweiz). Ersetzt HBS Produktion, COVER Innovator (Ci40) und die alte Zeiterfassung.
Entwickelt von Burak mit Claude; Sprache im Team und in der Oberfläche: Deutsch (Schweiz, kein ß, CHF).

## Architektur in einem Satz
Web-App (TypeScript, Next.js, PostgreSQL) in Docker auf dem eigenen SIO-Server (ADR 0009) plus SIO Agent
(.NET-Windows-Dienst) im Firmennetz, der Maschinen, Serverordner und Logikal anbindet.
Details: `docs/architektur.md`, Entscheide: `docs/adr/`.

## Aufbau
- `apps/web` – Web-App (Oberfläche + Server), modularer Monolith; Fachmodule unter `apps/web/src/module/<modul>`
- `apps/agent` – SIO Agent (C#), nur ausgehende Verbindungen, dumme Hände
- `packages/cover` – COVER-Fachlogik (Masse, Kalkulation, Zuschnitt, NC-Daten), ohne UI, vollständig getestet
- `packages/db` – Datenbankschema und Migrationen (Drizzle)
- `packages/contracts` – Formate der Schnittstellen (Lovable, Agent, Abacus)
- `packages/rechte` – 6 Rollen und Rechte-Matrix aus dem Soll-Konzept (`darf(rollen, bereich, aktion)`); Rollen teilt nur der Administrator zu, eine Person kann mehrere Rollen haben

## Regeln
1. Jede Änderung über einen Branch und Pull Request; nie direkt auf `main`.
2. Module greifen nur über exportierte Funktionen aufeinander zu, nie direkt auf fremde Tabellen.
3. Datenbankänderungen nur über Migrationen in `packages/db`.
4. Keine Passwörter, Tokens oder Kundendaten im Code, in Tests oder in Logs. Testdaten anonymisiert.
5. Geldbeträge als Ganzzahl in Rappen, nie als Gleitkommazahl. Masse in Millimetern als Ganzzahl; technische Masse (Vorgabewerte, Bearbeitung) auf 0,1 mm genau, gerechnet als Ganzzahl in Zehntelmillimetern.
6. COVER-Berechnungen brauchen Tests mit nachvollziehbaren Referenzwerten, bevor sie verwendet werden. Ci40 ist ein nicht abgeschlossenes Projekt: nur Ideenquelle, keine verbindliche Referenz; Ci40-Eigenheiten nicht übernehmen, sondern als offene Frage klären.
7. Fachliche Regeln, die nicht im Soll-Konzept stehen, nicht erfinden: als offene Frage in `docs/offene-fragen.md` eintragen.
8. Vor dem Abschluss: `pnpm typecheck` und `pnpm test` müssen grün sein.
9. Preise und Kalkulationswerte kommen aus dem Artikelstamm des neuen Systems (als Artikel verwaltet), nie fest im Code (ADR 0007). Technische Vorgabewerte ebenso aus dem Vorgabestamm (`vorgabeWertLesen`), ohne stille Standardwerte.

## Fachbegriffe
- **Endkunde**: Kunde, bei dem das Produkt montiert wird
- **Fachpartner**: Besteller, wird vom AVOR dem Endkunden zugewiesen, bekommt Offerte, AB und Rechnung
- **AVOR**: Arbeitsvorbereitung
- **Offerte → AB (Auftragsbestätigung) → Werkauftrag → Rechnung**: Hauptprozess
- **Projektnummer**: Jahr + Laufnummer + Index (Format bleibt wie heute)
- **COVER**: Eigenprodukt, wird in diesem System konfiguriert, kalkuliert und für die Maschinen aufbereitet
- **SLIDER** und weitere: werden in Logikal (Orgadata) geplant; Logikal steuert die Maschinen selbst
- **Emmegi Comet T5, Mecal, Glas-Klebeanlage, Pick-by-Light**: Anlagen, die der SIO Agent beliefert
- **Abacus**: FiBu, Debitoren, Kreditoren, Lohn (ab Januar 2027)

## Rollen
Geschäftsleitung, Auftragsabwicklung, Werkstatt, Montage, Buchhaltung/Personal, Administrator.
