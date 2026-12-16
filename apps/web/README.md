# apps/web

Web-App (Next.js 16, React 19, Tailwind 4, Better Auth, Drizzle).

## Lokal starten

1. PostgreSQL starten, z. B. `docker run -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:17`
2. `cp apps/web/.env.example apps/web/.env.local` und Werte ausfüllen
3. Datenbank einrichten: `DATABASE_URL=… pnpm --filter @sio/db db:migrate`
4. Erstes Konto (solange Microsoft 365 noch nicht eingerichtet ist):
   `SIO_ERST_PASSWORT='…' pnpm --filter @sio/web konto:erstes -- <benutzername> "<Name>"`
   Die E-Mail kommt aus `SIO_ERST_ADMIN_EMAIL`; bei der ersten Anmeldung wird das Konto Administrator.
5. `pnpm --filter @sio/web dev`

## Anmeldung
- Büro: Microsoft 365 (Entra ID), Einrichtung siehe `docs/anleitung-entra.md`
- Montage: Benutzername + Passwort, Konto legt der Administrator unter «Benutzer und Rollen» an
- Werkstatt: Badge + PIN folgt mit der Zeiterfassung (E2)
- Keine Selbstregistrierung. Wer sich neu mit M365 anmeldet, hat keine Rolle, bis der Administrator eine zuteilt.
