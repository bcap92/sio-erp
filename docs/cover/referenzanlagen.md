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
