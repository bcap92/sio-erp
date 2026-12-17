import { boolean, check, date, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth";
import { beleg } from "./belege";
import { artikel } from "./material";
import { projekt } from "./projekte";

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

/**
 * Werkauftrag: entsteht aus einer abgeschlossenen Auftragsbestätigung, genau einer je AB
 * (Entscheid Burak 17.12.2026). Alle Produkte der AB laufen mit einem gemeinsamen Termin.
 * Keine eigene Nummer: angezeigt wird die AB-Nummer.
 */
export const werkauftrag = pgTable(
  "werkauftrag",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projektId: uuid("projekt_id")
      .notNull()
      .references(() => projekt.id, { onDelete: "restrict" }),
    abBelegId: uuid("ab_beleg_id")
      .notNull()
      .unique()
      .references(() => beleg.id, { onDelete: "restrict" }),
    /** Nummer der AB (unveränderlich), zur Anzeige */
    abNummer: integer("ab_nummer").notNull(),
    /** Liefertermin, beim Anlegen aus der AB übernommen */
    liefertermin: date("liefertermin"),
    erstelltVon: text("erstellt_von").references(() => user.id, { onDelete: "set null" }),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("werkauftrag_projekt_idx").on(t.projektId)],
);

/** Arbeitsgang eines Werkauftrags: aus dem Arbeitsplan des Produkts kopiert, Vorgabezeit für die AB-Menge berechnet. */
export const werkauftragGang = pgTable(
  "werkauftrag_gang",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    werkauftragId: uuid("werkauftrag_id")
      .notNull()
      .references(() => werkauftrag.id, { onDelete: "cascade" }),
    /** Position der AB, zu der dieser Arbeitsgang gehört */
    abPos: integer("ab_pos").notNull(),
    produkt: text("produkt").notNull(),
    mengeTausendstel: integer("menge_tausendstel").notNull(),
    /** Position im Arbeitsplan */
    position: integer("position").notNull(),
    bezeichnung: text("bezeichnung").notNull(),
    arbeitsplatzId: uuid("arbeitsplatz_id")
      .notNull()
      .references(() => arbeitsplatz.id, { onDelete: "restrict" }),
    vorgabeSekunden: integer("vorgabe_sekunden").notNull(),
    /**
     * Geplante Woche (Montag der Woche), von der AVOR von Hand gesetzt (Entscheid Burak 17.12.2026);
     * leer = noch nicht eingeplant. Das System schlägt keinen Termin vor.
     */
    planWoche: date("plan_woche"),
  },
  (t) => [
    unique("werkauftrag_gang_unique").on(t.werkauftragId, t.abPos, t.position),
    index("werkauftrag_gang_platz_idx").on(t.arbeitsplatzId, t.planWoche),
    check("werkauftrag_gang_montag_check", sql`${t.planWoche} is null or extract(isodow from ${t.planWoche}) = 1`),
    check("werkauftrag_gang_vorgabe_check", sql`${t.vorgabeSekunden} >= 0`),
  ],
);
