# Anleitung: Microsoft-365-Anmeldung einrichten (Entra ID)

Einmalig, ca. 10 Minuten, braucht ein Konto mit Admin-Rechten im Microsoft-365-Verzeichnis der SIO AG.

1. [Microsoft Entra Admin Center](https://entra.microsoft.com) öffnen → **Anwendungen** → **App-Registrierungen** → **Neue Registrierung**.
2. Name: `SIO ERP`. Kontotypen: **Nur Konten in diesem Organisationsverzeichnis (einzelner Mandant)**.
3. Umleitungs-URI: Plattform **Web**, Adresse `https://<adresse-des-systems>/api/auth/callback/microsoft`.
   Für die Testumgebung zusätzlich deren Adresse mit demselben Pfad eintragen (unter **Authentifizierung**).
4. **Registrieren**. Auf der Übersicht stehen:
   - **Anwendungs-ID (Client)** → `ENTRA_CLIENT_ID`
   - **Verzeichnis-ID (Mandant)** → `ENTRA_TENANT_ID`
5. **Zertifikate & Geheimnisse** → **Neuer geheimer Clientschlüssel**, Ablauf 24 Monate.
   Den **Wert** sofort kopieren (wird nur einmal angezeigt) → `ENTRA_CLIENT_SECRET`.
   Ablaufdatum im Kalender eintragen und rechtzeitig erneuern.
6. Die drei Werte **nicht per Mail oder Chat** verschicken, sondern direkt im Geheimnisspeicher des Hostings eintragen.

Berechtigungen: die Standardberechtigung `User.Read` (delegiert) genügt. Mail-Versand über Microsoft Graph kommt später mit einer eigenen Registrierung (Etappe E1).

Nach der Einrichtung: Wer sich zum ersten Mal mit Microsoft 365 anmeldet, erscheint in **Benutzer und Rollen**,
hat aber noch keine Rolle und damit keinen Zugriff, bis der Administrator Rollen zuteilt.
