# ADR 0008: Beleg-PDF mit pdfkit, ohne Browser auf dem Server

Datum: 17.12.2026 · Status: angenommen

## Kontext
Offerten, AB und Rechnungen brauchen ein PDF (Ablage am Projekt, später Versand per Outlook). Rechnungen tragen den
QR-Zahlteil nach SIX-Style-Guide mit festen Massen in Millimetern.

## Entscheid
PDF wird im Server mit `pdfkit` (reines JavaScript, Schrift Helvetica) erzeugt. Der QR-Code wird aus der Modulmatrix
von `qrcode` direkt als Vektor gezeichnet. Kein Headless-Browser auf dem Server.

## Begründung
- Läuft auf jedem Node-Host bei Exoscale ohne Chromium (weniger Speicher, weniger Angriffsfläche, kein Browser-Update)
- Masse in mm exakt steuerbar (Adressfenster, Zahlteil 105 mm)
- Helvetica ist für den Zahlteil zugelassen

## Folgen
- Layout ist Code (`apps/web/src/module/belege/pdf.ts`), nicht HTML; Briefkopf/Logo kommt später dazu
- `pdfkit` steht in `serverExternalPackages` (liest Schriftdateien zur Laufzeit)
