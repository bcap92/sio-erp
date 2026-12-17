#!/bin/sh
# Start im Container: Schlüssel erzeugen, Datenbank migrieren, erstes Konto anlegen, App starten.
set -e

# Anmeldeschlüssel: einmal zufällig erzeugen und im Datenvolume aufbewahren (nie im Code)
if [ -z "$BETTER_AUTH_SECRET" ]; then
  BETTER_AUTH_SECRET=$(node /app/docker/vorbereiten.mjs schluessel)
  export BETTER_AUTH_SECRET
fi

echo "Warte auf die Datenbank ..."
node /app/docker/vorbereiten.mjs warten

echo "Datenbank auf den neusten Stand bringen ..."
(cd /app/packages/db && pnpm exec drizzle-kit migrate)

# Erstes Konto (wird bei der ersten Anmeldung Administrator); nur solange es noch keines gibt
if [ -n "$SIO_ERST_BENUTZER" ] && [ -n "$SIO_ERST_PASSWORT" ] && [ "$(node /app/docker/vorbereiten.mjs konten)" = "0" ]; then
  (cd /app/apps/web && pnpm exec tsx scripts/erstes-konto.ts "$SIO_ERST_BENUTZER" "${SIO_ERST_NAME:-Administrator}") || true
fi

echo "SIO ERP läuft auf ${BETTER_AUTH_URL:-http://localhost:3000}"
cd /app/apps/web && exec pnpm exec next start -p "${PORT:-3000}"
