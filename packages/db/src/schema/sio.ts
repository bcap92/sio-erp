import { index, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** Die 6 Rollen aus dem Soll-Konzept (muss mit packages/rechte ROLLEN übereinstimmen, Test prüft das). */
export const rolleEnum = pgEnum("rolle", [
  "geschaeftsleitung",
  "auftragsabwicklung",
  "werkstatt",
  "montage",
  "buchhaltung_personal",
  "administrator",
]);

/** Rollen je Person: eine Person kann mehrere Rollen haben. Zuteilung nur durch den Administrator. */
export const benutzerRolle = pgTable(
  "benutzer_rolle",
  {
    benutzerId: text("benutzer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rolle: rolleEnum("rolle").notNull(),
    zugeteiltAm: timestamp("zugeteilt_am", { withTimezone: true }).notNull().defaultNow(),
    zugeteiltVon: text("zugeteilt_von").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.benutzerId, t.rolle] })],
);

/** Protokoll: wer hat wann was geändert (Soll-Konzept: alle Änderungen werden protokolliert). */
export const protokoll = pgTable(
  "protokoll",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull().defaultNow(),
    benutzerId: text("benutzer_id").references(() => user.id, { onDelete: "set null" }),
    aktion: text("aktion").notNull(),
    objektTyp: text("objekt_typ").notNull(),
    objektId: text("objekt_id"),
    details: jsonb("details"),
  },
  (t) => [index("protokoll_objekt_idx").on(t.objektTyp, t.objektId), index("protokoll_zeitpunkt_idx").on(t.zeitpunkt)],
);
