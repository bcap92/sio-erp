import { schema, verbinde } from "@sio/db";

const url = process.env.DATABASE_URL;
if (!url && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("DATABASE_URL fehlt (siehe apps/web/.env.example)");
}

// Eine Verbindung pro Prozess, auch bei Neuladen in der Entwicklung.
const g = globalThis as unknown as { sioDb?: ReturnType<typeof verbinde> };
export const db = g.sioDb ?? verbinde(url ?? "postgres://build@localhost/build");
if (process.env.NODE_ENV !== "production") g.sioDb = db;

export { schema };
