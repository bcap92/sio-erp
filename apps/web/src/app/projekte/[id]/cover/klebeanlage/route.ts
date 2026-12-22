import { bmpKodieren, montagebildDateiname, montagebildPixel } from "@sio/cover";
import type { Db } from "@sio/db";
import { zipSync } from "fflate";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { darfAnlageLesen } from "@/module/cover/anlage";
import { klebeanlageDatei } from "@/module/cover/klebeanlage";

/**
 * Glas-XML für die Klebeanlage: alle COVER-Anlagen des Projekts oder die mit ?anlage=… gewählten.
 * ?zip=1: ZIP mit XML und Montagebildern (BMP je Scheibe mit Bohrungen, Ci40 «XML Montage»).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  if (!darfAnlageLesen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const { id } = await params;
  const url = new URL(req.url);
  const d = await klebeanlageDatei(db as unknown as Db, id, url.searchParams.getAll("anlage"));
  if (!d) return new Response("Keine Anlage gefunden.", { status: 404 });
  const xml = "\uFEFF" + d.xml;
  if (url.searchParams.get("zip") === "1") {
    const auftrag = d.dateiname.split("_")[0] ?? "Auftrag";
    const dateien: Record<string, Uint8Array> = { [d.dateiname]: new TextEncoder().encode(xml) };
    for (const b of d.bilder) dateien[montagebildDateiname(auftrag, b.nummer)] = bmpKodieren(montagebildPixel(b.scheibe));
    const zip = zipSync(dateien, { level: 6 });
    const name = encodeURIComponent(d.dateiname.replace(/\.xml$/, ".zip"));
    return new Response(new Uint8Array(zip), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename*=UTF-8''${name}`, "Cache-Control": "private, no-store" } });
  }
  const name = encodeURIComponent(d.dateiname);
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${name}`, "Cache-Control": "private, no-store" },
  });
}
