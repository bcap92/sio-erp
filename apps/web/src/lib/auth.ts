import type { Db } from "@sio/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { db, schema } from "@/lib/db";
import { erstenAdministratorEinrichten } from "@/module/verwaltung/benutzer";

const entra =
  process.env.ENTRA_CLIENT_ID && process.env.ENTRA_CLIENT_SECRET && process.env.ENTRA_TENANT_ID
    ? {
        clientId: process.env.ENTRA_CLIENT_ID,
        clientSecret: process.env.ENTRA_CLIENT_SECRET,
        // Nur das Verzeichnis der SIO AG, keine fremden Microsoft-Konten.
        tenantId: process.env.ENTRA_TENANT_ID,
      }
    : undefined;

export const microsoftAktiv = entra !== undefined;

export const auth = betterAuth({
  appName: "SIO ERP",
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Montage: Benutzername + Passwort. Keine Selbstregistrierung; Konten legt der Administrator an.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
  ...(entra ? { socialProviders: { microsoft: entra } } : {}),
  session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
  databaseHooks: {
    session: {
      create: {
        after: async (sitzung) => {
          const person = await auth.$context.then((c) => c.internalAdapter.findUserById(sitzung.userId));
          if (person) await erstenAdministratorEinrichten(db as unknown as Db, person.id, person.email, process.env.SIO_ERST_ADMIN_EMAIL);
        },
      },
    },
  },
  plugins: [username(), nextCookies()],
});
