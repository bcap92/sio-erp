"use client";

import { anlageModell, type AnlageEingabe, type DarstellungsMasse, type GrpLage } from "@sio/cover";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * 3D-Ansicht einer COVER-Anlage (three.js), wie das Layout in Ci40: Elemente anklicken wählt sie aus
 * (Seite über die Profile, Paneel über das Glas, GRP oben/unten über die Leiste am Glas). Nur Darstellung der Eingaben, siehe anlageModell.
 * Maus: links ziehen = drehen, rechts ziehen = verschieben, Rad = zoomen, Klick = auswählen.
 */

export type Auswahl = { seite: number; paneel?: number; grp?: GrpLage } | null;
type Ansicht = "3d" | "oben" | "vorne";

interface Szene {
  setzen: (eingabe: AnlageEingabe, masse: DarstellungsMasse, einpassen: boolean) => void;
  markieren: (a: Auswahl) => void;
  ansicht: (a: Ansicht) => void;
  aufraeumen: () => void;
}

async function szeneErstellen(behaelter: HTMLDivElement, wahl: { aktuell: ((a: Auswahl) => void) | undefined }): Promise<Szene> {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0xf4f4f5);
  behaelter.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(35, 1, 10, 500000);
  kamera.up.set(0, 0, 1);
  const steuerung = new OrbitControls(kamera, renderer.domElement);
  steuerung.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 1.6));
  const sonne = new THREE.DirectionalLight(0xffffff, 1.4);
  sonne.position.set(-3, -5, 8);
  scene.add(sonne);

  const glasArt = (farbe: number, deckkraft: number) =>
    new THREE.MeshStandardMaterial({ color: farbe, transparent: true, opacity: deckkraft, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const stoff = {
    profil: new THREE.MeshStandardMaterial({ color: 0x6e6e73, metalness: 0.55, roughness: 0.4 }),
    profilGewaehlt: new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.3, roughness: 0.4 }),
    glas: glasArt(0xc9d6de, 0.45),
    fluegel: glasArt(0xf2b5b3, 0.55),
    gewaehlt: glasArt(0x60a5fa, 0.6),
    grp: new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.2, roughness: 0.5 }),
    grpGewaehlt: new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.3, roughness: 0.4 }),
    wand: new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 }),
    kante: new THREE.LineBasicMaterial({ color: 0xffffff }),
    boden: new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 1 }),
  };

  const gruppe = new THREE.Group();
  scene.add(gruppe);
  let waehlbar: { netz: InstanceType<typeof THREE.Mesh>; art: string; seite: number; paneel?: number; lage?: GrpLage }[] = [];
  let auswahl: Auswahl = null;
  let mitte = new THREE.Vector3();
  let radius = 3000;

  const groesseAnpassen = () => {
    const b = behaelter.clientWidth || 600;
    const h = behaelter.clientHeight || 400;
    renderer.setSize(b, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    kamera.aspect = b / h;
    kamera.updateProjectionMatrix();
  };
  const beobachter = new ResizeObserver(groesseAnpassen);
  beobachter.observe(behaelter);
  groesseAnpassen();

  let laeuft = true;
  const schleife = () => {
    if (!laeuft) return;
    steuerung.update();
    renderer.render(scene, kamera);
    requestAnimationFrame(schleife);
  };
  schleife();

  // Klick (ohne Ziehen) wählt ein Element
  const strahl = new THREE.Raycaster();
  let unten: { x: number; y: number } | null = null;
  const runter = (e: PointerEvent) => {
    unten = { x: e.clientX, y: e.clientY };
  };
  const hoch = (e: PointerEvent) => {
    if (!unten || e.button !== 0) return;
    const bewegt = Math.hypot(e.clientX - unten.x, e.clientY - unten.y);
    unten = null;
    if (bewegt > 5 || !wahl.aktuell) return;
    const r = renderer.domElement.getBoundingClientRect();
    const zeiger = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    strahl.setFromCamera(zeiger, kamera);
    const treffer = strahl.intersectObjects(waehlbar.map((w) => w.netz), false)[0];
    const w = treffer ? waehlbar.find((x) => x.netz === treffer.object) : undefined;
    wahl.aktuell(w ? (w.lage && w.paneel ? { seite: w.seite, paneel: w.paneel, grp: w.lage } : w.paneel ? { seite: w.seite, paneel: w.paneel } : { seite: w.seite }) : null);
  };
  renderer.domElement.addEventListener("pointerdown", runter);
  renderer.domElement.addEventListener("pointerup", hoch);

  const markieren = (a: Auswahl) => {
    auswahl = a;
    for (const w of waehlbar) {
      if (w.art === "grp") {
        w.netz.material = a !== null && a.seite === w.seite && a.paneel === w.paneel && a.grp === w.lage ? stoff.grpGewaehlt : stoff.grp;
        continue;
      }
      const istPaneel = w.art === "glas" || w.art === "fluegel";
      const gewaehlt = a !== null && a.grp === undefined && w.seite === a.seite && (istPaneel ? a.paneel === w.paneel : a.paneel === undefined);
      w.netz.material = istPaneel ? (gewaehlt ? stoff.gewaehlt : w.art === "fluegel" ? stoff.fluegel : stoff.glas) : gewaehlt ? stoff.profilGewaehlt : stoff.profil;
    }
  };

  const ansicht = (a: Ansicht) => {
    const abstand = radius * 3.4;
    const richtung =
      a === "oben" ? new THREE.Vector3(0, -0.001, 1) : a === "vorne" ? new THREE.Vector3(0, -1, 0.05) : new THREE.Vector3(-0.9, -1.4, 0.9);
    kamera.position.copy(mitte).add(richtung.normalize().multiplyScalar(abstand));
    steuerung.target.copy(mitte);
    steuerung.update();
  };

  const schild = (text: string, groesse: number) => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d")!;
    g.font = "600 64px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#1E120D";
    g.fillText(text, 128, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    sprite.scale.set(groesse * 2, groesse, 1);
    sprite.renderOrder = 5;
    return sprite;
  };

  const leeren = () => {
    for (const k of [...gruppe.children]) {
      gruppe.remove(k);
      k.traverse((o) => {
        (o as unknown as { geometry?: { dispose: () => void } }).geometry?.dispose();
        const m = (o as unknown as { material?: { map?: { dispose: () => void } | null; dispose: () => void } }).material;
        if (m && o instanceof THREE.Sprite) {
          m.map?.dispose();
          m.dispose();
        }
      });
    }
    waehlbar = [];
  };

  const setzen = (eingabe: AnlageEingabe, masse: DarstellungsMasse, einpassen: boolean) => {
    leeren();
    const m = anlageModell(eingabe, masse);
    const schrift = Math.max(m.groesse.x, m.groesse.y, 1000) / 28;
    for (const k of m.koerper) {
      const geo = new THREE.BoxGeometry(k.laenge, k.tiefe, k.hoehe);
      const netz = new THREE.Mesh(geo, k.art === "wand" ? stoff.wand : stoff.profil);
      netz.position.set(k.mitte.x, k.mitte.y, k.mitte.z);
      netz.rotation.z = k.drehung;
      if (k.art === "glas" || k.art === "fluegel") {
        netz.renderOrder = 1;
        netz.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), stoff.kante));
        const s = schild(String(k.paneel), schrift);
        s.position.set(k.mitte.x, k.mitte.y, k.mitte.z - k.hoehe * 0.35);
        gruppe.add(s);
      }
      if (k.art === "laufprofil_oben") {
        const s = schild(`Seite ${k.seite}`, schrift * 1.1);
        s.position.set(k.mitte.x, k.mitte.y, k.mitte.z + schrift * 1.2);
        gruppe.add(s);
      }
      if (k.art !== "wand") waehlbar.push({ netz, art: k.art, seite: k.seite, ...(k.paneel ? { paneel: k.paneel } : {}), ...(k.lage ? { lage: k.lage } : {}) });
      gruppe.add(netz);
    }
    for (const p of m.pfeile) {
      const von = new THREE.Vector3(p.von.x, p.von.y, p.von.z);
      const bis = new THREE.Vector3(p.bis.x, p.bis.y, p.bis.z);
      const l = von.distanceTo(bis);
      if (!(l > 0)) continue;
      gruppe.add(new THREE.ArrowHelper(bis.clone().sub(von).normalize(), von, l, 0x1d4ed8, Math.min(l * 0.3, 180), Math.min(l * 0.18, 110)));
    }
    const boden = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(m.groesse.x, 1000) * 1.6 + 1500, Math.max(m.groesse.y, 1000) * 1.6 + 1500), stoff.boden);
    boden.position.set(m.mitte.x, m.mitte.y, -1);
    gruppe.add(boden);
    mitte = new THREE.Vector3(m.mitte.x, m.mitte.y, m.mitte.z);
    radius = Math.max(m.groesse.x, m.groesse.y, m.groesse.z, 1000) * 0.6;
    markieren(auswahl);
    if (einpassen) ansicht("3d");
  };

  return {
    setzen,
    markieren,
    ansicht,
    aufraeumen: () => {
      laeuft = false;
      beobachter.disconnect();
      renderer.domElement.removeEventListener("pointerdown", runter);
      renderer.domElement.removeEventListener("pointerup", hoch);
      leeren();
      steuerung.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** Knickwinkel ausserhalb des Bereichs (z. B. halb eingegeben) werden fürs Bild als «gerade» gezeichnet. */
export function zeichenbar(eingabe: AnlageEingabe): AnlageEingabe {
  return {
    ...eingabe,
    seiten: eingabe.seiten.map((s, i) => ({
      ...s,
      winkelNaechste: i === eingabe.seiten.length - 1 ? null : s.winkelNaechste !== null && Math.abs(s.winkelNaechste) < 1800 ? s.winkelNaechste : 0,
    })),
  };
}

export function Anlage3d({
  eingabe,
  masse,
  auswahl = null,
  onWahl,
  hoehe = "h-96",
}: {
  eingabe: AnlageEingabe;
  masse: DarstellungsMasse;
  auswahl?: Auswahl;
  onWahl?: (a: Auswahl) => void;
  hoehe?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const szene = useRef<Szene | null>(null);
  const wahl = useRef<{ aktuell: ((a: Auswahl) => void) | undefined }>({ aktuell: onWahl });
  wahl.current.aktuell = onWahl;
  const erstes = useRef(true);
  const [bereit, setBereit] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    if (!ref.current) return;
    szeneErstellen(ref.current, wahl.current)
      .then((s) => {
        if (!aktiv) return s.aufraeumen();
        szene.current = s;
        setBereit(true);
      })
      .catch(() => setFehler("3D-Ansicht kann in diesem Browser nicht angezeigt werden."));
    return () => {
      aktiv = false;
      szene.current?.aufraeumen();
      szene.current = null;
    };
  }, []);

  const gueltig = eingabe.hoehe > 0 && eingabe.seiten.length > 0 && eingabe.seiten.every((s) => s.laenge > 0);
  const zeichnen = useMemo(() => zeichenbar(eingabe), [eingabe]);
  const ersatz = useMemo(() => (gueltig ? anlageModell(zeichnen, masse).ersatz : []), [gueltig, zeichnen, masse]);

  useEffect(() => {
    if (!bereit || !szene.current || !gueltig) return;
    szene.current.setzen(zeichnen, masse, erstes.current);
    erstes.current = false;
  }, [bereit, gueltig, zeichnen, masse]);

  useEffect(() => {
    if (bereit) szene.current?.markieren(auswahl);
  }, [bereit, auswahl]);

  return (
    <div className="flex flex-col gap-2">
      <div className={`relative ${hoehe} w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100`} data-anlage-3d>
        <div ref={ref} className="absolute inset-0" />
        {(!gueltig || fehler) && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-neutral-500">
            {fehler ?? "3D-Ansicht erscheint, sobald Höhe und jede Seitenlänge erfasst sind."}
          </p>
        )}
        <div className="absolute top-2 right-2 flex gap-1">
          {(["3d", "oben", "vorne"] as const).map((a) => (
            <button key={a} type="button" data-neutral className="bg-white/90 px-3 py-1 text-xs" onClick={() => szene.current?.ansicht(a)}>
              {a === "3d" ? "3D" : a === "oben" ? "Oben" : "Vorne"}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-neutral-500">
        {onWahl ? "Klick auf Glas wählt das Paneel, Klick auf die Leiste oben/unten am Glas das GRP, Klick auf ein Profil die Seite. " : ""}
        Linke Maustaste drehen, rechte verschieben, Rad zoomen. Blau = Schieberichtung, rot = Öffnungsflügel. Profile laufen noch über die ganze Seite, Breiten ohne Abzüge.
        {ersatz.length > 0 && ` Fehlt im Produktstamm, im Bild geschätzt: ${ersatz.join(", ")}.`}
      </p>
    </div>
  );
}
