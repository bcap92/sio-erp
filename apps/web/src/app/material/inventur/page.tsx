import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { Seitenkopf } from "@/components/ui";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { mengeText } from "@/module/belege/berechnung";
import { zaehlliste } from "@/module/material/inventur";
import { lagerplaetzeListe } from "@/module/material/lagerplaetze";
import { ZaehlFormular } from "./zaehlformular";

export const dynamic = "force-dynamic";

export default async function Inventur({ searchParams }: { searchParams: Promise<{ platz?: string; bestand?: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "material", "bearbeiten")) redirect("/");
  const { platz = "", bestand = "" } = await searchParams;
  const d = db as unknown as Db;
  const [plaetze, zeilen] = await Promise.all([lagerplaetzeListe(d, true), zaehlliste(d, platz || null)]);
  const mitBestand = bestand === "1";
  const pdf = `/material/inventur/pdf?${new URLSearchParams({ ...(platz ? { platz } : {}), ...(mitBestand ? { bestand: "1" } : {}) })}`;

  return (
    <Rahmen sitzung={sitzung}>
      <Seitenkopf
        titel="Inventur"
        unter="Zählliste je Lagerplatz drucken, zählen und die gezählten Mengen hier erfassen. Ohne Buchbestand zählen (Blindzählung) ist genauer."
        aktionen={<a href={pdf} className="rounded-full border border-linie bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 no-underline shadow-sm hover:bg-neutral-50">Zählliste PDF</a>}
      />
      <form className="mb-4 flex flex-wrap items-center gap-3">
        <select name="platz" defaultValue={platz} aria-label="Lagerplatz">
          <option value="">alle Lagerplätze</option>
          {plaetze.map((p) => <option key={p.id} value={p.id}>{p.code}{p.bezeichnung ? ` · ${p.bezeichnung}` : ""}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="bestand" value="1" defaultChecked={mitBestand} />Buchbestand anzeigen</label>
        <button data-neutral>Anzeigen</button>
      </form>
      {zeilen.length === 0 ? (
        <p className="text-sm text-neutral-500">Keine lagergeführten Artikel an diesem Lagerplatz.</p>
      ) : (
        <ZaehlFormular
          zeilen={zeilen.map((z) => ({
            key: `z:${z.lagerplatzId}:${z.artikelId}`,
            platz: z.platz,
            nummer: z.nummer,
            bezeichnung: z.bezeichnung,
            einheit: z.einheit.text,
            buch: mitBestand ? mengeText(z.buchTausendstel) : null,
          }))}
        />
      )}
    </Rahmen>
  );
}
