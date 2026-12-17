"use client";

import { anlageModell, type AnlageEingabe, type DarstellungsMasse } from "@sio/cover";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * 3D-Ansicht einer COVER-Anlage (three.js). Nur Darstellung der Eingaben, siehe anlageModell.
 * Maus: links ziehen = drehen, rechts ziehen = verschieben, Rad = zoomen.
 */

type Ansicht = "3d" | "oben" | "vorne";

interface Szene {
  setzen: (eingabe: AnlageEingabe, masse: DarstellungsMasse, einpassen: boolean) => void;
  ansicht: (a: Ansicht) => void;
  aufraeumen: () => void;
}

async function szeneErstellen(behaelter: HTMLDivElement): Promise<Szene> {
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

  const stoff = {
    profil: new THREE.MeshStandardMaterial({ color: 0x6e6e73, metalness: 0.55, roughness: 0.4 }),
    glas: new THREE.MeshStandardMaterial({ color: 0xc9d6de, transparent: true, opacity: 0.45, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    fluegel: new THREE.MeshStandardMaterial({ color: 0xf2b5b3, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    wand: new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 }),
    kante: new THREE.LineBasicMaterial({ color: 0xffffff }),
    boden: new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 1 }),
  };

  const gruppe = new THREE.Group();
  scene.add(gruppe);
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

  const ansicht = (a: Ansicht) => {
    const abstand = radius * 3.4;
    const richtung =
      a === "oben" ? new THREE.Vector3(0, -0.001, 1) : a === "vorne" ? new THREE.Vector3(0, -1, 0.05) : new THREE.Vector3(-0.9, -1.4, 0.9);
    kamera.position.copy(mitte).add(richtung.normalize().multiplyScalar(abstand));
    steuerung.target.copy(mitte);
    steuerung.update();
  };

  const leeren = () => {
    for (const k of [...gruppe.children]) {
      gruppe.remove(k);
      k.traverse((o) => {
        const g = (o as unknown as { geometry?: { dispose: () => void } }).geometry;
        g?.dispose();
      });
    }
  };

  const setzen = (eingabe: AnlageEingabe, masse: DarstellungsMasse, einpassen: boolean) => {
    leeren();
    const m = anlageModell(eingabe, masse);
    for (const k of m.koerper) {
      const geo = new THREE.BoxGeometry(k.laenge, k.tiefe, k.hoehe);
      const mat = k.art === "glas" ? stoff.glas : k.art === "fluegel" ? stoff.fluegel : k.art === "wand" ? stoff.wand : stoff.profil;
      const netz = new THREE.Mesh(geo, mat);
      netz.position.set(k.mitte.x, k.mitte.y, k.mitte.z);
      netz.rotation.z = k.drehung;
      if (k.art === "glas" || k.art === "fluegel") {
        netz.renderOrder = 1;
        const kanten = new THREE.LineSegments(new THREE.EdgesGeometry(geo), stoff.kante);
        netz.add(kanten);
      }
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
    if (einpassen) ansicht("3d");
  };

  return {
    setzen,
    ansicht,
    aufraeumen: () => {
      laeuft = false;
      beobachter.disconnect();
      leeren();
      steuerung.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function Anlage3d({ eingabe, masse }: { eingabe: AnlageEingabe; masse: DarstellungsMasse }) {
  const ref = useRef<HTMLDivElement>(null);
  const szene = useRef<Szene | null>(null);
  const erstes = useRef(true);
  const [bereit, setBereit] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    if (!ref.current) return;
    szeneErstellen(ref.current)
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
  const zeichnen = useMemo(
    () => ({
      ...eingabe,
      seiten: eingabe.seiten.map((s, i) => ({
        ...s,
        winkelNaechste: i === eingabe.seiten.length - 1 ? null : s.winkelNaechste !== null && Math.abs(s.winkelNaechste) < 1800 ? s.winkelNaechste : 0,
      })),
    }),
    [eingabe],
  );
  const ersatz = useMemo(() => (gueltig ? anlageModell(zeichnen, masse).ersatz : []), [gueltig, zeichnen, masse]);

  useEffect(() => {
    if (!bereit || !szene.current || !gueltig) return;
    szene.current.setzen(zeichnen, masse, erstes.current);
    erstes.current = false;
  }, [bereit, gueltig, zeichnen, masse]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-96 w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100" data-anlage-3d>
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
        Linke Maustaste drehen, rechte verschieben, Rad zoomen. Nur Darstellung der Eingaben: Profile über die ganze Seite, Paneele gleich breit. Blau = Schieberichtung, rot = Öffnungsflügel.
        {ersatz.length > 0 && ` Fehlt im Produktstamm, im Bild geschätzt: ${ersatz.join(", ")}.`}
      </p>
    </div>
  );
}
