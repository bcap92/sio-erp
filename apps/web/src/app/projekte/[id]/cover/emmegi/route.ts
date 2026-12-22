import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { emmegiDatei } from "@/module/cover/emmegi";

/** Emmegi-Job (TXT, CRLF wie Ci40): alle COVER-Anlagen des Projekts oder die mit ?anlage=… gewählten. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfAnlageLesen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id } = await params;
  const url = new URL(req.url);
  const d = await emmegiDatei(db as unknown as Db, id, url.searchParams.getAll("anlage"));
  if (!d) return new Response("Keine Anlage gefunden.", { status: 404 });
  const name = encodeURIComponent(d.dateiname);
  return new Response(d.text, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${name}`, "Cache-Control": "private, no-store" },
  });
}
