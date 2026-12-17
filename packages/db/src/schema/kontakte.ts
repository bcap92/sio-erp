import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

/**
 * Kontaktstamm (Soll-Konzept, Modul «Kontakte und CRM»): Firmen und Personen gibt es nur einmal.
 * Ein Kontakt kann mehrere Rollen haben (z. B. Fachpartner und Lieferant). Personen können zu einer Firma gehören
 * (Ansprechpersonen). Projektbezogene Adressen (Lieferung, Rechnung, Liegenschaft) folgen mit dem Projekt.
 */
export const kontaktArtEnum = pgEnum("kontakt_art", ["firma", "person"]);
export const kontaktRolleEnum = pgEnum("kontakt_rolle_art", ["endkunde", "fachpartner", "lieferant", "architekt"]);

export const kontakt = pgTable(
  "kontakt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * Kundennummer. Die HBS-Kundennummern werden bei der Migration übernommen (Entscheid Burak 16.12.2026, Frage 18);
     * danach zählt die Folge ab der höchsten übernommenen Nummer weiter (siehe kontaktNummernfolgeNachziehen).
     */
    nummer: integer("nummer").generatedByDefaultAsIdentity({ startWith: 10000 }).notNull().unique(),
    art: kontaktArtEnum("art").notNull(),
    /** Firmenname bzw. Nachname */
    name: text("name").notNull(),
    vorname: text("vorname"),
    /** Anrede bei Personen, z. B. «Frau», «Herr» */
    anrede: text("anrede"),
    /** Zusatz, z. B. Abteilung oder c/o */
    zusatz: text("zusatz"),
    /** Person gehört zu dieser Firma (Ansprechperson) */
    firmaId: uuid("firma_id").references((): AnyPgColumn => kontakt.id, { onDelete: "set null" }),
    funktion: text("funktion"),
    strasse: text("strasse"),
    plz: text("plz"),
    ort: text("ort"),
    land: text("land").notNull().default("CH"),
    telefon: text("telefon"),
    mobile: text("mobile"),
    email: text("email"),
    web: text("web"),
    notiz: text("notiz"),
    /**
     * Rabatt des Fachpartners in Hundertstelprozent (1250 = 12,50 %), wird in Offerte und Rechnung abgezogen
     * (Entscheid Burak 16.12.2026, Frage 19: ein Rabattsatz je Fachpartner). Leer bei anderen Kontakten.
     */
    rabattBp: integer("rabatt_bp"),
    /** Zahlungsfrist in Tagen für Fachpartner (Entscheid Burak 16.12.2026); leer = allgemeine Frist aus den Vorgaben */
    zahlungsfristTage: integer("zahlungsfrist_tage"),
    /** Normalisierter Name für Suche und Dublettenprüfung (klein, ohne Rechtsform und Sonderzeichen) */
    suchname: text("suchname").notNull(),
    aktiv: boolean("aktiv").notNull().default(true),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("kontakt_rabatt_bereich", sql`${t.rabattBp} between 0 and 10000`),
    check("kontakt_zahlungsfrist_bereich", sql`${t.zahlungsfristTage} between 0 and 365`),
    index("kontakt_suchname_idx").on(t.suchname),
    index("kontakt_email_idx").on(t.email),
    index("kontakt_firma_idx").on(t.firmaId),
  ],
);

export const kontaktRolle = pgTable(
  "kontakt_rolle",
  {
    kontaktId: uuid("kontakt_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "cascade" }),
    rolle: kontaktRolleEnum("rolle").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kontaktId, t.rolle] })],
);
