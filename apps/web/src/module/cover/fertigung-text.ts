import { BEARBEITUNG_TEXT, eigenschaftText, type ProfilEnde, type ProfilStueck } from "@sio/cover";

/** Texte der Profil- und Sägeliste (Seite und PDF gleich). */
export const mmText = (z: number | null) => (z === null ? "–" : eigenschaftText("mm", z));
const ENDE: Record<ProfilEnde["art"], string> = { ecke: "Ecke", gerade: "gerade", wand: "Wand", frei: "frei", stoss: "Stoss" };
export const endeText = (e: ProfilEnde | null) => (e ? `${eigenschaftText("grad", e.winkel)}° ${ENDE[e.art]}` : "ohne Regel");
export const bearbeitungenText = (s: ProfilStueck) => s.bearbeitungen.map((b) => `${BEARBEITUNG_TEXT[b.art]} ${mmText(b.x)}`).join(", ");
