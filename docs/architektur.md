# Architektur

Verbindliche Fassung mit Begründungen, Kosten und Diagrammen:
[SIO AG – Architektur und Umsetzungsplan (Phase 3)](https://claude.ai/artifact/PMXC5SWxjbsw8d6WxVVp7k).
Soll-Konzept: https://claude.ai/artifact/FkwvHXigMH8nHDfdVKj5eB

## Kurzfassung
- Web-App: TypeScript, Next.js, React, Tailwind + shadcn/ui, PostgreSQL, Drizzle, pg-boss
- Betrieb: eigener SIO-Server im Firmennetz, Docker (App + PostgreSQL), Zugang von aussen über gesicherte Freigabe (ADR 0009, entschieden 18.12.2026; ersetzt Exoscale)
- SIO Agent: .NET-Windows-Dienst im Firmennetz, baut Verbindungen nur nach aussen auf,
  hält Aufträge für 1–2 Produktionstage lokal vor
- Anmeldung: Büro über Microsoft 365 (Entra ID, MFA); Werkstatt mit RFID-Badge (ohne PIN, Entscheid 17.12.2026); Montage mit eigenem Login
- Schnittstellen: Abacus REST-API (OAuth2 Service-User), Microsoft Graph (Mail), Lovable-Konfigurator (REST),
  Logikal (Agent liest Projektdateien), Emmegi/Mecal/Glas-Klebeanlage/Pick-by-Light (Agent)

## Etappen
| Etappe | Inhalt |
| --- | --- |
| E0 | Fundament, COVER-Prototyp |
| E1 | Kontakte, Projekte, Dokumente, Outlook |
| E2 | Zeiterfassung (erster Go-live) |
| E3 | Verkauf, QR-Rechnung, Abacus Debitoren, Lovable |
| E4 | Materialwirtschaft, Abacus Kreditoren |
| E5 | COVER komplett mit Maschinen |
| E6 | Werkauftrag, Kapazitätsplanung, Logikal |
| E7 | Migration, Parallelbetrieb, Abschaltung HBS und Ci40 |
