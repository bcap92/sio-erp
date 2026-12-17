import { sql } from "drizzle-orm";
import { check, date, index, integer, pgEnum, pgTable, text, timestamp, unique, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { kontakt } from "./kontakte";
import { artikel } from "./material";
import { projekt } from "./projekte";

/**
 * Belege (Soll-Konzept «Verkauf und Belege»). Belegnummer wie HBS: 6-stellig, eine gemeinsame Folge für alle
 * Belegarten, Start bei 200000 (HBS heute ca. 126000; Entscheid Burak 16.12.2026, Frage 23). Die Projektnummer
 * steht separat auf dem Dokument.
 */
export const belegArtEnum = pgEnum("beleg_art", ["offerte", "auftragsbestaetigung", "vorauszahlung", "akonto", "lieferschein", "rechnung", "gutschrift"]);
export const belegStatusEnum = pgEnum("beleg_status", ["entwurf", "abgeschlossen", "storniert"]);

export const beleg = pgTable(
  "beleg",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nummer: integer("nummer").generatedByDefaultAsIdentity({ startWith: 200000 }).notNull().unique(),
    art: belegArtEnum("art").notNull(),
    status: belegStatusEnum("status").notNull().default("entwurf"),
    projektId: uuid("projekt_id")
      .notNull()
      .references(() => projekt.id, { onDelete: "restrict" }),
    /** Empfänger (bei Offerte, AB, Rechnung: Fachpartner bzw. Rechnungsempfänger des Projekts) */
    empfaengerId: uuid("empfaenger_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "restrict" }),
    /** Vorgängerbeleg (Offerte -> AB -> Rechnung) */
    vorgaengerId: uuid("vorgaenger_id").references((): AnyPgColumn => beleg.id, { onDelete: "set null" }),
    datum: date("datum").notNull(),
    titel: text("titel").notNull(),
    einleitung: text("einleitung"),
    schluss: text("schluss"),
    /** Rabatt in Hundertstelprozent, beim Anlegen vom Fachpartner übernommen, änderbar solange Entwurf */
    rabattBp: integer("rabatt_bp").notNull().default(0),
    /** MWST-Satz in Hundertstelprozent, beim Anlegen aus den Vorgabewerten übernommen */
    mwstSatzBp: integer("mwst_satz_bp").notNull(),
    /** Rechnungen: Zahlungsfrist in Tagen ab Belegdatum (Fachpartner, sonst allgemeine Vorgabe) */
    zahlungsfristTage: integer("zahlungsfrist_tage"),
    /** Auftragsbestätigung: zugesagter Liefertermin; Grundlage der Rückwärtsterminierung im Werkauftrag */
    liefertermin: date("liefertermin"),
    erstelltVon: text("erstellt_von").references(() => user.id, { onDelete: "set null" }),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("beleg_projekt_idx").on(t.projektId),
    check("beleg_saetze", sql`${t.rabattBp} between 0 and 10000 and ${t.mwstSatzBp} between 0 and 10000`),
  ],
);

export const belegPosition = pgTable(
  "beleg_position",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    belegId: uuid("beleg_id")
      .notNull()
      .references(() => beleg.id, { onDelete: "cascade" }),
    pos: integer("pos").notNull(),
    artikelId: uuid("artikel_id").references(() => artikel.id, { onDelete: "restrict" }),
    text: text("text").notNull(),
    /** Menge in Tausendsteln der Einheit */
    mengeTausendstel: integer("menge_tausendstel").notNull(),
    einheit: text("einheit").notNull(),
    einzelpreisRappen: integer("einzelpreis_rappen").notNull(),
    rabattBp: integer("rabatt_bp").notNull().default(0),
    /** Abzugsposition der Schlussrechnung: verweist auf die abgezogene Anzahlungsrechnung */
    anzahlungBelegId: uuid("anzahlung_beleg_id").references((): AnyPgColumn => beleg.id, { onDelete: "restrict" }),
  },
  (t) => [unique("beleg_position_pos").on(t.belegId, t.pos), check("beleg_position_rabatt", sql`${t.rabattBp} between 0 and 10000`)],
);

/**
 * Zahlungsempfänger für die QR-Rechnung (SIO als Firma). Genau eine Zeile (id = 1), erfasst vom Administrator.
 * QR-IBAN mit QR-Referenz (Entscheid Burak 16.12.2026). Kontodaten nie im Code oder in Tests.
 */
export const zahlungsempfaenger = pgTable(
  "zahlungsempfaenger",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    strasse: text("strasse"),
    hausnummer: text("hausnummer"),
    plz: text("plz").notNull(),
    ort: text("ort").notNull(),
    land: text("land").notNull().default("CH"),
    qrIban: text("qr_iban").notNull(),
    /** Kontakt für die Fusszeile der Belege (SIO-Briefbogen) */
    telefon: text("telefon"),
    email: text("email"),
    webseite: text("webseite"),
    geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("zahlungsempfaenger_einzeln", sql`${t.id} = 1`)],
);
