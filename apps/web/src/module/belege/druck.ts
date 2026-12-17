import type { Db } from "@sio/db";
import { anzeigename, kontaktLesen } from "../kontakte/kontakte";
import { BELEG_ART_NAMEN, belegLesen } from "./belege";
import { belegPdf, type BelegDruck } from "./pdf";
import { zahlteilLesen, zahlungsempfaengerLesen } from "./zahlteil";

/** Druckdaten eines Belegs (nur mit Preisrecht aufrufen). null, wenn der Beleg fehlt. */
export async function belegDruckdaten(db: Db, id: string): Promise<BelegDruck | null> {
  const b = await belegLesen(db, id, true);
  if (!b || !b.total) return null;
  const k = await kontaktLesen(db, b.empfaengerId);
  const firma = k?.firmaId ? await kontaktLesen(db, k.firmaId) : null;
  const empfaengerZeilen = k
    ? [
        firma ? anzeigename(firma) : null,
        k.art === "person" ? [k.anrede, k.vorname, k.name].filter(Boolean).join(" ") : anzeigename(k),
        k.zusatz,
        k.strasse,
        [k.land !== "CH" ? `${k.land}-${k.plz ?? ""}` : k.plz, k.ort].filter(Boolean).join(" "),
      ].filter((z): z is string => !!z && z.trim() !== "")
    : [b.empfaenger?.name ?? ""];
  const z = await zahlungsempfaengerLesen(db);
  const zt = await zahlteilLesen(db, id);
  return {
    artName: BELEG_ART_NAMEN[b.art],
    nummer: b.nummer,
    datum: b.datum,
    entwurf: b.status === "entwurf",
    titel: b.titel,
    projektNummer: b.projekt?.nummer ?? null,
    absender: z ? { name: z.name, strasse: z.strasse, hausnummer: z.hausnummer, plz: z.plz, ort: z.ort, land: z.land } : null,
    kontakt: z ? { telefon: z.telefon, email: z.email, webseite: z.webseite } : null,
    empfaenger: { zeilen: empfaengerZeilen },
    einleitung: b.einleitung,
    schluss: b.schluss,
    positionen: b.positionen.map((p) => ({
      pos: p.pos,
      text: p.text,
      mengeTausendstel: p.mengeTausendstel,
      einheit: p.einheit,
      einzelpreisRappen: p.einzelpreisRappen ?? 0,
      rabattBp: p.rabattBp ?? 0,
      betragRappen: p.betragRappen ?? 0,
    })),
    rabattBp: b.rabattBp ?? 0,
    mwstSatzBp: b.mwstSatzBp,
    total: b.total,
    zahlbar: b.zahlungsfristTage !== null && b.faellig ? { tage: b.zahlungsfristTage, bis: b.faellig } : null,
    zahlteil: zt && !("fehler" in zt) ? zt : null,
  };
}

export async function belegPdfErzeugen(db: Db, id: string): Promise<{ datei: Buffer; name: string } | null> {
  const d = await belegDruckdaten(db, id);
  if (!d) return null;
  return { datei: await belegPdf(d), name: `${d.artName.replace(/\s/g, "_")}_${d.nummer}${d.entwurf ? "_Entwurf" : ""}.pdf` };
}
