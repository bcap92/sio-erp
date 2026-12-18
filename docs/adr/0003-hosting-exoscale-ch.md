# ADR 0003: Hosting bei Exoscale (Schweiz)

Stand: entschieden durch Burak, 16.12.2026. **Abgelöst durch ADR 0009 (eigener SIO-Server, 18.12.2026).**

## Entscheid
Betrieb bei Exoscale in Schweizer Zonen mit verwalteter PostgreSQL. Umgebungen: Test und Produktion.

## Gründe
Daten in der Schweiz (revDSG), Hoster übernimmt Hardware, Datenbank-Updates und Backups.
Verwaltete PostgreSQL mit Wiederherstellung auf Zeitpunkt ist verfügbar (Infomaniak: Stand 12.2026 erst angekündigt).

## Kosten (grob, Stand 16.12.2026)
ca. CHF 250–450 pro Monat für Test und Produktion.
