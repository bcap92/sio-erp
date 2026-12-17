import type { Db } from "@sio/db";
import { darf, darfPreiseSehen } from "@sio/rechte";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { KONTAKT_ROLLEN_NAMEN, basispunkteAnzeigen, firmenAuswahl, kontaktLesen } from "@/module/kontakte/kontakte";
import { PROJEKT_ROLLEN_NAMEN, PROJEKT_STATUS_NAMEN, projekteZuKontakt } from "@/module/projekte/projekte";
import { AktivFormular, KontaktFormular } from "../formular";

export const dynamic = "force-dynamic";

export default async function Kontakt({ params }: { params: Promise<{ id: string }> }) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "kontakte_projekte", "lesen")) redirect("/");
  const bearbeiten = darf(sitzung.rollen, "kontakte_projekte", "bearbeiten");
  const { id } = await params;
  const konditionen = darfPreiseSehen(sitzung.rollen);
  const k = await kontaktLesen(db as unknown as Db, id, konditionen);
  if (!k) notFound();
  const projekte = await projekteZuKontakt(db as unknown as Db, k.id);
  const neuesProjekt = k.rollen.includes("fachpartner") ? `/projekte/neu?besteller=${k.id}` : `/projekte/neu?endkunde=${k.id}`;
  const firmen = bearbeiten && k.art === "person" ? await firmenAuswahl(db as unknown as Db) : [];

  return (
    <Rahmen sitzung={sitzung}>
      <p className="text-sm"><Link href="/kontakte" className="underline">Kontakte</Link></p>
      <h1 className="mt-2 text-2xl font-semibold">
        {k.anzeigename} <span className="font-mono text-base text-neutral-500">{k.nummer}</span>
        {!k.aktiv && <span className="ml-2 rounded bg-neutral-100 px-2 text-sm">inaktiv</span>}
      </h1>
      <p className="mt-1 text-neutral-600">
        {[k.art === "firma" ? "Firma" : "Person", ...k.rollen.map((r) => KONTAKT_ROLLEN_NAMEN[r])].join(" · ")}
        {k.firma && (
          <>
            {" · "}
            <Link href={`/kontakte/${k.firma.id}`} className="underline">{k.firma.name}</Link>
          </>
        )}
      </p>

      {bearbeiten ? (
        <div className="mt-6">
          <KontaktFormular
            werte={{ ...k, rollen: k.rollen, ...(konditionen ? { rabatt: k.rabattBp === null ? "" : (k.rabattBp / 100).toFixed(2), zahlungsfrist: k.zahlungsfristTage === null ? "" : String(k.zahlungsfristTage) } : {}) }}
            firmen={firmen}
          />
          <div className="mt-3"><AktivFormular id={k.id} aktiv={k.aktiv} /></div>
        </div>
      ) : (
        <dl className="mt-6 grid max-w-2xl grid-cols-[10rem_1fr] gap-y-1 text-sm">
          {[
            ["Adresse", [k.zusatz, k.strasse, [k.plz, k.ort].filter(Boolean).join(" "), k.land !== "CH" ? k.land : null].filter(Boolean).join(", ")],
            ["Telefon", k.telefon],
            ["Mobile", k.mobile],
            ["E-Mail", k.email],
            ["Funktion", k.funktion],
            ["Notiz", k.notiz],
            ["Rabatt", k.rabattBp === null ? null : basispunkteAnzeigen(k.rabattBp)],
            ["Zahlungsfrist", k.zahlungsfristTage === null ? null : `${k.zahlungsfristTage} Tage`],
          ]
            .filter(([, w]) => w)
            .map(([t, w]) => (
              <div key={t} className="contents">
                <dt className="text-neutral-500">{t}</dt>
                <dd>{w}</dd>
              </div>
            ))}
        </dl>
      )}

      <section className="mt-10">
        <div className="flex items-center gap-4">
          <h2 className="text-lg font-semibold">Projekte</h2>
          {bearbeiten && k.aktiv && <Link href={neuesProjekt} className="rounded-md border px-3 py-1 text-sm">Neues Projekt</Link>}
        </div>
        {projekte.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Noch keine Projekte.</p>
        ) : (
          <ul className="mt-2 text-sm">
            {projekte.map((p) => (
              <li key={p.id} className="border-b py-1.5">
                <Link href={`/projekte/${p.id}`} className="font-mono underline">{p.nummer}</Link> {p.bezeichnung}
                <span className="ml-3 text-neutral-500">{`${p.rollen.map((r) => PROJEKT_ROLLEN_NAMEN[r]).join(", ")} · ${PROJEKT_STATUS_NAMEN[p.status]}`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {k.art === "firma" && (
        <section className="mt-10">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold">Ansprechpersonen</h2>
            {bearbeiten && (
              <Link href={`/kontakte/neu?art=person&firma=${k.id}`} className="rounded-md border px-3 py-1 text-sm">Person hinzufügen</Link>
            )}
          </div>
          {k.personen.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">Noch keine Ansprechpersonen.</p>
          ) : (
            <ul className="mt-2 text-sm">
              {k.personen.map((p) => (
                <li key={p.id} className={`border-b py-1.5 ${p.aktiv ? "" : "text-neutral-400"}`}>
                  <Link href={`/kontakte/${p.id}`} className="underline">{[p.name, p.vorname].filter(Boolean).join(" ")}</Link>
                  {p.funktion && <span className="text-neutral-500">{`, ${p.funktion}`}</span>}
                  <span className="ml-3 text-neutral-600">{[p.telefon ?? p.mobile, p.email].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </Rahmen>
  );
}
