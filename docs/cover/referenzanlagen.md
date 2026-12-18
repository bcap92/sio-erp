# COVER-Referenzanlagen

Nachgemessene bzw. gefertigte Anlagen, an denen die neue COVER-Berechnung geprüft wird (CLAUDE.md Regel 6).
Kundendaten werden nicht übernommen; die Werte stehen anonymisiert in `packages/cover/src/referenz/`.

## R1 – Balkon, Seitenteil + Front, Leitprofil unten versenkt (Burak, 17.12.2026)

Quelle: Werkauftrag, Emmegi-Job, Glas-XML und Ci40-Screenshots einer gefertigten Anlage.

| | Seitenteil links | Vorderfront |
|---|---|---|
| Länge (Aussenmass) | 1293 | 6405 |
| Paneele | 2 | 8 (1R Öffnungsflügel innen) |
| Ci40 «zus. Korrekturwert Länge» | 0.3 | 2.1 |
| Paneel-/Glasbreite | 635.63 | 795.91 |
| Glas bestellt | 635 × 2147 | 796 × 2147 |

Höhen: LPo aussen 2358, LP 2190, Element 2182, Glas 2147, Leitprofil oben 110, unten 58. Ci40-Winkel zwischen den Seiten 115°.

### Bestätigt durch R1 (Tests in `referenz/r1.test.ts`)
- Seitenlänge = Aussenlänge der Leitprofile LPB2 und ALP2 (passt zum Entscheid «Aussenmass»).
- Gehrung an der Ecke = halber Ci40-Winkel (115° → 57.5°), an der Wand 90°.
- Innenlänge Profil = Aussenlänge − Profilbreite / tan(Schnittwinkel) je Gehrungsende (LPB2/ALP2 41 mm, AMP2 48 mm), auf 0.01 mm.
- Glasbreite bestellt: ganze mm, ab ,7 aufgerundet, sonst abgerundet (Ci40-Vorgabe 81 = 0.7).
- «zus. Korrekturwert Länge» = 0.3 mm je Elementstoss (1 × 0.3 bzw. 7 × 0.3 = 2.1), Burak 17.12.2026; je Seite übersteuerbar.

### Noch nicht erklärt (offene Frage 39)
- Paneelbreite: Abzug von der Seitenlänge total 21.74 mm (Seitenteil) bzw. 37.72 mm (Front). Ci40 rechnet
  Länge − 2 × 1.5 mm je Paneel (Überstand GRP) − Korrekturwert − Eckkorrektur. Die Eckkorrektur ergibt sich so
  zu 15.44 mm (Seitenteil) und 11.62 mm (Front), obwohl es dieselbe Ecke ist.
- AMP2 ist aussen 2.17 mm länger als die Seite (1295.17 / 6407.17).
- Ci40-Winkel 115° ist der Winkel zwischen den Seiten; im neuen System entspricht das einem Knick von 65°.

## R2 – Auftrag mit sechs Anlagen (Burak, 17.12.2026)

Quelle: Emmegi-Job, Ci40-Export (Paneele, Glas, GRP), Werkauftrag je Anlage. Werte in `packages/cover/src/referenz/r2.ts`.
L1–L4: Seitenteil (3 Paneele) und Front (9 Paneele) mit 90°-Ecke, am anderen Ende je ein Öffnungsflügel.
V1, V2: gerade Front mit 9 Paneelen, Öffnungsflügel links bzw. rechts. Glas 8 mm, Leitprofil unten versenkt.

### Bestätigt durch R2 (Tests in `referenz/r2.test.ts`)
- Zuschnitt LPB2/ALP2 aus den Regeln von R1 trifft alle Seiten mit Ecke: Gehrung 45° bei 90°-Ecke, Innen = Aussen − 41.
- Kandidat AMP2 (passt auf R1 und R2): steht aussen 3.4 mm vor; an einer Gehrung + 3.4 / tan(W)
  (45° → +3.4, 57.5° → +2.17), Innen = Aussen − 48 / tan(W). An 90°-Enden gleich lang wie die Seite.
- Abzug Seitenlänge → Paneelbreite ist je Seitenart konstant: Seitenteil (3 Paneele, Ecke + Flügel) 35.6 mm,
  Front (9 Paneele, Ecke + Flügel) 49.38 mm; gerade V1 23.37 mm, V2 23.44 mm.
- Ci40-Seiteneingaben V1/V2 (Screenshots 17.12.): Länge 6387 bzw. 6304, Abstand Wand 0/0, Winkel zur Wand 0/0,
  zus. Korrekturwert Länge 2.4. V1 hat in der Teillänge oben «zus. Länge rechts» 8 mm: darum sind ALP2/AMP2
  6395 mm und LPB2 6387 mm. Neu im System: Zusatzlänge Laufprofil unten/oben, links/rechts je Seite (Reiter Allgemein),
  wirkt aussen und innen.
- In allen sechs Anlagen liegt an jedem Wandende ein Öffnungsflügel (GRP-Schnitt 95°/85° an den ersten zwei Paneelen).

### Noch nicht erklärt (offene Frage 44)
- Gerade Seiten V1/V2: Die Ci40-Formel (L − n · 2 · 1.5 − Korrektur 2.4) / n ergibt die Paneele zusammen 6.0 mm
  zu schmal (V1 6.03, V2 5.96). Ci40 rechnet an einem 90°-Ende keine Eckkorrektur. Woher die 6.0 mm kommen
  (z. B. je Wandende mit Flügel 3.0 mm = 2 × 1.5), ist offen.
- Seiten mit Ecke, L1 (Ci40-Eingaben 17.12.: Seitenteil Korrektur 0.6, Front 2.4, Wand 0): nach Abzug von
  n · 3 mm und Korrektur bleiben für Ecke + Flügelende beim Seitenteil 26.0 mm, bei der Front 19.96 mm.
  An derselben 90°-Ecke unterscheiden sich die Seiten also um 6.0 mm, gleich viel wie die Abweichung der
  geraden Seiten. Die Ci40-Eckkorrektur bei 45° ergibt 25.3 mm und passt zu keiner Seite genau.

## Glas und GRP (Stand 18.12.2026, Entscheide Burak)
- Glasbreite = (Seite − 1.5 Luft je Wandende − 27.5 je 90°-Ecke − 0.3 je Elementstoss − Paneele × 2 × 1.0 Überstand GRP) / Paneele.
  Trifft R2 (alle 10 Seiten) auf 0.1 mm. Vorgaben cover.luft_wandende, cover.abzug_ecke_mass + cover.ecke_glasabstand (vorher cover.abzug_ecke_90), cover.korrektur_je_stoss, cover.grp_ueberstand.
- Glas bestellt: ganze mm, ab ,7 aufgerundet (cover.glas_rundung); trifft R1 und R2.
- GRP = Glas + 2.0 bei normalen Paneelen (Glas-XML R2). Am Öffnungsflügel (Schnitt 95°), am Nachbarn (85°) und an der Ecke
  (Gehrung 45°) weicht das GRP ab: Regel offen (Frage 44).
- Höhen (Burak 18.12.2026): AVOR gibt die Höhe wie im Ci40-Feld «Höhe» ein; Element = Höhe − 8 (cover.abzug_element_hoehe),
  Glas = Element − 35 (cover.abzug_glas_hoehe). R1: 2190 → 2182 → 2147; R2 V1: 2246 → 2238 → 2203.

### GRP an Ecken mit beliebigem Knick (Stand 18.12.2026)
Ci40-Regel (Ecke, Gehrung unter 90°), nachgerechnet mit Ci40-Eigenschaften GRP 2:
- Gehrung = (180° − Knick) / 2
- Ende innen über Glaskante = Glasabstand 2.0 / sin(Gehrung) − Rückmass 4.3 / tan(Gehrung)
- Glasabzug je Seite (Entscheid Burak: Ci40-Formel) = Eckmass 26.7 / tan(Gehrung) + 2.0 / sin(Gehrung) − 2.0; 90° = 27.5 (R2 exakt), 57.5° = 17.4 (R1 Ci40: Seitenteil 15.9, Front 18.1)
- Länge aussen = innen + Tiefe 23.5 / tan(Gehrung)

| Anlage | Gehrung | Glas | innen Ci40 / neu | aussen Ci40 / neu |
|---|---|---|---|---|
| R2 L1 9R | 45° | 683.96 | 683.45 / 683.5 | 706.95 / 707.0 |
| R1 Seitenteil 9R | 57.5° | 635.63 | 636.24 / 636.2 | 651.22 / 651.2 |
| R1 Vorderfront 8R | 57.5° | 795.91 | 796.53 / 796.5 | 811.50 / 811.5 |

Ecken nach aussen (Gehrung über 90°) brauchen in Ci40 die Glasdicke und sind ohne Referenz: noch offen.

### Ecke nach aussen (Ci40-Test H3, Stand 18.12.2026)
Knick −20° (Gehrung 100°), Glas 8 mm, Korrektur 0. Front 2500 / 4 Paneele, Seite 2600 / 4 Paneele.
- GRP: gleiche Formel wie nach innen (2.0 / sin − 4.3 / tan): innen +2.8 (Ci40 +2.77), aussen − innen = 23.5 / tan 100° = −4.1 (Ci40 −4.15).
- Glasabzug (Ci40-Formel aus CBLSide, Entscheid Burak: Ci40-Formel): −((26.7 − Glas + 2 × Fase 1.2) × tan 10° − (2.0 / cos 10° − 2.0)) = −3.7 mm (Glas wird länger). Ci40 zeigte Front −2.3, Seite −4.3 (Mittel −3.3): Glas 623.55 statt 623.21 bzw. 648.55 statt 648.71.
- Die Glasstärke kommt aus dem Glastyp der Anlage; ohne Glasstärke bleibt die Ecke mit Hinweis offen.

## Bearbeitungen (C4, Stand 18.12.2026)

Quelle: Job-Dateien (Emmegi) von R1 und R2, Zeilen «M;… - Bearbeitung» mit Lage X ab Profilanfang.

**Wasserschlitze seitlich** (Laufprofil unten LPB2, alle 12 Profile): erster und letzter Schlitz 140 mm ab
Profilende, dazwischen gleichmässig. Anzahl Abstände = aufgerundet (Länge − 280) / grösster Abstand. Die
Referenz verlangt einen grössten Abstand von 765.7 bis 839.9 mm (6405 mm → 8 Abstände, 6160 mm → 8 Abstände);
vorläufig 800 mm. Ci40-Code (CBLSide.WaterSlots) rechnet gleich: `round((L − Start − Start) / Abstand + 0.5)`.
Test: `packages/cover/src/anlage/bearbeitungen.test.ts` gegen `referenz/wasserschlitze.ts` (auf 0.1 mm).

Noch ohne Regel (offene Frage 46): Montagelöcher (MoLo), Module/Alu-Module, Scharnierverschlussbohrung,
Öffnung-Anschlag, Leitteil, Stopper, Eckwinkel, Niete Eckverbindung, Ausschnitte, Führungsprofil.

Ci40-Bearbeitungsstamm (Export 18.12.2026, OperationSfs/OperationSfProperties/NcCodes): Bearbeitung 14/28/29
«Wasserschlitz» Anfangsabstand 140, Zwischenabstand 800, Abstand Verbindung 140 – bestätigt die Regel oben.
Der Stamm (87 Arten) ist als Startwert unter COVER-Bearbeitungsarten übernehmbar (`packages/cover/src/bearbeitung`).
