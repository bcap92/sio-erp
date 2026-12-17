import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth";
import { werkauftragGang } from "./planung";
import { projekt } from "./projekte";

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

/** Absenzarten gemäss Soll-Konzept. */
export const absenzArtEnum = pgEnum("absenz_art", ["ferien", "krankheit", "unfall", "militaer", "weiterbildung", "kompensation"]);
export const absenzStatusEnum = pgEnum("absenz_status", ["beantragt", "bewilligt", "abgelehnt", "zurueckgezogen", "storniert"]);

/**
 * Absenz von «von» bis «bis» (Kalendertage, gezählt werden Arbeitstage). Halber Tag nur bei einem einzelnen Tag.
 * Antrag mit Freigabe durch Geschäftsleitung oder Buchhaltung/Personal (Entscheid Burak 17.12.2026); Personal kann
 * Absenzen auch direkt bewilligt erfassen. Nichts wird gelöscht: Rückzug, Ablehnung und Storno bleiben sichtbar.
 */
export const absenz = pgTable(
  "absenz",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    art: absenzArtEnum("art").notNull(),
    von: date("von").notNull(),
    bis: date("bis").notNull(),
    halbtag: boolean("halbtag").notNull().default(false),
    bemerkung: text("bemerkung"),
    status: absenzStatusEnum("status").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
    entschiedenVon: text("entschieden_von").references(() => user.id, { onDelete: "set null" }),
    entschiedenAm: timestamp("entschieden_am", { withTimezone: true }),
    /** Grund bei Ablehnung oder Storno */
    grund: text("grund"),
  },
  (t) => [
    index("absenz_benutzer_idx").on(t.benutzerId, t.von),
    check("absenz_zeitraum", sql`${t.bis} >= ${t.von} and (not ${t.halbtag} or ${t.von} = ${t.bis})`),
  ],
);

/** Ferienanspruch je Person und Jahr in Zehnteltagen (25 Tage = 250), von Personal erfasst; Rest des Vorjahres wird übertragen. */
export const ferienanspruch = pgTable(
  "ferienanspruch",
  {
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    jahr: integer("jahr").notNull(),
    tageZehntel: integer("tage_zehntel").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.benutzerId, t.jahr] }), check("ferienanspruch_tage", sql`${t.tageZehntel} between 0 and 3650`)],
);

export const monatStatusEnum = pgEnum("monat_status", ["bestaetigt", "freigegeben"]);

/**
 * Monatsabschluss (Soll-Konzept): die Person bestätigt ihren Monat, Geschäftsleitung oder Buchhaltung/Personal gibt
 * ihn frei. Ab der Bestätigung ist der Monat gesperrt; nur Personal kann ihn mit Grund wieder öffnen (Zeile wird
 * entfernt, Protokoll bleibt). Die Werte werden beim Bestätigen und Freigeben festgehalten (Grundlage Lohn/Abacus).
 */
export const monatsabschluss = pgTable(
  "monatsabschluss",
  {
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** «JJJJ-MM» */
    monat: text("monat").notNull(),
    status: monatStatusEnum("status").notNull(),
    sollMinuten: integer("soll_minuten").notNull(),
    istMinuten: integer("ist_minuten").notNull(),
    saldoMonat: integer("saldo_monat").notNull(),
    saldoKumuliert: integer("saldo_kumuliert").notNull(),
    /** bewilligte Absenztage je Art in Zehnteltagen, z. B. {"ferien": 45} */
    absenzTage: jsonb("absenz_tage").$type<Record<string, number>>().notNull(),
    /** ausbezahlte Überstunden im Monat in Minuten (positiv) */
    auszahlungMinuten: integer("auszahlung_minuten").notNull().default(0),
    bestaetigtVon: text("bestaetigt_von").references(() => user.id, { onDelete: "set null" }),
    bestaetigtAm: timestamp("bestaetigt_am", { withTimezone: true }).notNull(),
    freigegebenVon: text("freigegeben_von").references(() => user.id, { onDelete: "set null" }),
    freigegebenAm: timestamp("freigegeben_am", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.benutzerId, t.monat] }), check("monatsabschluss_monat", sql`${t.monat} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`)],
);

/**
 * Auftragszeit (Soll-Konzept): Produktion startet und stoppt die Zeit je Arbeitsgang des Werkauftrags
 * (später per Barcode am Tablet); Büro und Montage tragen Stunden je Projekt nach. Unabhängig von der
 * Präsenzzeit (Stempeln); Pause und Gehen stoppen einen laufenden Arbeitsgang. Nichts wird gelöscht.
 */
export const auftragszeit = pgTable(
  "auftragszeit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Projekt (immer gesetzt; bei Arbeitsgängen das Projekt des Werkauftrags) */
    projektId: uuid("projekt_id")
      .notNull()
      .references(() => projekt.id, { onDelete: "restrict" }),
    /** Arbeitsgang des Werkauftrags, nur bei Start/Stopp */
    werkauftragGangId: uuid("werkauftrag_gang_id").references(() => werkauftragGang.id, { onDelete: "restrict" }),
    tag: date("tag").notNull(),
    start: timestamp("start", { withTimezone: true }),
    ende: timestamp("ende", { withTimezone: true }),
    /** Dauer in Minuten; bei Start/Stopp beim Stoppen berechnet, bei Nachtrag eingegeben */
    minuten: integer("minuten"),
    bemerkung: text("bemerkung"),
    storniert: boolean("storniert").notNull().default(false),
    grund: text("grund"),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("auftragszeit_benutzer_idx").on(t.benutzerId, t.tag),
    index("auftragszeit_gang_idx").on(t.werkauftragGangId),
    index("auftragszeit_projekt_idx").on(t.projektId),
    check("auftragszeit_art", sql`(${t.start} is not null) or (${t.minuten} is not null and ${t.minuten} > 0)`),
    check("auftragszeit_minuten", sql`${t.minuten} is null or ${t.minuten} between 0 and 1440`),
  ],
);

export const zeitkorrekturArtEnum = pgEnum("zeitkorrektur_art", ["auszahlung", "korrektur"]);

/**
 * Saldobuchungen ausserhalb der Tageszeit: Auszahlung von Überstunden (Antrag mit Freigabe durch GL oder
 * Buchhaltung/Personal, mindert den Saldo) und Korrektur durch Personal (z. B. Startsaldo aus der alten
 * Zeiterfassung, plus oder minus, sofort gültig). Status wie bei Absenzen; nichts wird gelöscht.
 */
export const zeitkorrektur = pgTable(
  "zeitkorrektur",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    art: zeitkorrekturArtEnum("art").notNull(),
    /** Tag, an dem die Buchung im Saldo wirkt */
    tag: date("tag").notNull(),
    /** Saldowirkung in Minuten (Auszahlung negativ) */
    minuten: integer("minuten").notNull(),
    grund: text("grund").notNull(),
    status: absenzStatusEnum("status").notNull(),
    erfasstVon: text("erfasst_von").references(() => user.id, { onDelete: "set null" }),
    erfasstAm: timestamp("erfasst_am", { withTimezone: true }).notNull().defaultNow(),
    entschiedenVon: text("entschieden_von").references(() => user.id, { onDelete: "set null" }),
    entschiedenAm: timestamp("entschieden_am", { withTimezone: true }),
    entscheidGrund: text("entscheid_grund"),
  },
  (t) => [
    index("zeitkorrektur_benutzer_idx").on(t.benutzerId, t.tag),
    check("zeitkorrektur_minuten", sql`${t.minuten} <> 0 and abs(${t.minuten}) <= 60000 and (${t.art} <> 'auszahlung' or ${t.minuten} < 0)`),
  ],
);

export const terminalArtEnum = pgEnum("terminal_art", ["terminal", "tablet"]);

/**
 * Stempelgeräte (ADR 0005): Badge-Terminal am Eingang, Tablets an den Arbeitsplätzen. Der Administrator richtet ein
 * Gerät im Browser des Geräts ein; das Gerät bekommt einen zufälligen Schlüssel als Cookie, gespeichert wird nur der
 * Hash. Gesperrte Geräte können nicht mehr stempeln.
 */
export const terminal = pgTable("terminal", {
  id: uuid("id").primaryKey().defaultRandom(),
  bezeichnung: text("bezeichnung").notNull(),
  art: terminalArtEnum("art").notNull(),
  schluesselHash: text("schluessel_hash").notNull().unique(),
  aktiv: boolean("aktiv").notNull().default(true),
  angelegtVon: text("angelegt_von").references(() => user.id, { onDelete: "set null" }),
  angelegtAm: timestamp("angelegt_am", { withTimezone: true }).notNull().defaultNow(),
  zuletztGesehen: timestamp("zuletzt_gesehen", { withTimezone: true }),
});

/**
 * RFID-Badge + PIN je Person für Terminal und Tablets (ADR 0005). Badge-Nummer und PIN nur als Hash.
 * Nach 5 falschen PINs ist der Badge 15 Minuten gesperrt.
 */
export const badge = pgTable("badge", {
  benutzerId: text("benutzer_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  badgeHash: text("badge_hash").notNull().unique(),
  pinHash: text("pin_hash").notNull(),
  fehlversuche: integer("fehlversuche").notNull().default(0),
  gesperrtBis: timestamp("gesperrt_bis", { withTimezone: true }),
  gesetztVon: text("gesetzt_von").references(() => user.id, { onDelete: "set null" }),
  gesetztAm: timestamp("gesetzt_am", { withTimezone: true }).notNull().defaultNow(),
});
