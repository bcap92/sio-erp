import type { Db } from "@sio/db";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { terminalZumSchluessel } from "@/module/zeit/terminal";

export const TERMINAL_COOKIE = "sio_terminal";

/** Stempelgerät aus dem Cookie (nur aktive Geräte), sonst null. */
export async function aktuellesTerminal() {
  return terminalZumSchluessel(db as unknown as Db, (await cookies()).get(TERMINAL_COOKIE)?.value);
}
