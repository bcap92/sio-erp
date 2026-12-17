# Offene Fragen

| Nr. | Frage | Wer klärt | Stand |
| --- | --- | --- | --- |
| 1 | Abacus-Standort (im Haus oder beim Partner), Lizenz REST-API, Service-User | Burak mit Abacus-Partner | offen |
| 2 | Mecal-Modell und Pick-by-Light-Hersteller | Burak (Fotos Typenschilder) | offen |
| 3 | Übergangslösung HBS-Rechnungen nach Abacus ab Januar 2027 | Burak mit Abacus-Partner | offen |
| 4 | Exaktes Format der Projektnummer (Trennzeichen, Stellen) | Burak | offen |
| 5 | Quellcode der Ci40-Dienste (Pick-by-Light, Mailarchiv) | André Hürst / PLMC | offen |
| 6 | Zwei-Faktor-Anmeldung für Montage-Konten (App oder SMS?) | Burak | offen |
| 7 | Zuschnitt: Schnittbreite (Sägeblatt), Anschnitt an den Stangenenden und Mindestrest berücksichtigen? Ci40 rechnet ohne. Werden Reststücke ins Lager zurückgebucht? | Burak / Werkstatt | offen |
| 8 | Welche Ci40-Zuschnittlösung wird heute an die Maschine gegeben (Schranke, beste Länge oder absolut beste)? Neu: kürzeste Gesamtlänge als Empfehlung | Burak | offen |
| 9 | Kalkulation: Wo und wie wird gerundet (Ci40 rundet in der Vorkalkulation nicht)? Neu: jeder Preisbaustein kaufmännisch auf Rappen. Rundung auf 5 Rappen im Angebot? | Burak / Buchhaltung | offen |
| 10 | Kalkulationsstammdaten (Preisgruppen Beschichtung, Glaspreise, Erfolgsfaktoren, Energie-/Montagekosten) aus Ci40-DB übernehmen oder neu erfassen? | Burak | offen |
| 11 | Kalkulation Stangen: Ci40 rechnet Profil und Beschichtung je Stange auf die Nominallänge und verteilt die Transportkosten nicht vollständig | Burak | ENTSCHIEDEN 16.12.: korrigiert, verrechnete Länge der Preisgruppe, Transport ganz verteilt |
| 12 | Positionspreis: Ci40 multipliziert Teile und Seitenpauschalen nicht mit der Positionsmenge | Burak | ENTSCHIEDEN 16.12.: korrigiert, alles mal Positionsmenge |
| 13 | Angebotssumme: Erfolgsfaktor COVER, Arbeitsstunden, Versandkosten und Rabatt rechnet Ci40 in einer Oberfläche, deren Quellcode nicht im Ordner liegt. Wie wird heute das Angebot aus den Positionspreisen gebildet? | Burak / André Hürst | offen |
| 14 | Artikelstamm: reichen die Einheiten Stk, m, m², kg, oder braucht es weitere (Set, Paar, Liter)? | Burak | ENTSCHIEDEN 16.12.: Einheiten frei verwaltbar (Administrator, Verwaltung › Einheiten); Grundeinheiten Stk, m, m², kg |
| 15 | Dürfen Werkstatt und Montage im Artikelstamm Preise sehen (heute: alle mit Leserecht Material sehen Preise)? | Burak | ENTSCHIEDEN 16.12.: nein, Preise nur für Rollen mit Leserecht Finanzen (`darfPreiseSehen`) |
| 16 | Ci40-Vorgabewerte (66 technische Masse, Stand 24.10.2026) einzeln prüfen; einige sind Zehntelmillimeter (z. B. 25.9 mm). Werden technische Masse in 0.1 mm geführt? | Burak / Werkstatt | ENTSCHIEDEN 16.12.: ja, technische Masse auf 0,1 mm (`vorgabeMassLesen` liefert Zehntelmillimeter); Bestell- und Zuschnittmasse ganze mm. Einzelprüfung der Werte bleibt offen |
| 17 | Lieferanten mit Bestellnummer und Preis je Artikel folgen mit dem Kontaktstamm (Soll-Konzept). Reicht bis dahin ein Einstandspreis je Artikel? | Burak | ENTSCHIEDEN 16.12.: ja, vorerst ein Einstandspreis je Artikel; Lieferanten je Artikel (Bestellnummer, Einkaufspreis, Lieferzeit, Mindestmenge, VE) seit E1 |
| 18 | Kontaktnummern: neue Laufnummer ab 10000. Sollen die HBS-Kundennummern bei der Migration übernommen werden, und braucht Abacus eigene Debitoren- und Kreditorennummern? | Burak / Abacus-Partner | ENTSCHIEDEN 16.12.: HBS-Nummern weiterverwenden; Administrator übernimmt sie bei der Migration, neue Nummern zählen danach weiter. Abacus-Debitoren/-Kreditoren mit Abacus-Partner klären |
| 19 | Fachpartner-Konditionen (Soll-Konzept: «Fachpartner/Regionalvertreter mit Konditionen»): welche Konditionen gibt es (Rabatt in %, Preisliste, Provision), und was ist ein Regionalvertreter? | Burak | ENTSCHIEDEN 16.12.: ein Rabatt in % je Fachpartner (gespeichert in Hundertstelprozent), sichtbar nur mit Preisrecht. «Regionalvertreter» = Fachpartner (Burak 16.12.) |
| 20 | Weitere Adressen je Kontakt (abweichende Rechnungs- oder Lieferadresse) oder nur am Projekt? Vorschlag: am Projekt (Projektrollen Rechnung/Lieferung) | Burak | ENTSCHIEDEN 16.12.: am Projekt (Projektrollen Rechnung, Lieferung, Liegenschaft); Kontakt hat nur Hauptadresse |
| 21 | Projektnummer: genaue Schreibweise (Trennzeichen, Stellen) und Bedeutung des Index (Nachtrag, Teilauftrag?). Vorläufig «JJJJ-LLLL-II», Teile getrennt gespeichert (projektnummerText) | Burak | offen |
| 22 | Projektstatus: vorläufig Anfrage, Offerte, Auftrag, Produktion, Montage, Abgerechnet, Abgeschlossen, Verloren (aus den 10 Prozessschritten), von Hand gesetzt; später automatisch aus Belegen. Passt die Liste? | Burak | offen |
| 23 | Belegnummern: Format und Startwert? | Burak | ENTSCHIEDEN 16.12.: wie HBS 6-stellige Zahl (HBS heute ca. 126000); neues System beginnt bei 200000; Projektnummer separat im Dokument. Annahme: eine gemeinsame Folge für alle Belegarten |
| 24 | Rundung Belegtotal: auf 5 Rappen? | Burak | ENTSCHIEDEN 16.12.: Total auf 5 Rappen gerundet, Rundungsdifferenz wird ausgewiesen |
| 25 | Offerte: Standardtexte (Einleitung, Schluss, Gültigkeitsdauer, Zahlungsbedingungen) – welche Texte und Fristen? Vorläufig leer, von Hand erfasst | Burak | offen |
| 26 | Abrechnung: ab welchem Betrag eine Anzahlung, und wie viel Prozent üblich? Vorläufig entscheidet die Auftragsabwicklung je Auftrag und gibt den Prozentsatz ein (Entscheid Burak 16.12.: situationsabhängig Anzahlung + Schlussrechnung oder nur Schlussrechnung; Montage nicht zwingend) | Burak | offen |
| 27 | QR-Referenz: vorläufig nur aus der Belegnummer (26 Stellen + Prüfziffer). Verlangt Abacus oder die Bank einen bestimmten Aufbau (z. B. Kunden-ID vorne)? Mit dem Abacus-Partner klären, bevor die erste echte Rechnung rausgeht | Burak / Abacus-Partner | offen |
| 28 | Hausschrift Aptos (CD-Manual V3): Die App nutzt Aptos, wo sie auf dem Gerät installiert ist, sonst die Systemschrift. In die Beleg-PDFs lässt sich Aptos nur mit den Schriftdateien und einer Lizenz zum Einbetten übernehmen; vorläufig Helvetica. Gibt es die Schriftdateien mit Einbettungsrecht? | Burak / Grafiker | offen |
| 29 | Bestellvorschlag: Mindestmenge und Verpackungseinheit beim Lieferanten gelten bei Stangenware vorläufig in Stangen (wie Bestand und Bestellung). Einkaufspreis bei Stangenware in m wird je Stange umgerechnet (Preis/m × Stangenlänge). Stimmt das so, oder geben Lieferanten Mindestmengen in Metern oder kg an? | Burak / Einkauf | ENTSCHIEDEN 17.12.: ja, bei Profilen in Stangen |
