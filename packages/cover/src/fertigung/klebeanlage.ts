/**
 * Glas-XML für die Glas-Klebeanlage (Ci40 CBLMachining.Xml4Nc, Datei im Serverordner der Anlage).
 * Aufbau wie Ci40, damit die Klebeanlage die Datei unverändert lesen kann:
 * Items (Auftrag) → Item 29992 (Anlage) → Item 29995 (Scheibe mit 4 Rollen) → Item 29996 (GRP oben, dann unten).
 * Masse aus anlageGlas: Glas bestellt (ganze mm), Elementhöhe, Glas gerechnet, GRP innen mit Schnittwinkel.
 * Das obere GRP wird wie in Ci40 gespiegelt ausgegeben (links und rechts vertauscht).
 * Noch nicht gerechnet (leer, Hinweis in «offen»): Rollen und Nuten für den Rollenschuh (Rollenplan, fehlende Daten
 * Nr. 6), GRP-Bearbeitungen (Ci40 manuType, Führungsprofil-Etappe). Eckausschnitte im Glas gibt es im neuen System
 * noch nicht (fehlende Daten Nr. 4); ausgegeben werden 0 wie in Ci40 ohne Ausschnitt.
 */
import type { PaneelEingabe, SeiteEingabe } from "../anlage/index";
import type { GrpEnde, SeiteGlas } from "../anlage/glas";
import { glasBestellt } from "../anlage/glas";
import { scheibenName, type GlasBohrung } from "../einkauf/glas";
import { brauchtMontagebild, type MontageScheibe } from "./montagebild";

export interface KlebeKopf {
  /** Projektnummer (Ci40 orderID) */
  auftrag: string;
  /** Kurzname Endkunde (Ci40 customerName) */
  kunde: string;
  /** Objekt / Projektbezeichnung (Ci40 objectName) */
  objekt: string;
}

export interface KlebeAnlage {
  /** Laufnummer der Anlage im Projekt (Ci40 item_number) */
  nummer: number;
  name: string;
  anzahl: number;
  seiten: Pick<SeiteEingabe, "paneele">[];
  glas: SeiteGlas[];
  /** Elementhöhe und Glashöhe gerechnet, Zehntelmillimeter */
  hoehe: { element: number; glas: number };
  /** Rundungswert Glas (Vorgabe cover.glas_rundung), Zehntelmillimeter */
  glasRundung: number;
  /** Glasstärke Zehntelmillimeter; null = im Produktstamm nicht erfasst */
  glasstaerke: number | null;
  glastyp: string;
  /** Glaslieferant aus der Glasbestellung; leer = noch nicht bestellt */
  lieferant: string;
  grpProfil: string;
  oberflaecheGrpOben: string;
  oberflaecheGrpUnten: string;
  /** Bohrungen im Glas je Seite und Paneel (1-basiert), aus der Glasberechnung der Glasbestellung */
  bohrungen?: (seite: number, paneel: number) => GlasBohrung[];
}

/** Zehntel → mm-Text mit Punkt, ohne unnötige Nachkommastelle (5298 → «529.8», 22340 → «2234»). */
const mm = (z: number) => (z % 10 === 0 ? String(z / 10) : (z / 10).toFixed(1));
/** Zehntelgrad → Grad (950 → «95»). */
const grad = (z: number) => mm(z);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Scheibenname wie Ci40 auf dem Etikett: Nummer ab dem Ende, zu dem das Paneel schiebt, mit L oder R
 * (R2: Seitenteil 1L 2L 3L, Front 9R … 1R). Feste Paneele haben in Ci40 kein Beispiel: dort der Name aus der
 * Glasbestellung (S1-P2), offene Frage 53.
 */
export function klebeScheibenName(paneele: Pick<PaneelEingabe, "bewegung">[], seite: number, k: number): string {
  const p = paneele[k]!;
  if (p.bewegung === "links") return `${k + 1}L`;
  if (p.bewegung === "rechts") return `${paneele.length - k}R`;
  return scheibenName(seite, k + 1);
}

interface Zaehler {
  scheibe: number;
  grp: number;
}

function grpXml(z: Zaehler, a: KlebeAnlage, breite: number, grp: number, links: GrpEnde, rechts: GrpEnde, lage: "top" | "bottom"): string {
  const dl = breite / 2 + links.ueberstand;
  const dr = breite / 2 + rechts.ueberstand;
  // oben gespiegelt (Ci40: LocationId 2 nimmt rechts als links)
  const [wl, wr, al, ar] = lage === "top" ? [rechts.winkel, links.winkel, dr, dl] : [links.winkel, rechts.winkel, dl, dr];
  const f = (t: string, v: string) => `<${t}>${esc(v)}</${t}>`;
  const manu = [1, 2, 3, 4].map((n) => `<manuType_${n} /><xPosManuType_${n} />`).join("");
  return (
    `<Item itemTypeID="29996">${f("item_number", String(z.grp++))}${f("location", lage)}${f("profile", a.grpProfil)}` +
    `${f("surface", lage === "top" ? a.oberflaecheGrpOben : a.oberflaecheGrpUnten)}${f("lengthInside", mm(grp))}` +
    `${f("cutAngleLeft", grad(wl))}${f("cutAngleRight", grad(wr))}${f("distanceLeft2Center", (al / 10).toFixed(2).replace(/\.?0+$/, ""))}` +
    `${f("distanceRight2Center", (ar / 10).toFixed(2).replace(/\.?0+$/, ""))}<slotLeft /><slotRight />${manu}</Item>`
  );
}

const ROLLEN = ["bottom left", "bottom right", "top left", "top right"];

/** Glas-XML für eine oder mehrere Anlagen eines Projekts. Gibt den Text (UTF-8) und offene Punkte zurück. */
export function klebeanlageXml(
  kopf: KlebeKopf,
  anlagen: KlebeAnlage[],
): { xml: string; offen: string[]; scheiben: number; bilder: { nummer: number; name: string; scheibe: MontageScheibe }[] } {
  const offen: string[] = [];
  const bilder: { nummer: number; name: string; scheibe: MontageScheibe }[] = [];
  const z: Zaehler = { scheibe: 1, grp: 1 };
  const f = (t: string, v: string) => `<${t}>${esc(v)}</${t}>`;
  let body = "";
  for (const a of anlagen) {
    if (a.glasstaerke === null) offen.push(`${a.name}: Glasstärke im Produktstamm fehlt.`);
    let items = "";
    let n = 0;
    a.glas.forEach((s, i) => {
      if (!s.paneele) {
        offen.push(`${a.name}, Seite ${i + 1}: ${s.offen.join(" ") || "Glas nicht gerechnet."}`);
        return;
      }
      s.paneele.forEach((p, k) => {
        const name = `${klebeScheibenName(a.seiten[i]!.paneele, i + 1, k)} Seite ${i + 1}`;
        const ms: MontageScheibe = { breite: p.bestellt, hoehe: glasBestellt(a.hoehe.glas, a.glasRundung), bohrungen: a.bohrungen?.(i + 1, k + 1) ?? [] };
        if (brauchtMontagebild(ms)) bilder.push({ nummer: z.scheibe, name: `${a.name} ${name}`, scheibe: ms });
        let x =
          `<Item itemTypeID="29995">${f("item_number", String(z.scheibe++))}${f("itemName", name)}` +
          `${f("glassThick", a.glasstaerke === null ? "" : mm(a.glasstaerke))}${f("width", mm(p.bestellt))}` +
          `${f("height", mm(glasBestellt(a.hoehe.glas, a.glasRundung)))}${f("heightElement", mm(a.hoehe.element))}` +
          `${f("width_theo", mm(p.breite))}${f("height_theo", mm(a.hoehe.glas))}${f("glassType", a.glastyp)}${f("supplier", a.lieferant)}`;
        for (const e of ["bottom_left", "bottom_right", "top_left", "top_right"]) x += `${f(`cutout_${e}_length`, "0")}${f(`cutout_${e}_height`, "0")}`;
        x += ROLLEN.map((r) => `<Role location="${r}"><id /><articleNo /><description /></Role>`).join("");
        if (p.grp !== null && p.grpLinks && p.grpRechts) {
          x += grpXml(z, a, p.breite, p.grp, p.grpLinks, p.grpRechts, "top");
          x += grpXml(z, a, p.breite, p.grp, p.grpLinks, p.grpRechts, "bottom");
        } else offen.push(`${a.name}, Seite ${i + 1}, Paneel ${k + 1}: GRP ohne Regel.`);
        items += `${x}</Item>`;
        n++;
      });
    });
    if (n === 0) continue;
    body += `<Item itemTypeID="29992">${f("item_number", String(a.nummer))}${f("itemName", a.name)}${f("quantity", String(a.anzahl))}${f("countElements", String(n))}${items}</Item>`;
  }
  if (z.scheibe > 1) offen.push("Rollen je Scheibe und Nuten für den Rollenschuh fehlen noch (Rollenplan, fehlende Daten Nr. 6).");
  const xml =
    `<?xml version="1.0" encoding="utf-8"?>\n<Items>${f("orderID", kopf.auftrag)}${f("customerName", kopf.kunde)}${f("objectName", kopf.objekt)}` +
    `${f("quantity", "1")}${body}</Items>`;
  return { xml, offen, scheiben: z.scheibe - 1, bilder };
}

/** Dateiname wie Ci40: Auftrag_Objekt.xml ohne Leer-, Doppel- und Sonderzeichen. */
export function klebeDateiname(kopf: KlebeKopf, zusatz?: string): string {
  const sauber = (s: string) => s.replace(/["\n/\\:. ]/g, (c) => (c === '"' || c === "\n" || c === "/" || c === "\\" ? "_" : "")).replace(/[^\w\-äöüÄÖÜ]/g, "");
  return [kopf.auftrag, kopf.objekt, zusatz].map((x) => (x ? sauber(x) : "")).filter(Boolean).join("_") + ".xml";
}
