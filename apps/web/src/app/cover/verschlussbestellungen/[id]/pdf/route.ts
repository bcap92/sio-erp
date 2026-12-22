import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { zahlungsempfaengerLesen } from "@/module/belege/zahlteil";
import { darfGlasBestellen } from "@/module/cover/glasbestellung";
import { VERSCHLUSS_GRUPPE_NAMEN, verschlussbestellungLesen } from "@/module/cover/verschlussbestellung";
import { verschlussbestellungPdf } from "@/module/cover/verschlussbestellung-pdf";
import { anzeigename, kontaktLesen } from "@/module/kontakte/kontakte";

/** PDF der Bestellung Seil oder Drehgriff; nur wer Material bearbeiten darf. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfGlasBestellen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id } = await params;
  const d = db as unknown as Db;
  const b = await verschlussbestellungLesen(d, id);
  if (!b) return new Response("Bestellung nicht gefunden.", { status: 404 });
  const [k, z] = await Promise.all([kontaktLesen(d, b.lieferantId), zahlungsempfaengerLesen(d)]);
  const lieferant = k
    ? [anzeigename(k), k.zusatz, k.strasse, [k.land !== "CH" ? `${k.land}-${k.plz ?? ""}` : k.plz, k.ort].filter(Boolean).join(" ")].filter((x): x is string => !!x && x.trim() !== "")
    : [b.lieferant];
  const pdf = await verschlussbestellungPdf({
    nummer: b.nummer,
    titel: `Bestellung ${VERSCHLUSS_GRUPPE_NAMEN[b.gruppe]}`,
    datum: b.datum,
    liefertermin: b.liefertermin,
    bemerkung: b.bemerkung,
    entwurf: b.status === "entwurf",
    absender: z ? { name: z.name, strasse: z.strasse, hausnummer: z.hausnummer, plz: z.plz, ort: z.ort, land: z.land } : null,
    kontakt: z ? { telefon: z.telefon, email: z.email, webseite: z.webseite } : null,
    lieferant,
    positionen: b.positionen,
  });
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${VERSCHLUSS_GRUPPE_NAMEN[b.gruppe]}-${b.nummer}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
