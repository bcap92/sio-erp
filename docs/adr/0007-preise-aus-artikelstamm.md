# ADR 0007: Preise aus dem Artikelstamm, Ci40 nur Ideenquelle

Datum: 16.12.2026 · Status: entschieden (Burak)

## Kontext
COVER Innovator (Ci40) ist ein nicht abgeschlossenes Projekt. Seine Kalkulation holt Preise aus Aras/Ci40-Datenbank
und enthält Eigenheiten, die nicht bewusst so gewollt sein müssen (siehe offene Fragen 11 und 12).

## Entscheid
- Alle Zahlen für die Kalkulation (Profilpreise, Beschichtungsstaffeln, Glaspreise, Teile, Pauschalen, Erfolgsfaktoren)
  kommen aus den **Artikeldaten des neuen Systems** und werden dort **als Artikel verwaltet**.
- Die Rechenbausteine in `packages/cover/src/kalkulation` bekommen diese Werte als Eingabe und kennen keine Preise.
- Ci40 dient nur noch als Ideenquelle. Die bisherigen Ci40-Referenztests bleiben als Vergleich; wo wir bewusst anders
  rechnen, wird der Test angepasst und der Unterschied dokumentiert.

## Folgen
- Nächster Baustein ist der Artikelstamm (Materialwirtschaft) mit Preisen; die Kalkulation liest daraus.
- Fachregeln, die Ci40 nur zufällig so rechnet, entscheidet Burak (offene Fragen).
