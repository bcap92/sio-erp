import QRCode from "qrcode";
import { betragText, ibanAnzeigen, qrReferenzAnzeigen, type QrAdresse } from "@/module/belege/qr";
import type { Zahlteil as ZahlteilDaten } from "@/module/belege/zahlteil";

/** Schweizerkreuz in der Mitte des QR-Codes (7 × 7 mm auf 46 × 46 mm). */
function Kreuz() {
  return (
    <svg viewBox="0 0 19.8 19.8" className="absolute top-1/2 left-1/2 h-[7mm] w-[7mm] -translate-x-1/2 -translate-y-1/2" aria-hidden>
      <rect width="19.8" height="19.8" fill="#fff" />
      <rect x="1.4" y="1.4" width="17" height="17" fill="#000" />
      <rect x="8.3" y="4" width="3.3" height="11" fill="#fff" />
      <rect x="4.4" y="7.9" width="11" height="3.3" fill="#fff" />
    </svg>
  );
}

function Adresse({ a }: { a: QrAdresse }) {
  return (
    <>
      <div>{a.name}</div>
      {(a.strasse || a.hausnummer) && <div>{[a.strasse, a.hausnummer].filter(Boolean).join(" ")}</div>}
      <div>{`${a.land !== "CH" ? `${a.land}-` : ""}${a.plz} ${a.ort}`}</div>
    </>
  );
}

const titel = "text-[6pt] font-bold";
const titelZ = "text-[8pt] font-bold";

/**
 * QR-Zahlteil mit Empfangsschein nach SIX-Style-Guide (Masse in mm). Der PDF-Druck folgt mit der Druckausgabe;
 * hier zur Kontrolle auf dem Bildschirm und für den Browserdruck.
 */
export async function Zahlteil({ z }: { z: ZahlteilDaten }) {
  const svg = await QRCode.toString(z.inhalt, { type: "svg", errorCorrectionLevel: "M", margin: 0 });
  const konto = ibanAnzeigen(z.qrIban);
  const ref = qrReferenzAnzeigen(z.referenz);
  const betrag = betragText(z.betragRappen).replace(/\B(?=(\d{3})+(?!\d)\.)/g, " ");
  return (
    <section aria-label="QR-Zahlteil" className="mt-10 flex h-[105mm] w-[210mm] border-t border-dashed border-neutral-400 bg-white font-sans text-black">
      <div className="flex w-[62mm] flex-col border-r border-dashed border-neutral-400 p-[5mm] text-[8pt] leading-[9pt]">
        <div className="text-[11pt] font-bold">Empfangsschein</div>
        <div className="mt-[3mm] space-y-[2.5mm]">
          <div><div className={titel}>Konto / Zahlbar an</div><div>{konto}</div><Adresse a={z.empfaenger} /></div>
          <div><div className={titel}>Referenz</div><div>{ref}</div></div>
          <div><div className={titel}>Zahlbar durch</div><Adresse a={z.zahler} /></div>
        </div>
        <div className="mt-auto flex gap-[6mm]">
          <div><div className={titel}>Währung</div><div>CHF</div></div>
          <div><div className={titel}>Betrag</div><div>{betrag}</div></div>
        </div>
        <div className={`${titel} mt-[4mm] self-end`}>Annahmestelle</div>
      </div>
      <div className="flex w-[148mm] p-[5mm] text-[10pt] leading-[11pt]">
        <div className="flex w-[51mm] flex-col">
          <div className="text-[11pt] font-bold">Zahlteil</div>
          <div className="relative mt-[5mm] h-[46mm] w-[46mm] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="relative -mt-[46mm] h-[46mm] w-[46mm]"><Kreuz /></div>
          <div className="mt-auto flex gap-[6mm]">
            <div><div className={titelZ}>Währung</div><div>CHF</div></div>
            <div><div className={titelZ}>Betrag</div><div>{betrag}</div></div>
          </div>
        </div>
        <div className="space-y-[3mm]">
          <div><div className={titelZ}>Konto / Zahlbar an</div><div>{konto}</div><Adresse a={z.empfaenger} /></div>
          <div><div className={titelZ}>Referenz</div><div>{ref}</div></div>
          <div><div className={titelZ}>Zusätzliche Informationen</div><div>{z.mitteilung}</div></div>
          <div><div className={titelZ}>Zahlbar durch</div><Adresse a={z.zahler} /></div>
        </div>
      </div>
    </section>
  );
}
