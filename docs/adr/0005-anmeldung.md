# ADR 0005: Anmeldung

Stand: entschieden durch Burak, 16.12.2026

- Büro: Microsoft 365 (Entra ID) mit Zwei-Faktor-Anmeldung.
- Werkstatt: neue RFID-Badges am Terminal und an den Tablets (heute keine Badges vorhanden), USB-Leser. Entscheid Burak 17.12.2026: nur Badge, keine PIN; ein verlorener Badge wird sofort entfernt.
- Montage: eigenes Login im System auf dem Handy (Passkey oder Passwort mit zweitem Faktor), keine M365-Lizenz.
- Lovable-Konfigurator und Agent: eigene technische Schlüssel, einzeln widerrufbar.

## Rollen (Entscheid Burak, 16.12.2026)
- Rollen teilt nur der Administrator zu (in der Benutzerverwaltung des Systems, nicht in Entra ID).
- Eine Person kann mehrere Rollen haben; die Rechte addieren sich.
- Es bleibt immer mindestens ein Administrator.
