export function Status({ s }: { s: { meldung?: string; fehler?: string } }) {
  if (s.fehler) return <span role="alert" className="text-sm text-red-700">{s.fehler}</span>;
  if (s.meldung) return <span className="text-sm text-green-700">{s.meldung}</span>;
  return null;
}
