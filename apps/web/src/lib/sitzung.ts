import type { Db } from "@sio/db";
import type { Rolle } from "@sio/rechte";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { rollenVon } from "@/module/verwaltung/benutzer";

export interface Sitzung {
  benutzerId: string;
  name: string;
  rollen: Rolle[];
}

/** Angemeldete Person mit ihren Rollen, oder null. Rollen kommen immer frisch aus der Datenbank. */
export async function aktuelleSitzung(): Promise<Sitzung | null> {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  return { benutzerId: s.user.id, name: s.user.name, rollen: await rollenVon(db as unknown as Db, s.user.id) };
}
