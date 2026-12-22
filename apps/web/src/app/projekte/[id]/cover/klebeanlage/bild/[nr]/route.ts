import { bmpKodieren, montagebildDateiname, montagebildPixel } from "@sio/cover";
import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { klebeanlageDatei } from "@/module/cover/klebeanlage";

/** Montagebild einer Scheibe (Nummer wie im Glas-XML) als BMP; ?anlage=… wie beim Glas-XML. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; nr: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfAnlageLesen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id, nr } = await params;
  const d = await klebeanlageDatei(db as unknown as Db, id, new URL(req.url).searchParams.getAll("anlage"));
  const b = d?.bilder.find((x) => String(x.nummer) === nr);
  if (!d || !b) return new Response("Bild nicht gefunden.", { status: 404 });
  const name = montagebildDateiname(d.dateiname.split("_")[0] ?? "Auftrag", b.nummer);
  return new Response(new Uint8Array(bmpKodieren(montagebildPixel(b.scheibe))), { headers: { "Content-Type": "image/bmp", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, no-store" } });
}
