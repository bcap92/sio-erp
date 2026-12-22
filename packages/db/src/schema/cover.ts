import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, uniqueIndex, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth";
import { kontakt } from "./kontakte";
import { artikel, bestellStatusEnum } from "./material";
import { projekt } from "./projekte";

/**
 * COVER-Produktstamm (Etappe C1): technische Eigenschaften der Halbfabrikate und COVER-Systeme.
 * Welche Eigenschaften es je Art gibt, steht in @sio/cover (COVER_TEILARTEN). Werte als Ganzzahlen
 * (Masse in Zehntelmillimetern, Winkel in Zehntelgrad).
 */
export const coverTeilArtEnum = pgEnum("cover_teil_art", ["glastyp", "glasleiste", "laufprofil"]);

export const coverTeil = pgTable("cover_teil", {
  artikelId: uuid("artikel_id")
    .primaryKey()
    .references(() => artikel.id, { onDelete: "cascade" }),
  art: coverTeilArtEnum("art").notNull(),
  /** Schlüssel -> Ganzzahl; nur Schlüssel aus dem Katalog der Art */
  eigenschaften: jsonb("eigenschaften").$type<Record<string, number>>().notNull(),
  /** Kurzname für Maschinen und Etiketten, z. B. ALP2 (Ci40 LpSf.Name); nur Laufprofile */
  kurzname: text("kurzname"),
  geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
  geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
});

/** COVER-System: welche Glasleiste und welche Laufprofile zusammengehören und welche Glastypen erlaubt sind. */
export const coverSystem = pgTable("cover_system", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  glasleisteId: uuid("glasleiste_id")
    .notNull()
    .references(() => artikel.id, { onDelete: "restrict" }),
  laufprofilUntenId: uuid("laufprofil_unten_id")
    .notNull()
    .references(() => artikel.id, { onDelete: "restrict" }),
  laufprofilObenId: uuid("laufprofil_oben_id")
    .notNull()
    .references(() => artikel.id, { onDelete: "restrict" }),
  /**
   * zweites Profil oben (Ci40 kombiniertes Leitprofil «AMP2+ALP2»: AMP2 aussen neben ALP2); null = nur ein Profil.
   * Wird getrennt zugeschnitten, bearbeitet und kalkuliert.
   */
  laufprofilOben2Id: uuid("laufprofil_oben2_id").references(() => artikel.id, { onDelete: "restrict" }),
  aktiv: boolean("aktiv").notNull().default(true),
  geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
  geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
});

export const coverSystemGlas = pgTable(
  "cover_system_glas",
  {
    systemId: uuid("system_id")
      .notNull()
      .references(() => coverSystem.id, { onDelete: "cascade" }),
    glastypId: uuid("glastyp_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.systemId, t.glastypId] })],
);

/**
 * COVER-Anlage (Etappe C2): Eingaben einer Anlage am Projekt. Seiten und Paneele als JSON in der Form von
 * AnlageEingabe aus @sio/cover (Masse in Zehntelmillimetern, Winkel in Zehntelgrad); geprüft mit anlagePruefen.
 */
export const coverAnlage = pgTable(
  "cover_anlage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projektId: uuid("projekt_id")
      .notNull()
      .references(() => projekt.id, { onDelete: "restrict" }),
    bezeichnung: text("bezeichnung").notNull(),
    systemId: uuid("system_id")
      .notNull()
      .references(() => coverSystem.id, { onDelete: "restrict" }),
    glastypId: uuid("glastyp_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "restrict" }),
    /** lichte Höhe in Zehntelmillimetern (auch in eingabe.hoehe; hier für Listen) */
    hoehe: integer("hoehe").notNull(),
    /** Oberfläche/Beschichtung der Profile, vorerst Freitext (Katalog folgt mit C5) */
    oberflaeche: text("oberflaeche"),
    eingabe: jsonb("eingabe").$type<{ hoehe: number; seiten: unknown[] }>().notNull(),
    bemerkung: text("bemerkung"),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cover_anlage_projekt_idx").on(t.projektId)],
);

/**
 * Auswahllisten für die Ausführung einer COVER-Anlage (Anordnung, Entwässerung, Wärmebehandlung, Dichtungen,
 * Oberflächen). Kategorien aus @sio/cover (AUSWAHL_KATEGORIEN); die Einträge pflegt SIO selbst.
 * Gelöscht wird nicht: nicht mehr verwendete Einträge werden inaktiv und bleiben bei bestehenden Anlagen lesbar.
 */
export const coverAuswahlKategorieEnum = pgEnum("cover_auswahl_kategorie", [
  "anordnung",
  "entwaesserung",
  "waermebehandlung",
  "dichtung_lp",
  "rundschnur_grp",
  "buerste_grp",
  "oberflaeche",
  "verschluss",
  "arretierung",
  "einlaufwinkel",
]);

export const coverAuswahl = pgTable(
  "cover_auswahl",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kategorie: coverAuswahlKategorieEnum("kategorie").notNull(),
    bezeichnung: text("bezeichnung").notNull(),
    /** Artikel des Eintrags; Pflicht bei Kategorien mit Artikel (Dichtungen), sonst leer */
    artikelId: uuid("artikel_id").references(() => artikel.id, { onDelete: "restrict" }),
    reihenfolge: integer("reihenfolge").notNull().default(0),
    aktiv: boolean("aktiv").notNull().default(true),
    /** Standard der Liste: eine neue Anlage übernimmt ihn (höchstens einer je Kategorie) */
    standard: boolean("standard").notNull().default(false),
    /** nur Entwässerung: Laufprofil unten bekommt seitliche Wasserschlitze (Bearbeitung C4) */
    wasserschlitze: boolean("wasserschlitze").notNull().default(false),
    /** nur Verschluss: Bohrbilder im Glas am Öffnungsflügel / 2. Flügel (VerschlussBearbeitung[], für die Glasbestellung) */
    bearbeitungen: jsonb("bearbeitungen").notNull().default([]),
    /** nur Verschluss: Einkauf Seil/Drehgriff (VerschlussEinkauf aus @sio/cover); null = noch nicht erfasst */
    einkauf: jsonb("einkauf"),
    geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cover_auswahl_kategorie_bezeichnung_idx").on(t.kategorie, t.bezeichnung)],
);

/**
 * Bearbeitungsarten (C4): Stamm der Bearbeitungen an Laufprofil, GRP und Glas mit Eigenschaften und NC-Code-Vorlagen
 * je Maschine. Startwerte aus Ci40 (Knopf «Aus Ci40 übernehmen»), danach von SIO verwaltet.
 */
export const coverBearbeitungsart = pgTable("cover_bearbeitungsart", {
  id: uuid("id").primaryKey().defaultRandom(),
  nummer: text("nummer").notNull().unique(),
  name: text("name").notNull(),
  beschreibung: text("beschreibung"),
  /** laufprofil, grp, glas */
  ziel: text("ziel").notNull(),
  /** übrige Angaben (Ebene, Lage, Aufspannung, Zeit, Rollenplan) wie Bearbeitungsart in @sio/cover */
  angaben: jsonb("angaben").notNull(),
  eigenschaften: jsonb("eigenschaften").notNull(),
  nc: jsonb("nc").notNull(),
  aktiv: boolean("aktiv").notNull().default(true),
  geaendertVon: text("geaendert_von").references(() => user.id, { onDelete: "set null" }),
  geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Glasbestellung (Ci40 «Einkauf → Glas»): Scheiben aus COVER-Anlagen an einen Glaslieferanten, mit Bohrbildern
 * der Verschlüsse und Zeichnung im PDF. Nummer aus der gemeinsamen Belegfolge. Status wie Materialbestellung.
 */
export const coverGlasbestellung = pgTable(
  "cover_glasbestellung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nummer: integer("nummer").notNull().unique().default(sql`nextval('beleg_nummer_seq')`),
    lieferantId: uuid("lieferant_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "restrict" }),
    status: bestellStatusEnum("status").notNull().default("entwurf"),
    datum: date("datum").notNull(),
    liefertermin: date("liefertermin"),
    bemerkung: text("bemerkung"),
    erstelltVon: text("erstellt_von").references(() => user.id, { onDelete: "set null" }),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    bestelltAm: timestamp("bestellt_am", { withTimezone: true }),
  },
  (t) => [index("cover_glasbestellung_status_idx").on(t.status)],
);

/**
 * Bestellte Scheiben (eine Zeile je Scheibe). Masse und Bohrungen als Stand bei der Bestellung, damit spätere
 * Änderungen an der Anlage die Bestellung nicht verändern; daten = GlasScheibe aus @sio/cover plus Glastyp-Text.
 */
export const coverGlasbestellungScheibe = pgTable(
  "cover_glasbestellung_scheibe",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bestellungId: uuid("bestellung_id")
      .notNull()
      .references(() => coverGlasbestellung.id, { onDelete: "cascade" }),
    anlageId: uuid("anlage_id")
      .notNull()
      .references(() => coverAnlage.id, { onDelete: "restrict" }),
    seite: integer("seite").notNull(),
    paneel: integer("paneel").notNull(),
    glastypId: uuid("glastyp_id")
      .notNull()
      .references(() => artikel.id, { onDelete: "restrict" }),
    breite: integer("breite").notNull(),
    hoehe: integer("hoehe").notNull(),
    daten: jsonb("daten").notNull(),
  },
  (t) => [
    uniqueIndex("cover_glasbestellung_scheibe_idx").on(t.bestellungId, t.anlageId, t.seite, t.paneel),
    index("cover_glasbestellung_scheibe_anlage_idx").on(t.anlageId),
    check("cover_glasbestellung_scheibe_werte", sql`${t.seite} > 0 and ${t.paneel} > 0 and ${t.breite} > 0 and ${t.hoehe} > 0`),
  ],
);

/**
 * Bestellung Seil und Drehgriff (Ci40 «Einkauf → Seil / Drehgriff»): je Öffnungsflügel ein Teil mit Seillänge
 * bzw. Schieberichtung, an einen Lieferanten. Nummer aus der Belegfolge, Status wie Materialbestellung.
 */
export const coverVerschlussbestellung = pgTable(
  "cover_verschlussbestellung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nummer: integer("nummer").notNull().unique().default(sql`nextval('beleg_nummer_seq')`),
    lieferantId: uuid("lieferant_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "restrict" }),
    /** seil oder drehgriff */
    gruppe: text("gruppe").notNull(),
    status: bestellStatusEnum("status").notNull().default("entwurf"),
    datum: date("datum").notNull(),
    liefertermin: date("liefertermin"),
    bemerkung: text("bemerkung"),
    erstelltVon: text("erstellt_von").references(() => user.id, { onDelete: "set null" }),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    bestelltAm: timestamp("bestellt_am", { withTimezone: true }),
  },
  (t) => [index("cover_verschlussbestellung_status_idx").on(t.status), check("cover_verschlussbestellung_gruppe", sql`${t.gruppe} in ('seil', 'drehgriff')`)],
);

/** Bestellte Teile je Öffnungsflügel; daten = VerschlussTeil aus @sio/cover plus Anlage-Text (Stand bei Bestellung). */
export const coverVerschlussbestellungTeil = pgTable(
  "cover_verschlussbestellung_teil",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bestellungId: uuid("bestellung_id")
      .notNull()
      .references(() => coverVerschlussbestellung.id, { onDelete: "cascade" }),
    anlageId: uuid("anlage_id")
      .notNull()
      .references(() => coverAnlage.id, { onDelete: "restrict" }),
    seite: integer("seite").notNull(),
    paneel: integer("paneel").notNull(),
    daten: jsonb("daten").notNull(),
  },
  (t) => [
    uniqueIndex("cover_verschlussbestellung_teil_idx").on(t.bestellungId, t.anlageId, t.seite, t.paneel),
    index("cover_verschlussbestellung_teil_anlage_idx").on(t.anlageId),
    check("cover_verschlussbestellung_teil_werte", sql`${t.seite} > 0 and ${t.paneel} > 0`),
  ],
);
