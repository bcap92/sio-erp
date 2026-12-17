import type { Db } from "@sio/db";
import { darf } from "@sio/rechte";
import { redirect } from "next/navigation";
import { Rahmen } from "@/components/rahmen";
import { db } from "@/lib/db";
import { aktuelleSitzung } from "@/lib/sitzung";
import { ibanAnzeigen } from "@/module/belege/qr";
import { zahlungsempfaengerLesen } from "@/module/belege/zahlteil";
import { ZahlungsempfaengerFormular } from "./formular";

export const dynamic = "force-dynamic";

export default async function Zahlungsempfaenger() {
  const sitzung = await aktuelleSitzung();
  if (!sitzung) redirect("/anmelden");
  if (!darf(sitzung.rollen, "einstellungen", "bearbeiten")) redirect("/");
  const z = await zahlungsempfaengerLesen(db as unknown as Db);

  return (
    <Rahmen sitzung={sitzung}>
      <h1 className="text-2xl font-semibold">Zahlungsempfänger</h1>
      <p className="mt-2 max-w-2xl text-neutral-600">
        Firma und QR-IBAN für den QR-Zahlteil auf Anzahlungs- und Schlussrechnungen. Jede Rechnung bekommt eine QR-Referenz aus der
        Belegnummer, damit Zahlungen später automatisch zugeordnet werden können. Nur eine QR-IBAN wird akzeptiert. Adresse, Telefon, E-Mail und Webseite stehen
        ausserdem in der Fusszeile aller Belege (SIO-Briefbogen).
      </p>
      <ZahlungsempfaengerFormular
        w={{
          name: z?.name ?? "",
          strasse: z?.strasse ?? "",
          hausnummer: z?.hausnummer ?? "",
          plz: z?.plz ?? "",
          ort: z?.ort ?? "",
          land: z?.land ?? "CH",
          qrIban: z ? ibanAnzeigen(z.qrIban) : "",
          telefon: z?.telefon ?? "",
          email: z?.email ?? "",
          webseite: z?.webseite ?? "",
        }}
      />
    </Rahmen>
  );
}
