/**
 * Aktive Verschlusstypen aus Ci40 (Tabelle LockSfs, Export Datenbank C2025Innovator vom 17.12.2026), als Startwerte
 * für die Auswahlliste «Verschluss». Nur Bezeichnung und Reihenfolge; die Ci40-Eigenschaften je Verschluss
 * (Griffposition, Teile links/rechts, Seil-Korrekturwerte, Kollisionsmasse) gehören zu C4/C6 und werden dort mit SIO
 * geklärt (offene Frage 41). Inaktive Ci40-Einträge (Typ m, Typ i, «c für f») sind nicht übernommen.
 */
export const CI40_VERSCHLUESSE: readonly { bezeichnung: string; reihenfolge: number; ci40Id: number }[] = [
  { bezeichnung: "Typ b – Bed m INOX Seil", reihenfolge: 1, ci40Id: 4 },
  { bezeichnung: "Typ c – Bed m Drehknopf 1-seitig", reihenfolge: 2, ci40Id: 13 },
  { bezeichnung: "Typ d – Bed m Drehknopf 2-seitig", reihenfolge: 3, ci40Id: 7 },
  { bezeichnung: "Typ e – JuniorOffice, Alu-Drückerpaar", reihenfolge: 4, ci40Id: 8 },
  { bezeichnung: "Typ f – ARCOS Studio Alu Drückerpaar", reihenfolge: 5, ci40Id: 6 },
  { bezeichnung: "Typ l – CNS-Verschl unten m Druckfeder", reihenfolge: 7, ci40Id: 10 },
  { bezeichnung: "Typ a – Bed m INOX-Seil", reihenfolge: 8, ci40Id: 3 },
  { bezeichnung: "Typ g – Bed m Drehknopf 1-seitig", reihenfolge: 9, ci40Id: 12 },
  { bezeichnung: "Typ h – Bed m Drehknopf 2-seitig", reihenfolge: 10, ci40Id: 1 },
  { bezeichnung: "Typ k – JuniorOffice, Alu-Drückerpaar", reihenfolge: 11, ci40Id: 14 },
  { bezeichnung: "Typ fa – ARCOS Studio Alu Drückerpaar", reihenfolge: 12, ci40Id: 2 },
  { bezeichnung: "ohne", reihenfolge: 14, ci40Id: 9 },
  { bezeichnung: "Typ la – CNS-Verschl unten m Druckfeder", reihenfolge: 15, ci40Id: 16 },
];
