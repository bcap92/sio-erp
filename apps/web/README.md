# apps/web

Web-App (Next.js 16, React 19, Tailwind 4). Stand E0: Grundlayout und Navigation nach Rolle.

## Lokal starten

```bash
cp apps/web/.env.example apps/web/.env.local   # Rolle für die Entwicklung wählen
pnpm --filter @sio/web dev
```

Ohne echte Anmeldung zeigt die Produktion nur «Bitte anmelden»; die Entwicklungsrolle wird dort ignoriert.
Die Anmeldung (Entra ID fürs Büro, Badge + PIN, Montage-Login) folgt zusammen mit der Datenbank.
