# SIO ERP lokal testen (Windows mit Docker Desktop)

Die App läuft mit ihrer Datenbank auf deinem PC. Nur zum Testen: Daten bleiben auf dem PC, niemand sonst sieht sie.

## Einmal einrichten

1. **Docker Desktop** installieren: <https://www.docker.com/products/docker-desktop/> (Windows, mit WSL 2).
   Nach der Installation einmal starten; unten links muss «Engine running» stehen.
2. **Code holen**: auf GitHub im Repository `sio-erp` → grüner Knopf «Code» → «Download ZIP».
   Die ZIP-Datei z. B. nach `C:\SIO\sio-erp` entpacken (der Ordner enthält `docker-compose.yml`).
3. **Erstes Konto festlegen**: im Ordner die Datei `docker\env.beispiel` kopieren, als `.env` in den
   Hauptordner legen (also `C:\SIO\sio-erp\.env`) und ausfüllen:
   - `SIO_ERST_ADMIN_EMAIL` – deine E-Mail
   - `SIO_ERST_BENUTZER` – Benutzername zum Anmelden, z. B. `burak`
   - `SIO_ERST_NAME` – dein Name
   - `SIO_ERST_PASSWORT` – ein Passwort nur für diesen Test (mind. 12 Zeichen)

## Starten

In der Eingabeaufforderung (oder PowerShell) im Ordner:

```
cd C:\SIO\sio-erp
docker compose up --build
```

Der erste Start dauert einige Minuten. Wenn «SIO ERP läuft auf http://localhost:3000» erscheint,
im Browser <http://localhost:3000> öffnen und mit Benutzername und Passwort anmelden.
Du bist automatisch Administrator.

## Erste Schritte in der App

1. Verwaltung → Vorgabewerte → «Ci40-Startwerte einspielen» (technische Werte für COVER).
2. Vorgabewerte MWST-Satz und Zahlungsfrist erfassen; unter Zahlungsempfänger Firma und QR-IBAN.
3. COVER-Systeme → «Teile aus Ci40 übernehmen», dann ein System anlegen.
4. Kontakt und Projekt anlegen, im Projekt «Neue Anlage» für COVER.

Anmeldung mit Microsoft 365 ist lokal nicht eingerichtet; weitere Testkonten legst du unter
Benutzer und Rollen an.

## Stoppen, neue Version, zurücksetzen

- Stoppen: im Fenster `Ctrl+C` oder `docker compose down`. Die Daten bleiben erhalten.
- Neue Version: neue ZIP herunterladen und über den Ordner entpacken (die `.env` bleibt), dann
  `docker compose up --build`. Die Datenbank wird beim Start automatisch nachgeführt.
- Ganz von vorne (alle Testdaten löschen): `docker compose down -v`.
