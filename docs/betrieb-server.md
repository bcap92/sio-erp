# SIO ERP auf dem eigenen Server – Anleitung für die IT-Firma

Stand 18.12.2026 (ADR 0009). Das neue ERP der SIO AG ist eine Web-App. Auf den Arbeitsplätzen wird nichts
installiert: Man öffnet sie im Browser und kann sie dort als App installieren (Symbol auf Desktop, Tablet, Handy).
Auf dem Server laufen drei Teile:

| Teil | Wo | Was |
| --- | --- | --- |
| App + Datenbank | Linux-VM unter Hyper-V auf dem Windows Server | Docker Compose: App (Node.js), PostgreSQL 16, HTTPS-Proxy (Caddy), tägliche Sicherung |
| SIO Agent | Windows Server direkt | Windows-Dienst (.NET), schreibt Maschinendaten in die Serverordner (folgt später) |
| Sicherungen | Ordner auf der VM | Zusätzlich ausser Haus kopieren (NAS/Cloud-Backup der IT-Firma) |

## 1. Linux-VM einrichten

- Hyper-V-Rolle auf dem Windows Server (falls noch nicht vorhanden).
- VM Generation 2, **Ubuntu Server 24.04 LTS**, 4 vCPU, 8 GB RAM, 100 GB Disk (Datenbank wächst langsam;
  Dokumente/PDF kommen später dazu). Feste IP im Firmennetz, Zeitzone Europe/Zurich.
- Automatischer Start der VM mit dem Host (Hyper-V: «Automatische Startaktion: Immer starten»).
- Updates: `unattended-upgrades` für Sicherheitsupdates.
- Docker Engine mit Compose-Plugin nach <https://docs.docker.com/engine/install/ubuntu/> installieren.
- DNS im Firmennetz: Name für die App, z. B. `erp.sio.local` → IP der VM.

## 2. App installieren

```bash
sudo mkdir -p /srv/sio && cd /srv/sio
git clone https://github.com/bcap92/sio-erp.git app   # Zugriff gibt Burak frei (privates Repository)
cd app
cp docker/server.env.beispiel server.env
nano server.env                                    # ausfüllen, siehe unten
docker compose -f docker-compose.server.yml --env-file server.env up -d --build
```

In `server.env` (bleibt nur auf dem Server, nie weitergeben):

- `SIO_HOSTNAME` – Name der App, z. B. `erp.sio.local`
- `SIO_TLS` – `internal` im Firmennetz (eigenes Zertifikat); für den Zugang von aussen siehe Abschnitt 5
- `SIO_DB_PASSWORT` – langes, zufälliges Passwort (wird nur intern zwischen App und Datenbank gebraucht)
- `SIO_SICHERUNG_ORDNER`, `SIO_SICHERUNG_TAGE` – Ziel und Aufbewahrung der täglichen Sicherung
- `SIO_ERST_*` – erstes Konto (Burak), nur beim allerersten Start
- `ENTRA_*` – Anmeldung mit Microsoft 365 (App-Registrierung, `docs/anleitung-entra.md`)

Danach im Browser `https://erp.sio.local` öffnen. Bei `SIO_TLS=internal` erscheint einmal eine Zertifikatswarnung,
bis das Stammzertifikat von Caddy per Gruppenrichtlinie verteilt ist:

```bash
docker compose -f docker-compose.server.yml cp proxy:/data/caddy/pki/authorities/local/root.crt ./sio-root.crt
```

Alle Container starten nach einem Neustart der VM automatisch (`restart: unless-stopped`).

## 3. Update auf eine neue Version

Burak gibt Bescheid, wenn eine neue Version freigegeben ist.

```bash
cd /srv/sio/app
git pull
docker compose -f docker-compose.server.yml --env-file server.env up -d --build
```

Die Datenbank wird beim Start automatisch auf den neuen Stand gebracht. Vor jedem Update läuft am besten eine
Sicherung von Hand (Abschnitt 4).

## 4. Sicherung und Wiederherstellung

- Der Dienst `sicherung` schreibt jede Nacht um 02:00 eine Datei `sio-JJJJ-MM-TT.dump` in `SIO_SICHERUNG_ORDNER`
  und löscht Dateien, die älter als `SIO_SICHERUNG_TAGE` sind.
- **Aufgabe IT-Firma:** diesen Ordner täglich ausser Haus kopieren und die VM wie die übrigen Server sichern.
- Sicherung von Hand:
  ```bash
  docker compose -f docker-compose.server.yml exec datenbank pg_dump -U sio -d sio -Fc > /srv/sio/sicherung/sio-hand.dump
  ```
- Wiederherstellung (App vorher stoppen):
  ```bash
  docker compose -f docker-compose.server.yml stop app
  docker compose -f docker-compose.server.yml exec -T datenbank pg_restore -U sio -d sio --clean --if-exists < /srv/sio/sicherung/sio-JJJJ-MM-TT.dump
  docker compose -f docker-compose.server.yml start app
  ```
- Einmal im Jahr die Wiederherstellung auf einer Test-VM üben.
- Der Anmeldeschlüssel der App liegt im Volume `daten` (Datei `auth-schluessel`). Geht er verloren, müssen sich
  alle neu anmelden; Daten gehen keine verloren.

## 5. Zugang von aussen (Montage-Handy, Lovable-Konfigurator)

Nur HTTPS (Port 443, für das Zertifikat auch 80) auf die VM freigeben, nichts anderes, insbesondere nie die Datenbank.

- **Variante A (empfohlen): öffentlicher Name mit echtem Zertifikat.** Öffentlicher DNS-Eintrag, z. B.
  `erp.sio-ag.ch` → öffentliche IP, Firewall leitet 80/443 auf die VM. In `server.env`: `SIO_HOSTNAME=erp.sio-ag.ch`,
  `SIO_TLS=` E-Mail-Adresse der IT-Firma (Let's Encrypt). Im Firmennetz denselben Namen intern auf die VM zeigen lassen.
- **Variante B: VPN.** Handys der Monteure per VPN ins Firmennetz. Dann braucht es keine Freigabe, aber der
  Lovable-Konfigurator (läuft im Internet) erreicht die App nicht direkt.

Vor dem Go-live prüft ein externer Sicherheitstest den Zugang (ADR 0006).

## 6. Was die IT-Firma an SIO zurückmeldet

- Hyper-V vorhanden? Freie Ressourcen auf dem Server (CPU, RAM, Disk)?
- Wohin die Sicherungen ausser Haus gehen.
- Welche Variante für den Zugang von aussen (A oder B) und der gewünschte Name.
