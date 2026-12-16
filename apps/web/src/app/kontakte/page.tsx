import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { KONTAKT_ROLLEN, KONTAKT_ROLLEN_NAMEN, kontaktListe } from "@/module/kontakte/kontakte";

export const dynamic = "force-dynamic";

export default async function Kontakte({ searchParams }: { searchParams: Promise<{ suche?: string; rolle?: string; inaktive?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "lesen")) redirect("/");
  const bearbeiten = darf(sitzung.rollen, "kontakte_projekte", "bearbeiten");
  const { suche = "", rolle = "", inaktive } = await searchParams;
  const liste = await kontaktListe(db as unknown as Db, { suche, rolle, auchInaktive: inaktive === "ja" });

  return (
    <Rahmen sitzung={sitzung}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Kontakte</h1>
        {bearbeiten && (
          <div className="flex gap-2">
            <Link href="/kontakte/neu?art=firma" className="rounded-md border px-3 py-1.5 text-sm">Neue Firma</Link>
            <Link href="/kontakte/neu?art=person" className="rounded-md border px-3 py-1.5 text-sm">Neue Person</Link>
          </div>
        )}
      </div>
      <p className="mt-2 text-neutral-600">Endkunden, Fachpartner, Lieferanten und Architekten. Jede Firma und jede Person gibt es nur einmal.</p>
      <form className="mt-6 flex flex-wrap items-center gap-2" role="search">
        <input name="suche" defaultValue={suche} placeholder="Name, Ort, PLZ, Nummer oder E-Mail" className="w-80 rounded-md border px-3 py-1.5" aria-label="Kontakte suchen" />
        <select name="rolle" defaultValue={rolle} className="rounded-md border px-2 py-1.5 text-sm" aria-label="Rolle">
          <option value="">alle Rollen</option>
          {KONTAKT_ROLLEN.map((r) => (
            <option key={r} value={r}>{KONTAKT_ROLLEN_NAMEN[r]}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="inaktive" value="ja" defaultChecked={inaktive === "ja"} /> auch inaktive
        </label>
        <button className="rounded-md border px-3 py-1.5 text-sm">Suchen</button>
      </form>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-neutral-500">
            <th className="py-2 pr-3">Nr.</th>
            <th className="pr-3">Name</th>
            <th className="pr-3">Ort</th>
            <th className="pr-3">Rollen</th>
            <th className="pr-3">Telefon</th>
            <th>E-Mail</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((k) => (
            <tr key={k.id} className={`border-b ${k.aktiv ? "" : "text-neutral-400"}`}>
              <td className="py-2 pr-3 font-mono">{k.nummer}</td>
              <td className="pr-3">
                <Link href={`/kontakte/${k.id}`} className="underline">{k.anzeigename}</Link>
                {k.firma && <span className="text-neutral-500">{`, ${k.firma}`}</span>}
              </td>
              <td className="pr-3">{[k.plz, k.ort].filter(Boolean).join(" ")}</td>
              <td className="pr-3">{k.rollen.map((r) => KONTAKT_ROLLEN_NAMEN[r]).join(", ")}</td>
              <td className="pr-3 whitespace-nowrap">{k.telefon ?? ""}</td>
              <td>{k.email ?? ""}</td>
            </tr>
          ))}
          {liste.length === 0 && (
            <tr>
              <td colSpan={6} className="py-6 text-neutral-500">{suche || rolle ? "Keine Treffer." : "Noch keine Kontakte erfasst."}</td>
            </tr>
          )}
        </tbody>
      </table>
    </Rahmen>
  );
}
