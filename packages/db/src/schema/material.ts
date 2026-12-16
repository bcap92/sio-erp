import { boolean, date, index, integer, numeric, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * Artikelstamm (Soll-Konzept, Materialwirtschaft): jeder Artikel genau einmal, mit Einheit, Lagereinheit,
 * Mindestbestand und «lagergeführt» oder «auftragsbezogen». Preise werden am Artikel verwaltet (ADR 0007).
 */
/**
 * Einheiten werden vom Administrator verwaltet (Entscheid Burak 16.12.2026, offene Frage 14).
 * Das Kürzel ist zugleich Schlüssel und Anzeige (z. B. «Stk», «m²»); es bleibt fest, sobald Artikel es verwenden.
 * Nicht mehr gebrauchte Einheiten werden deaktiviert, nicht gelöscht.
 */
export const einheit = pgTable("einheit", {
  kuerzel: text("kuerzel").primaryKey(),
  bezeichnung: text("bezeichnung").notNull(),
  aktiv: boolean("aktiv").notNull().default(true),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
});

export const beschaffungEnum = pgEnum("beschaffung", ["lagergefuehrt", "auftragsbezogen"]);
export const preisartEnum = pgEnum("preisart", ["einstand", "kalkulation"]);

export const artikel = pgTable(
  "artikel",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nummer: text("nummer").notNull().unique(),
    bezeichnung: text("bezeichnung").notNull(),
    einheit: text("einheit")
      .notNull()
      .references(() => einheit.kuerzel, { onDelete: "restrict", onUpdate: "restrict" }),
    beschaffung: beschaffungEnum("beschaffung").notNull().default("lagergefuehrt"),
    /** Lagereinheit für Profile: Stangenlänge in mm (z. B. 6000); leer = keine Stangenware */
    lagerlaengeMm: integer("lagerlaenge_mm"),
    /** Abwicklung (beschichtete Umfangslänge) eines Profils in mm; Fläche pro Meter = Abwicklung / 1000 m² */
    abwicklungMm: integer("abwicklung_mm"),
    /** Eloxierte Abwicklung in mm, falls abweichend */
    abwicklungEloxiertMm: integer("abwicklung_eloxiert_mm"),
    /** Mindestbestand in Lagereinheiten (Stangen bzw. Einheit) */
    mindestbestand: integer("mindestbestand"),
    aktiv: boolean("aktiv").notNull().default(true),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("artikel_bezeichnung_idx").on(t.bezeichnung)],
);

/** Preise je Artikel mit Gültigkeit; der gültige Preis ist der jüngste mit gueltig_ab <= Stichtag. Betrag in Rappen pro Einheit. */
export const artikelPreis = pgTable(
  "artikel_preis",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    artikelId: uuid("artikel_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "cascade" }),
    preisart: preisartEnum("preisart").notNull(),
    betragRappen: integer("betrag_rappen").notNull(),
    gueltigAb: date("gueltig_ab").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("artikel_preis_eindeutig").on(t.artikelId, t.preisart, t.gueltigAb)],
);

/**
 * Vorgabewerte (Parameter), z. B. technische COVER-Masse oder Erfolgsfaktoren der Kalkulation.
 * Werte als exakte Dezimalzahl (numeric) mit Gültigkeit, damit alte Berechnungen nachvollziehbar bleiben.
 */
export const vorgabeBereichEnum = pgEnum("vorgabe_bereich", ["cover_technik", "kalkulation"]);

export const vorgabe = pgTable("vorgabe", {
  schluessel: text("schluessel").primaryKey(),
  bereich: vorgabeBereichEnum("bereich").notNull(),
  bezeichnung: text("bezeichnung").notNull(),
  /** Einheit zur Anzeige, z. B. «mm», «Faktor» */
  einheit: text("einheit"),
  /** Herkunft, z. B. «Ci40 Vorgabewert 7, ungeprüft» */
  herkunft: text("herkunft"),
});

export const vorgabeWert = pgTable(
  "vorgabe_wert",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schluessel: text("schluessel")
      .notNull()
      .references(() => vorgabe.schluessel, { onDelete: "cascade" }),
    wert: numeric("wert").notNull(),
    gueltigAb: date("gueltig_ab").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("vorgabe_wert_eindeutig").on(t.schluessel, t.gueltigAb)],
);
