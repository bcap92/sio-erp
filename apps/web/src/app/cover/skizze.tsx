import { anlageSkizze, type AnlageEingabe } from "@sio/cover";

/**
 * Skizze einer COVER-Anlage von oben. Nur Darstellung: Paneele gleichmässig geteilt, Ecken nicht korrigiert.
 * Farben: Seiten schwarz, Teilungen grau, Öffnungsflügel rot (CD-Akzent), Wand schraffiert grau.
 */
export function AnlageSkizze({ eingabe, klein = false }: { eingabe: AnlageEingabe; klein?: boolean }) {
  const gueltig = eingabe.seiten.length > 0 && eingabe.seiten.every((s) => Number.isFinite(s.laenge) && s.laenge > 0);
  if (!gueltig) return <p className="text-sm text-neutral-500">Skizze erscheint, sobald jede Seite eine Länge hat.</p>;
  const sk = anlageSkizze({
    ...eingabe,
    seiten: eingabe.seiten.map((s, i) => ({ ...s, winkelNaechste: i === eingabe.seiten.length - 1 ? null : s.winkelNaechste !== null && Math.abs(s.winkelNaechste) < 1800 ? s.winkelNaechste : 0 })),
  });
  const breite = Math.max(sk.max.x - sk.min.x, 1);
  const hoehe = Math.max(sk.max.y - sk.min.y, 1);
  const gross = Math.max(breite, hoehe);
  const rand = gross * 0.12;
  const strich = gross / (klein ? 60 : 130);
  const schrift = gross / 16;
  const vb = `${sk.min.x - rand} ${sk.min.y - rand} ${breite + 2 * rand} ${hoehe + 2 * rand}`;
  return (
    <svg viewBox={vb} className={klein ? "h-20 w-28" : "h-auto w-full max-h-96"} role="img" aria-label="Skizze der Anlage von oben">
      {sk.waende.map((w, i) => (
        <line key={`w${i}`} x1={w.von.x} y1={w.von.y} x2={w.bis.x} y2={w.bis.y} stroke="#a3a3a3" strokeWidth={strich * 3} strokeLinecap="round" strokeDasharray={`${strich * 2} ${strich * 1.5}`} />
      ))}
      {sk.seiten.map((s, i) => (
        <g key={i}>
          <line x1={s.von.x} y1={s.von.y} x2={s.bis.x} y2={s.bis.y} stroke="#1E120D" strokeWidth={strich} strokeLinecap="round" />
          {s.paneele.map((p, j) =>
            p.fluegel ? <circle key={j} cx={p.mitte.x} cy={p.mitte.y} r={strich * 2.2} fill="#E73E3B" /> : null,
          )}
          {s.teilungen.map((t, j) => (
            <circle key={`t${j}`} cx={t.x} cy={t.y} r={strich * 1.2} fill="#fff" stroke="#737373" strokeWidth={strich * 0.6} />
          ))}
          {!klein && (
            <text
              x={(s.von.x + s.bis.x) / 2}
              y={(s.von.y + s.bis.y) / 2}
              dy={-schrift * 0.5}
              fontSize={schrift}
              textAnchor="middle"
              fill="#525252"
              style={{ paintOrder: "stroke", stroke: "#fff", strokeWidth: schrift / 4 }}
            >
              {i + 1}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
