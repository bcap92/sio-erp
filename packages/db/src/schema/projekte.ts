import { index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { kontakt } from "./kontakte";

/**
 * Projekte (Soll-Konzept, Schritt 2 «Kontakt und Projekt»): Im Zentrum steht das Projekt; Belege, Werkaufträge,
 * Material, Zeiten, Mails und Dokumente hängen daran. Projektnummer = Jahr + Laufnummer + Index (Format bleibt
 * wie heute, Burak 16.12.2026); die drei Teile werden getrennt gespeichert, die Schreibweise macht projektnummerText.
 */
export const projektStatusEnum = pgEnum("projekt_status", [
  "anfrage",
  "offerte",
  "auftrag",
  "produktion",
  "montage",
  "abgerechnet",
  "abgeschlossen",
  "verloren",
]);

/** Projektrollen (Soll-Konzept Datenmodell: Besteller, Endkunde, Architekt, Rechnung, Lieferung; Frage 20). */
export const projektRolleEnum = pgEnum("projekt_rolle_art", ["endkunde", "besteller", "rechnung", "lieferung", "architekt"]);

export const projekt = pgTable(
  "projekt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jahr: integer("jahr").notNull(),
    laufnummer: integer("laufnummer").notNull(),
    index: integer("index").notNull().default(0),
    bezeichnung: text("bezeichnung").notNull(),
    status: projektStatusEnum("status").notNull().default("anfrage"),
    /** Liegenschaft = Montageort (Adresse am Projekt, Frage 20) */
    liegenschaftStrasse: text("liegenschaft_strasse"),
    liegenschaftPlz: text("liegenschaft_plz"),
    liegenschaftOrt: text("liegenschaft_ort"),
    /** Zuständige Person (Auftragsabwicklung) */
    verantwortlichId: text("verantwortlich_id").references(() => user.id, { onDelete: "set null" }),
    notiz: text("notiz"),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("projekt_nummer_eindeutig").on(t.jahr, t.laufnummer, t.index), index("projekt_status_idx").on(t.status)],
);

export const projektKontakt = pgTable(
  "projekt_kontakt",
  {
    projektId: uuid("projekt_id")
      .notNull()
      .references(() => projekt.id, { onDelete: "cascade" }),
    rolle: projektRolleEnum("rolle").notNull(),
    kontaktId: uuid("kontakt_id")
      .notNull()
      .references(() => kontakt.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.projektId, t.rolle] }), index("projekt_kontakt_kontakt_idx").on(t.kontaktId)],
);
