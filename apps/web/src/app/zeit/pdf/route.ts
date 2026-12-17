import type { Db } from "@sio/db";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { zahlungsempfaengerLesen } from "@/module/belege/zahlteil";
import { benutzerNamen } from "@/module/verwaltung/benutzer";
import { abschlussVon, monatGrenzen, monatWerte } from "@/module/zeit/abschluss";
import { ferienkonto } from "@/module/zeit/absenzen";
import { darfZeitAndereSehen, modelleVon, zeitraumAuswerten } from "@/module/zeit/zeit";
import { zeitPdf } from "@/module/zeit/zeit-pdf";

/** Zeitabrechnung als PDF: ?monat=JJJJ-MM[&person=id]. Eigene immer, andere nur mit Recht «Zeit andere» (ohne Team-Einschränkung). */
export async function GET(req: Request) {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) return new Response("Nicht angemeldet.", { status: 401 });
  const url = new URL(req.url);
  const monat = url.searchParams.get("monat") ?? "";
  const person = url.searchParams.get("person") ?? sitzung.benutzerId;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monat)) return new Response("Monat fehlt.", { status: 400 });
  if (person !== sitzung.benutzerId && !darfZeitAndereSehen(sitzung.rollen)) return new Response("Keine Berechtigung.", { status: 403 });
  const d = db as unknown as Db;
  const name = (await benutzerNamen(d, [person])).get(person);
  if (!name) return new Response("Person nicht gefunden.", { status: 404 });
  const { von, bis } = monatGrenzen(monat);
  const jetzt = new Date();
  const [tage, werte, abschluss, modelle, konto, z] = await Promise.all([
    zeitraumAuswerten(d, person, von, bis, jetzt),
    monatWerte(d, person, monat, jetzt),
    abschlussVon(d, person, monat),
    modelleVon(d, person),
    ferienkonto(d, person, Number(monat.slice(0, 4))),
    zahlungsempfaengerLesen(d),
  ]);
  const modell = [...modelle].reverse().find((m) => m.gueltigAb <= bis) ?? null;
  const namen = await benutzerNamen(d, [abschluss?.freigegebenVon].filter((x): x is string => !!x));
  const datum = (x: Date) => new Intl.DateTimeFormat("de-CH", { dateStyle: "medium", timeZone: "Europe/Zurich" }).format(x);
  const status = !abschluss
    ? `nicht abgeschlossen (Stand ${datum(jetzt)})`
    : abschluss.status === "bestaetigt"
      ? `bestätigt am ${datum(abschluss.bestaetigtAm)}, Freigabe offen`
      : `freigegeben am ${datum(abschluss.freigegebenAm!)}${abschluss.freigegebenVon ? ` von ${namen.get(abschluss.freigegebenVon) ?? ""}` : ""}`;
  const monatName = new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monat}-01T00:00:00Z`));
  const pdf = await zeitPdf({
    name,
    monatName,
    pensum: modell ? `${modell.pensumBp / 100} %` : null,
    status,
    tage,
    saldoKumuliert: abschluss?.saldoKumuliert ?? werte.saldoKumuliert,
    auszahlungMinuten: abschluss?.auszahlungMinuten ?? werte.auszahlungMinuten,
    absenzTage: abschluss?.absenzTage ?? werte.absenzTage,
    ferienRest: konto.anspruch === null ? null : konto.rest,
    absender: z ? { name: z.name, strasse: z.strasse, hausnummer: z.hausnummer, plz: z.plz, ort: z.ort, land: z.land } : null,
    kontakt: z ? { telefon: z.telefon, email: z.email, webseite: z.webseite } : null,
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Zeitabrechnung-${monat}-${name.replace(/[^A-Za-z0-9äöüÄÖÜ-]+/g, "_")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
