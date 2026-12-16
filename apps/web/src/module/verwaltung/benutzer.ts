import { benutzerRolle, protokoll, user, type Db } from "@sio/db";
import { ROLLEN, istRolle, rollenZuteilen, type Person, type Rolle, type ZuteilungsErgebnis } from "@sio/rechte";
import { and, eq, inArray } from "drizzle-orm";

export interface BenutzerMitRollen {
  id: string;
  name: string;
  email: string;
  username: string | null;
  rollen: Rolle[];
}

function sortiert(rollen: Rolle[]): Rolle[] {
  return [...rollen].sort((a, b) => ROLLEN.indexOf(a) - ROLLEN.indexOf(b));
}

export async function rollenVon(db: Db, benutzerId: string): Promise<Rolle[]> {
  const zeilen = await db.select({ rolle: benutzerRolle.rolle }).from(benutzerRolle).where(eq(benutzerRolle.benutzerId, benutzerId));
  return sortiert(zeilen.map((z) => z.rolle).filter(istRolle));
}

export async function alleBenutzer(db: Db): Promise<BenutzerMitRollen[]> {
  const personen = await db
    .select({ id: user.id, name: user.name, email: user.email, username: user.username })
    .from(user)
    .orderBy(user.name);
  const zuteilungen = await db.select().from(benutzerRolle);
  return personen.map((p) => ({
    ...p,
    rollen: sortiert(zuteilungen.filter((z) => z.benutzerId === p.id).map((z) => z.rolle)),
  }));
}

/**
 * Setzt die Rollen einer Person. Nur der Administrator darf das (packages/rechte/rollenZuteilen),
 * der letzte Administrator bleibt geschützt. Jede Änderung wird protokolliert.
 */
export async function rollenSetzen(
  db: Db,
  ausfuehrendId: string,
  zielId: string,
  neueRollen: readonly string[],
): Promise<ZuteilungsErgebnis> {
  return db.transaction(async (tx) => {
    const alle: Person[] = (await alleBenutzer(tx as unknown as Db)).map((b) => ({ id: b.id, rollen: b.rollen }));
    const ausfuehrend = alle.find((p) => p.id === ausfuehrendId) ?? { id: ausfuehrendId, rollen: [] };
    const ziel = alle.find((p) => p.id === zielId);
    if (!ziel) return { ok: false, grund: "keine_berechtigung" } as const;

    const ergebnis = rollenZuteilen(ausfuehrend, ziel, neueRollen, alle);
    if (!ergebnis.ok) return ergebnis;

    await tx.delete(benutzerRolle).where(eq(benutzerRolle.benutzerId, zielId));
    if (ergebnis.rollen.length > 0) {
      await tx.insert(benutzerRolle).values(ergebnis.rollen.map((rolle) => ({ benutzerId: zielId, rolle, zugeteiltVon: ausfuehrendId })));
    }
    await tx.insert(protokoll).values({
      benutzerId: ausfuehrendId,
      aktion: "rollen_gesetzt",
      objektTyp: "benutzer",
      objektId: zielId,
      details: { vorher: ziel.rollen, nachher: ergebnis.rollen },
    });
    return { ok: true, rollen: sortiert(ergebnis.rollen) } as const;
  });
}

/**
 * Erster Start: Solange es keinen Administrator gibt, wird die Person mit der E-Mail aus
 * SIO_ERST_ADMIN_EMAIL bei ihrer ersten Anmeldung Administrator. Danach greift diese Regel nie mehr.
 */
export async function erstenAdministratorEinrichten(db: Db, benutzerId: string, email: string, erstAdminEmail: string | undefined): Promise<boolean> {
  if (!erstAdminEmail || email.toLowerCase() !== erstAdminEmail.trim().toLowerCase()) return false;
  return db.transaction(async (tx) => {
    const admins = await tx.select().from(benutzerRolle).where(eq(benutzerRolle.rolle, "administrator")).limit(1);
    if (admins.length > 0) return false;
    await tx.insert(benutzerRolle).values({ benutzerId, rolle: "administrator" });
    await tx.insert(protokoll).values({
      benutzerId,
      aktion: "erster_administrator",
      objektTyp: "benutzer",
      objektId: benutzerId,
    });
    return true;
  });
}

export async function hatRolle(db: Db, benutzerId: string, rolle: Rolle): Promise<boolean> {
  const z = await db
    .select()
    .from(benutzerRolle)
    .where(and(eq(benutzerRolle.benutzerId, benutzerId), eq(benutzerRolle.rolle, rolle)))
    .limit(1);
  return z.length > 0;
}

/** Für andere Module: Mitarbeitende mit mindestens einer Rolle (z. B. Zuständige im Projekt). */
export async function mitarbeitendeAuswahl(db: Db): Promise<{ id: string; name: string }[]> {
  const mitRolle = new Set((await db.select({ id: benutzerRolle.benutzerId }).from(benutzerRolle)).map((r) => r.id));
  return (await db.select({ id: user.id, name: user.name }).from(user).orderBy(user.name)).filter((u) => mitRolle.has(u.id));
}

/** Für andere Module: Namen zu Benutzer-IDs. */
export async function benutzerNamen(db: Db, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const r = await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, [...new Set(ids)]));
  return new Map(r.map((u) => [u.id, u.name]));
}
