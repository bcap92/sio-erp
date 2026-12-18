# ADR 0004: SIO Agent im Firmennetz

Stand: entschieden 16.12.2026 (Phase 3). Ergänzt 18.12.2026: Die App läuft auf dem eigenen Server (ADR 0009); «Cloud» heisst hier die App, der Agent spricht sie im Firmennetz an.

## Entscheid
Ein .NET-Windows-Dienst im Firmennetz ist die einzige Verbindung zwischen Cloud und Anlagen.
Er baut Verbindungen nur nach aussen auf (TLS), holt fertige Aufträge ab, legt Dateien bei den Anlagen ab
und meldet Ergebnisse zurück. Alle Berechnungen passieren in der Cloud.

## Gründe
- Keine Firewall-Öffnung nach innen.
- Windows-Freigaben und die Access-Datenbank der Mecal brauchen Windows/.NET.
- Vorrat für 1–2 Produktionstage, damit die Produktion bei Internet-Ausfall weiterläuft.
