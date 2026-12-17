import { boolean, check, date, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth";

/**
 * Zeiterfassung (Soll-Konzept «Zeiterfassung und Personal»): Arbeitszeitmodell je Person, Feiertage,
 * Stempelungen Kommen/Gehen/Pause. Grundlage für Soll/Ist, Gleitzeitsaldo und die Monats-Zeitabrechnung.
 */

/**
 * Arbeitszeitmodell je Person mit Gültigkeit: Wochen-Sollzeit bei 100 % (Entscheid 16.12.2026: 40 h) und Pensum.
 * Keine Standardwerte: Personal erfasst beides ausdrücklich. Das gültige Modell ist das jüngste mit gueltig_ab <= Tag.
 */
export const arbeitszeitmodell = pgTable(
  "arbeitszeitmodell",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    gueltigAb: date("gueltig_ab").notNull(),
    /** Wochen-Sollzeit bei 100 % in Minuten (40 h = 2400) */
    wochenMinuten100: integer("wochen_minuten_100").notNull(),
    /** Pensum in Hundertstelprozent (100 % = 10000) */
    pensumBp: integer("pensum_bp").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("arbeitszeitmodell_benutzer_idx").on(t.benutzerId, t.gueltigAb),
    check("arbeitszeitmodell_werte", sql`${t.wochenMinuten100} between 1 and 4200 and ${t.pensumBp} between 1 and 10000`),
  ],
);

/** Feiertage (Kanton) je Datum; Anteil in Prozent (100 = ganzer Tag, 50 = halber Tag). Personal pflegt sie je Jahr. */
export const feiertag = pgTable(
  "feiertag",
  {
    datum: date("datum").primaryKey(),
    bezeichnung: text("bezeichnung").notNull(),
    anteilProzent: integer("anteil_prozent").notNull(),
  },
  (t) => [check("feiertag_anteil", sql`${t.anteilProzent} in (50, 100)`)],
);

export const stempelArtEnum = pgEnum("stempel_art", ["kommen", "gehen", "pause_beginn", "pause_ende"]);
export const stempelQuelleEnum = pgEnum("stempel_quelle", ["browser", "terminal", "tablet", "handy", "nachtrag"]);

/**
 * Stempelungen. Korrekturen löschen nie: eine falsche Stempelung wird mit Grund storniert, ein Nachtrag
 * bekommt die Quelle «nachtrag» und den Grund. Alles ist im Protokoll nachvollziehbar.
 */
export const stempelung = pgTable(
  "stempelung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull(),
    art: stempelArtEnum("art").notNull(),
    quelle: stempelQuelleEnum("quelle").notNull(),
    /** Grund bei Nachtrag oder Storno */
    grund: text("grund"),
    storniert: boolean("storniert").notNull().default(false),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stempelung_benutzer_zeit_idx").on(t.benutzerId, t.zeitpunkt),
    check("stempelung_grund", sql`${t.quelle} <> 'nachtrag' or ${t.grund} is not null`),
  ],
);
