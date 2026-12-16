import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Jede Drizzle-PostgreSQL-Verbindung (Produktion: node-postgres, Tests: PGlite). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
