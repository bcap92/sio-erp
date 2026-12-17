import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { belegPdfErzeugen } from "@/module/belege/druck";

/** PDF eines Belegs; nur wer Belege lesen und Preise sehen darf. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darf(sitzung.rollen, "belege", "lesen") || !darfPreiseSehen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id } = await params;
  const pdf = await belegPdfErzeugen(db as unknown as Db, id);
  if (!pdf) return new Response("Beleg nicht gefunden.", { status: 404 });
  return new Response(new Uint8Array(pdf.datei), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${pdf.name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
