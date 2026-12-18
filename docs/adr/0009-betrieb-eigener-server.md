# ADR 0009: Betrieb auf eigenem SIO-Server

Stand: entschieden durch Burak, 18.12.2026. Löst ADR 0003 (Exoscale) ab.

## Entscheid
App und Datenbank laufen in Docker auf einem Server der SIO AG im Firmennetz (Docker Compose: App + PostgreSQL 16).
Umgebungen: Test und Produktion auf demselben oder zwei Servern, getrennte Datenbanken.
Ein Wechsel in die Cloud bleibt ohne Umbau möglich (gleiche Container).

## Gründe
- Werkstatt, Stempeln und Maschinen laufen auch bei Internet-Ausfall weiter.
- Server sind vorhanden, die Maschinen holen ihre Daten heute schon vom Server.
- Keine laufenden Cloud-Kosten, Daten bleiben im Haus, schnelle Verbindung im Firmennetz.

## Folgen
- **Betrieb durch die externe IT-Firma der SIO** (im Auftrag, Burak 18.12.2026): tägliche Datenbank-Sicherung mit Kopie ausser Haus, Updates von Betriebssystem
  und Docker, Überwachung (Speicher, Dienst läuft). Wiederherstellung einmal im Jahr testen.
- **Zugang von aussen** (Montage auf dem Handy, Lovable-Konfigurator, ggf. Abacus): nur über eine gesicherte Freigabe
  (Reverse Proxy mit TLS-Zertifikat, nur HTTPS, oder VPN). Keine Datenbank nach aussen. Wird mit dem Sicherheitstest
  vor dem Go-live geprüft (ADR 0006).
- **SIO Agent** (ADR 0004) bleibt: er schreibt Maschinendaten in die Serverordner und liest Rückmeldungen. Er spricht
  die App jetzt im Firmennetz an statt über das Internet; der Vorrat für 1–2 Tage bleibt als Schutz bei App-Updates.
- Microsoft Graph (Mail) und Abacus-API brauchen ausgehenden Internetzugang vom Server.
- Server: Windows Server (Burak 18.12.2026) -> App und Datenbank in einer Linux-VM unter Hyper-V mit Docker, SIO Agent als Windows-Dienst. Arbeitsplätze brauchen keine Installation (Browser, als App installierbar). Offen: Hyper-V, Ressourcen, Sicherungsziel (offene Frage 45).
