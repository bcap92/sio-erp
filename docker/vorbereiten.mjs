// Hilfsschritte für den lokalen Start: Anmeldeschlüssel, Warten auf die Datenbank, Anzahl Konten.
// Aufruf: node docker/vorbereiten.mjs schluessel | warten | konten
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire("/app/packages/db/package.json");
const { Client } = require("pg");
const schritt = process.argv[2];

if (schritt === "schluessel") {
  const datei = "/daten/auth-schluessel";
  if (!existsSync(datei) || !readFileSync(datei, "utf8").trim()) writeFileSync(datei, randomBytes(32).toString("base64"));
  process.stdout.write(readFileSync(datei, "utf8").trim());
} else if (schritt === "warten" || schritt === "konten") {
  for (let i = 0; i < 120; i++) {
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    try {
      await c.connect();
      if (schritt === "konten") {
        const r = await c.query(`select count(*)::int as n from "user"`);
        process.stdout.write(String(r.rows[0].n));
      }
      await c.end();
      process.exit(0);
    } catch {
      await c.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  console.error("Datenbank nicht erreichbar.");
  process.exit(1);
} else {
  console.error("Unbekannter Schritt.");
  process.exit(1);
}
