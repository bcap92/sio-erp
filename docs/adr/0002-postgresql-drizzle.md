# ADR 0002: PostgreSQL mit Drizzle und Migrationen

Stand: entschieden 16.12.2026 (Phase 3)

## Entscheid
PostgreSQL als einzige Datenbank, Zugriff über Drizzle ORM, Schemaänderungen nur über versionierte Migrationen.
Hintergrundjobs (Mail, Abacus, NC-Erzeugung) über pg-boss in derselben Datenbank.

## Gründe
Transaktionen für Lager und Rechnungen, Volltextsuche eingebaut, verwaltet bei Exoscale verfügbar, kein zusätzlicher Queue-Server.
