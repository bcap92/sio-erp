import { redirect } from "next/navigation";

/** Früher eigene Seite; Profil- und Sägeliste sind jetzt der Bereich «Fertigung» der COVER-Maske. */
export default async function Fertigung({ params }: { params: Promise<{ id: string; anlageId: string }> }) {
  const { id, anlageId } = await params;
  redirect(`/projekte/${id}/cover/${anlageId}?bereich=fertigung`);
}
