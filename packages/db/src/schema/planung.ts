import { boolean, check, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { artikel } from "./material";

/**
 * Werkauftrag und Planung (Soll-Konzept): Arbeitsplätze und Maschinen mit Kapazität je Woche,
 * Arbeitspläne je Produkt mit Arbeitsgängen und Vorgabezeiten. Werden von AVOR/Administrator gepflegt,
 * deaktiviert statt gelöscht, damit bestehende Werkaufträge gültig bleiben.
 */
export const arbeitsplatz = pgTable(
  "arbeitsplatz",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Kurzzeichen für Listen und Plantafel, z. B. «ZUS» */
    kuerzel: text("kuerzel").notNull().unique(),
    bezeichnung: text("bezeichnung").notNull(),
    /** true = Maschine (z. B. Emmegi Comet T5), false = Handarbeitsplatz */
    maschine: boolean("maschine").notNull().default(false),
    /** Verfügbare Kapazität je Woche in Minuten; Pflicht, kein Standardwert */
    kapazitaetMinutenWoche: integer("kapazitaet_minuten_woche").notNull(),
    aktiv: boolean("aktiv").notNull().default(true),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("arbeitsplatz_kapazitaet_check", sql`${t.kapazitaetMinutenWoche} between 0 and 10080`)],
);

/** Arbeitsplan: Folge von Arbeitsgängen; optional einem Produkt-Artikel zugeordnet (höchstens ein Plan je Artikel). */
export const arbeitsplan = pgTable("arbeitsplan", {
  id: uuid("id").primaryKey().defaultRandom(),
  bezeichnung: text("bezeichnung").notNull().unique(),
  artikelId: uuid("artikel_id")
    .unique()
    .references(() => artikel.id, { onDelete: "restrict" }),
  aktiv: boolean("aktiv").notNull().default(true),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Arbeitsgang im Arbeitsplan. Vorgabezeiten in Sekunden (Ganzzahl):
 * Rüstzeit einmal je Werkauftrag, Stückzeit je Einheit der Auftragsmenge.
 */
export const arbeitsgang = pgTable(
  "arbeitsgang",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    arbeitsplanId: uuid("arbeitsplan_id")
      .notNull()
      .references(() => arbeitsplan.id, { onDelete: "cascade" }),
    /** Reihenfolge, z. B. 10, 20, 30 */
    position: integer("position").notNull(),
    bezeichnung: text("bezeichnung").notNull(),
    arbeitsplatzId: uuid("arbeitsplatz_id")
      .notNull()
      .references(() => arbeitsplatz.id, { onDelete: "restrict" }),
    ruestzeitSekunden: integer("ruestzeit_sekunden").notNull(),
    stueckzeitSekunden: integer("stueckzeit_sekunden").notNull(),
  },
  (t) => [
    unique("arbeitsgang_position_unique").on(t.arbeitsplanId, t.position),
    index("arbeitsgang_plan_idx").on(t.arbeitsplanId),
    check("arbeitsgang_zeiten_check", sql`${t.ruestzeitSekunden} >= 0 and ${t.stueckzeitSekunden} >= 0 and ${t.position} > 0`),
  ],
);
