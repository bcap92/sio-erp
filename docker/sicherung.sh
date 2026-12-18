#!/bin/sh
# Tägliche Datenbank-Sicherung (02:00 Uhr Serverzeit) nach /sicherung, ältere als SIO_SICHERUNG_TAGE werden gelöscht.
# Der Ordner /sicherung muss zusätzlich ausser Haus kopiert werden (Aufgabe der IT-Firma).
set -e
while true; do
  jetzt=$(date +%H%M)
  if [ "$jetzt" = "0200" ]; then
    datei="/sicherung/sio-$(date +%Y-%m-%d).dump"
    pg_dump -h datenbank -U sio -d sio -Fc -f "$datei.tmp" && mv "$datei.tmp" "$datei" && echo "Sicherung $datei"
    find /sicherung -name 'sio-*.dump' -mtime +"${SIO_SICHERUNG_TAGE:-30}" -delete
    sleep 61
  fi
  sleep 30
done
