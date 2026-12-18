/**
 * Seitliche Wasserschlitze im Laufprofil unten (LPB2) aus den Job-Dateien (Emmegi) der Referenzanlagen R1 und R2,
 * wie Ci40 sie gerechnet hat. Nur Zahlen (Profillänge aussen, Schlitzlagen ab Profilanfang in mm).
 */
export const REFERENZ_WASSERSCHLITZE: { anlage: string; laenge: number; lagen: number[] }[] = [
  { anlage: "R2", laenge: 1625, lagen: [140, 812.5, 1485] },
  { anlage: "R2", laenge: 6205, lagen: [140, 880.62, 1621.25, 2361.88, 3102.5, 3843.12, 4583.75, 5324.38, 6065] },
  { anlage: "R2", laenge: 6200, lagen: [140, 880, 1620, 2360, 3100, 3840, 4580, 5320, 6060] },
  { anlage: "R2", laenge: 1635, lagen: [140, 817.5, 1495] },
  { anlage: "R2", laenge: 1645, lagen: [140, 822.5, 1505] },
  { anlage: "R2", laenge: 6160, lagen: [140, 875, 1610, 2345, 3080, 3815, 4550, 5285, 6020] },
  { anlage: "R2", laenge: 6225, lagen: [140, 883.12, 1626.25, 2369.38, 3112.5, 3855.62, 4598.75, 5341.88, 6085] },
  { anlage: "R2", laenge: 1665, lagen: [140, 832.5, 1525] },
  { anlage: "R2", laenge: 6387, lagen: [140, 903.38, 1666.75, 2430.12, 3193.5, 3956.88, 4720.25, 5483.62, 6247] },
  { anlage: "R2", laenge: 6304, lagen: [140, 893, 1646, 2399, 3152, 3905, 4658, 5411, 6164] },
  { anlage: "R1", laenge: 1293, lagen: [140, 646.5, 1153] },
  { anlage: "R1", laenge: 6405, lagen: [140, 905.62, 1671.25, 2436.88, 3202.5, 3968.12, 4733.75, 5499.38, 6265] },
];
