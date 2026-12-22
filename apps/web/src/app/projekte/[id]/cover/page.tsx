import type { Db } from "@sio/db";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { anlagenZuProjekt } from "@/module/cover/anlage";

/** COVER-Maske des Projekts: erste Anlage, sonst neue Anlage. */
export default async function CoverProjekt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await anlagenZuProjekt(db as unknown as Db, id);
  redirect(a[0] ? `/projekte/${id}/cover/${a[0].id}` : `/projekte/${id}/cover/neu`);
}
