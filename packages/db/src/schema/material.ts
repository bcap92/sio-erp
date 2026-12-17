import { boolean, check, date, index, integer, numeric, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { kontakt } from "./kontakte";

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
    /** Üblicher Lagerplatz (Vorschlag bei Zugang und Entnahme) */
    lagerplatzId: uuid("lagerplatz_id").references((): AnyPgColumn => lagerplatz.id, { onDelete: "set null" }),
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

/**
 * Lieferanten je Artikel (Soll-Konzept: «Lieferanten mit Bestellnummer und Preis»; Bestellvorschlag berücksichtigt
 * Wiederbeschaffungszeit, Mindestmenge und Verpackungseinheit). Lieferant = Kontakt mit Rolle Lieferant.
 * Höchstens ein bevorzugter Lieferant je Artikel.
 */
export const artikelLieferant = pgTable(
  "artikel_lieferant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    artikelId: uuid("artikel_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "cascade" }),
    lieferantId: uuid("lieferant_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "restrict" }),
    /** Artikelnummer beim Lieferanten */
    bestellnummer: text("bestellnummer"),
    /** Einkaufspreis beim Lieferanten in Rappen pro Einheit des Artikels */
    preisRappen: integer("preis_rappen"),
    /** Mindestbestellmenge in Einheiten des Artikels */
    mindestmenge: integer("mindestmenge"),
    /** Verpackungseinheit: bestellt wird ein Vielfaches davon */
    verpackungseinheit: integer("verpackungseinheit"),
    /** Wiederbeschaffungszeit in Arbeitstagen */
    lieferzeitTage: integer("lieferzeit_tage"),
    bevorzugt: boolean("bevorzugt").notNull().default(false),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("artikel_lieferant_eindeutig").on(t.artikelId, t.lieferantId),
    uniqueIndex("artikel_lieferant_ein_bevorzugter").on(t.artikelId).where(sql`${t.bevorzugt}`),
    index("artikel_lieferant_lieferant_idx").on(t.lieferantId),
    check("artikel_lieferant_werte", sql`coalesce(${t.preisRappen}, 0) >= 0 and coalesce(${t.mindestmenge}, 1) > 0 and coalesce(${t.verpackungseinheit}, 1) > 0 and coalesce(${t.lieferzeitTage}, 0) >= 0`),
  ],
);

/**
 * Lagerplätze im Hauptlager (Entscheid Burak 16.12.2026: nur ein Hauptlager mit Lagerplätzen).
 * Code frei wählbar (z. B. «A-01-03»), deaktivieren statt löschen.
 */
export const lagerplatz = pgTable("lagerplatz", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  bezeichnung: text("bezeichnung"),
  aktiv: boolean("aktiv").notNull().default(true),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
});

export const lagerbewegungArtEnum = pgEnum("lagerbewegung_art", ["zugang", "entnahme", "korrektur"]);

/**
 * Lagerbewegungen: der Bestand ist die Summe aller Bewegungen je Artikel und Lagerplatz.
 * Menge in Tausendsteln der Lagereinheit, Vorzeichen = Richtung (Entnahme negativ).
 * Lagereinheit: bei Stangenware (lagerlaenge_mm gesetzt) ganze Stangen (Entscheid Burak 17.12.2026),
 * sonst die Artikeleinheit. Bewegungen werden nie geändert oder gelöscht; Fehler werden mit einer Korrektur ausgeglichen.
 */
export const lagerbewegung = pgTable(
  "lagerbewegung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    artikelId: uuid("artikel_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "restrict" }),
    lagerplatzId: uuid("lagerplatz_id")
      .notNull()
      .references(() => lagerplatz.id, { onDelete: "restrict" }),
    art: lagerbewegungArtEnum("art").notNull(),
    mengeTausendstel: integer("menge_tausendstel").notNull(),
    /** Entnahme für einen Werkauftrag (optional) */
    werkauftragId: uuid("werkauftrag_id"),
    bemerkung: text("bemerkung"),
    benutzerId: text("benutzer_id").references(() => user.id, { onDelete: "set null" }),
    zeit: timestamp("zeit", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("lagerbewegung_artikel_idx").on(t.artikelId, t.lagerplatzId),
    check("lagerbewegung_richtung", sql`(${t.art} = 'zugang' and ${t.mengeTausendstel} > 0) or (${t.art} = 'entnahme' and ${t.mengeTausendstel} < 0) or (${t.art} = 'korrektur' and ${t.mengeTausendstel} <> 0)`),
  ],
);
