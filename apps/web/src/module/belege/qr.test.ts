import { describe, expect, it } from "vitest";
import { betragText, ibanPruefen, istQrIban, mod10Rekursiv, qrInhalt, qrReferenz, qrReferenzAnzeigen, qrReferenzPruefen, strasseTrennen } from "./qr";

// Referenzwerte aus den öffentlichen Beispielen der SIX Implementation Guidelines QR-Rechnung (keine echten Konten)
const QR_IBAN_BEISPIEL = "CH44 3199 9123 0008 8901 2";
const IBAN_BEISPIEL = "CH93 0076 2011 6238 5295 7";

describe("QR-Referenz", () => {
  it("Prüfziffer Modulo 10 rekursiv wie im SIX-Beispiel", () => {
    expect(mod10Rekursiv("21000000000313947143000901")).toBe(7);
    expect(qrReferenzPruefen("21 00000 00003 13947 14300 09017")).toBe(true);
    expect(qrReferenzPruefen("210000000003139471430009018")).toBe(false);
  });
  it("aus der Belegnummer, 27 Stellen", () => {
    const r = qrReferenz(200004);
    expect(r).toHaveLength(27);
    expect(r.slice(0, 26)).toBe("00000000000000000000200004");
    expect(qrReferenzPruefen(r)).toBe(true);
    expect(qrReferenzAnzeigen("210000000003139471430009017")).toBe("21 00000 00003 13947 14300 09017");
  });
});

describe("IBAN", () => {
  it("Modulo 97 und QR-IBAN-Erkennung", () => {
    expect(ibanPruefen(QR_IBAN_BEISPIEL)).toBe(true);
    expect(istQrIban(QR_IBAN_BEISPIEL)).toBe(true);
    expect(ibanPruefen(IBAN_BEISPIEL)).toBe(true);
    expect(istQrIban(IBAN_BEISPIEL)).toBe(false);
    expect(ibanPruefen("CH44 3199 9123 0008 8901 3")).toBe(false);
    expect(ibanPruefen("DE89 3704 0044 0532 0130 00")).toBe(false);
  });
});

describe("Adresse und Betrag", () => {
  it("Strasse und Hausnummer trennen", () => {
    expect(strasseTrennen("Industriestrasse 12a")).toEqual({ strasse: "Industriestrasse", hausnummer: "12a" });
    expect(strasseTrennen("Rue du Lac 3-5")).toEqual({ strasse: "Rue du Lac", hausnummer: "3-5" });
    expect(strasseTrennen("Postfach")).toEqual({ strasse: "Postfach", hausnummer: null });
    expect(strasseTrennen(null)).toEqual({ strasse: null, hausnummer: null });
  });
  it("Betrag ohne Gleitkomma", () => {
    expect(betragText(61775)).toBe("617.75");
    expect(betragText(5)).toBe("0.05");
  });
});

describe("Inhalt Swiss QR Code", () => {
  const empfaenger = { name: "Beispiel Metallbau AG", strasse: "Werkstrasse", hausnummer: "1", plz: "3000", ort: "Bern", land: "CH" };
  const zahler = { name: "Muster Fenster AG", strasse: "Hauptgasse", hausnummer: "7", plz: "3600", ort: "Thun", land: "CH" };
  it("Feldreihenfolge nach Version 2.0, strukturierte Adressen", () => {
    const inhalt = qrInhalt({ qrIban: QR_IBAN_BEISPIEL, empfaenger, betragRappen: 61775, zahler, referenz: qrReferenz(200004), mitteilung: "Rechnung 200004" });
    expect(typeof inhalt).toBe("string");
    const z = (inhalt as string).split("\n");
    expect(z).toHaveLength(31);
    expect(z.slice(0, 4)).toEqual(["SPC", "0200", "1", "CH4431999123000889012"]);
    expect(z.slice(4, 11)).toEqual(["S", "Beispiel Metallbau AG", "Werkstrasse", "1", "3000", "Bern", "CH"]);
    expect(z.slice(11, 18)).toEqual(["", "", "", "", "", "", ""]);
    expect(z.slice(18, 20)).toEqual(["617.75", "CHF"]);
    expect(z.slice(20, 27)).toEqual(["S", "Muster Fenster AG", "Hauptgasse", "7", "3600", "Thun", "CH"]);
    expect(z.slice(27)).toEqual(["QRR", "00000000000000000000200004" + z[28]!.slice(26), "Rechnung 200004", "EPD"]);
  });
  it("lehnt normale IBAN, Betrag 0 und unvollständige Adressen ab", () => {
    const basis = { qrIban: QR_IBAN_BEISPIEL, empfaenger, betragRappen: 100, zahler, referenz: qrReferenz(1), mitteilung: "" };
    expect(qrInhalt({ ...basis, qrIban: IBAN_BEISPIEL })).toEqual({ fehler: "Die hinterlegte IBAN ist keine gültige QR-IBAN." });
    expect(qrInhalt({ ...basis, betragRappen: 0 })).toMatchObject({ fehler: expect.any(String) });
    expect(qrInhalt({ ...basis, zahler: { ...zahler, plz: "" } })).toMatchObject({ fehler: expect.stringContaining("unvollständig") });
  });
});
