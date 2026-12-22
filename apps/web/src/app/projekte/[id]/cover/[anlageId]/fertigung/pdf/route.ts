import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { anlageFertigung } from "@/module/cover/fertigung";
import { fertigungPdf } from "@/module/cover/fertigung-pdf";

/** Profilliste und Sägeliste als PDF (Werkstatt). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; anlageId: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfAnlageLesen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id, anlageId } = await params;
  const f = await anlageFertigung(db as unknown as Db, anlageId);
  if (!f || f.projektId !== id) return new Response("Anlage nicht gefunden.", { status: 404 });
  const jetzt = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" }).format(new Date());
  const pdf = await fertigungPdf(f, jetzt);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Profilliste.pdf"`, "Cache-Control": "private, no-store" } });
}
