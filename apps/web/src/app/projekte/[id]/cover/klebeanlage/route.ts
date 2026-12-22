import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { klebeanlageDatei } from "@/module/cover/klebeanlage";

/** Glas-XML für die Klebeanlage: alle COVER-Anlagen des Projekts oder die mit ?anlage=… gewählten. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfAnlageLesen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id } = await params;
  const ids = new URL(req.url).searchParams.getAll("anlage");
  const d = await klebeanlageDatei(db as unknown as Db, id, ids);
  if (!d) return new Response("Keine Anlage gefunden.", { status: 404 });
  const name = encodeURIComponent(d.dateiname);
  return new Response("\uFEFF" + d.xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${name}`, "Cache-Control": "private, no-store" },
  });
}
