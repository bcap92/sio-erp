import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { zahlungsempfaengerLesen } from "@/module/belege/zahlteil";
import { zaehlliste } from "@/module/material/inventur";
import { lagerplaetzeListe } from "@/module/material/lagerplaetze";
import { zaehllistePdf } from "@/module/material/zaehlliste-pdf";
import { tagVon } from "@/module/zeit/berechnung";

/** Inventur-Zählliste als PDF; ?platz=<id> für einen Lagerplatz, ?bestand=1 mit Buchbestand. */
export async function GET(req: Request) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darf(sitzung.rollen, "material", "lesen")) return new Response("Keine Berechtigung.", { status: 403 });
  const u = new URL(req.url);
  const platz = u.searchParams.get("platz") || null;
  const d = db as unknown as Db;
  const [zeilen, plaetze, z] = await Promise.all([zaehlliste(d, platz), lagerplaetzeListe(d), zahlungsempfaengerLesen(d)]);
  const code = platz ? plaetze.find((p) => p.id === platz)?.code : null;
  if (platz && !code) return new Response("Lagerplatz nicht gefunden.", { status: 404 });
  const titel = `Inventur-Zählliste ${code ?? "alle Lagerplätze"}`;
  const pdf = await zaehllistePdf({
    titel,
    datum: tagVon(new Date()),
    mitBestand: u.searchParams.get("bestand") === "1",
    absender: z ? { name: z.name, strasse: z.strasse, hausnummer: z.hausnummer, plz: z.plz, ort: z.ort, land: z.land } : null,
    kontakt: z ? { telefon: z.telefon, email: z.email, webseite: z.webseite } : null,
    zeilen,
  });
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="zaehlliste-${code ?? "alle"}.pdf"`, "Cache-Control": "no-store" },
  });
}
