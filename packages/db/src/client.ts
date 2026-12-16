import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Datenbank = ReturnType<typeof verbinde>;

/** Verbindung zur PostgreSQL-Datenbank. Die Adresse kommt aus der Umgebung, nie aus dem Code. */
export function verbinde(url: string) {
  const pool = new Pool({ connectionString: url, max: 10 });
  return drizzle(pool, { schema });
}

export { schema };
