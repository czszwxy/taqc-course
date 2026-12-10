import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useSettings } from '../progress/store';
import HERO from './hero.json';

/**
 * The course route as a small 3D object on the home hero (lazy-loaded, so three.js is its own chunk).
 * A glossy line in pale lime with lime stations, a magenta "First job" cube at the end and a magenta train
 * that rides the line. It leans towards the pointer. With reduced motion it is one still frame; it renders only
 * while the hero is on screen; without WebGL it draws nothing (the hero stays complete without it).
 * Sizes, speeds and lights live in hero.json.
 */

const HALF = 0.5;
const SCENE = HERO.scene;

function cssColor(name: string): THREE.Color {
  return new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

function buildRoute(): THREE.CatmullRomCurve3 {
  const [sx, sy, sz] = SCENE.routeScale;
  return new THREE.CatmullRomCurve3(SCENE.route.map(([x, y, z]) => new THREE.Vector3(x * sx, y * sy, z * sz)));
}

export default function HeroRoute() {
  const boxRef = useRef<HTMLDivElement>(null);
  const theme = useSettings((s) => s.theme);
  const repaintRef = useRef<() => void>(() => {});

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // A new canvas per mount: the cleanup loses its WebGL context and removes it. Browsers allow only ~16 live
    // contexts, so a canvas kept across visits to the home page made Chrome drop older ones (audit 2026-12-11).
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-canvas';
    box.append(canvas);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      canvas.remove();
      return; // no WebGL: the hero is complete without the object
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { camera: cam, tube, stations, terminal: term, train: tr, lean, lights } = SCENE;
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < SCENE.phoneWidth ? SCENE.pixelRatio.phone : SCENE.pixelRatio.desk));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, SCENE.envBlur).texture;
    scene.environment = env;
    const camera = new THREE.PerspectiveCamera(cam.fov, 1, cam.near, cam.far);
    camera.position.set(0, cam.y, cam.z);

    const group = new THREE.Group();
    scene.add(group);
    const curve = buildRoute();
    const tubeMat = new THREE.MeshPhysicalMaterial({ roughness: tube.roughness, clearcoat: 1, clearcoatRoughness: tube.clearcoatRoughness });
    const stationMat = new THREE.MeshPhysicalMaterial({ roughness: stations.roughness, clearcoat: 1 });
    const termMat = new THREE.MeshPhysicalMaterial({ roughness: term.roughness, clearcoat: 1 });
    const trainMat = new THREE.MeshStandardMaterial({ emissiveIntensity: tr.glow });
    const tubeGeo = new THREE.TubeGeometry(curve, tube.segments, tube.radius, tube.radial, false);
    const stationGeo = new THREE.SphereGeometry(stations.radius, stations.widthSegments, stations.heightSegments);
    const termGeo = new THREE.BoxGeometry(term.size, term.size, term.size);
    const trainGeo = new THREE.SphereGeometry(tr.radius, tr.widthSegments, tr.heightSegments);
    group.add(new THREE.Mesh(tubeGeo, tubeMat));
    Array.from({ length: stations.count }, (_, i) => {
      const station = new THREE.Mesh(stationGeo, stationMat);
      station.position.copy(curve.getPointAt((i / (stations.count - 1)) * stations.span));
      return station;
    }).forEach((s) => group.add(s));
    const terminal = new THREE.Mesh(termGeo, termMat);
    terminal.position.copy(curve.getPointAt(1));
    terminal.rotation.set(term.rotation.x, term.rotation.y, term.rotation.z);
    group.add(terminal);
    const train = new THREE.Mesh(trainGeo, trainMat);
    group.add(train);
    scene.add(new THREE.HemisphereLight(lights.sky, lights.ground, lights.hemisphere));
    const sun = new THREE.DirectionalLight(lights.sky, lights.sun);
    sun.position.fromArray(lights.sunPosition);
    scene.add(sun);

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent): void => {
      pointer.x = e.clientX / innerWidth - HALF;
      pointer.y = e.clientY / innerHeight - HALF;
    };
    const timer = new THREE.Timer();
    const draw = (): void => {
      timer.update();
      const t = timer.getElapsed();
      train.position.copy(curve.getPointAt(reduce ? tr.stillAt : (t * tr.speed) % 1));
      if (reduce) {
        group.rotation.set(SCENE.still.x, SCENE.still.y, 0);
      } else {
        group.rotation.y += (pointer.x * lean.pointerY + Math.sin(t * lean.swaySpeed) * lean.swayY - group.rotation.y) * lean.ease;
        group.rotation.x += (pointer.y * lean.pointerX + lean.baseX - group.rotation.x) * lean.ease;
        group.position.y = Math.sin(t * lean.bobSpeed) * lean.bob;
      }
      renderer.render(scene, camera);
    };

    // Colours come from the theme tokens, so the object follows a theme switch.
    const paint = (): void => {
      const accent = cssColor('--c-accent');
      tubeMat.color.copy(cssColor('--c-lime-light'));
      stationMat.color.copy(cssColor('--c-highlight'));
      termMat.color.copy(accent);
      trainMat.color.copy(accent);
      trainMat.emissive.copy(accent);
    };
    paint();
    repaintRef.current = () => {
      paint();
      if (reduce) draw();
    };

    const resize = (): void => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = w < SCENE.phoneWidth ? cam.phoneZ : cam.z;
      camera.updateProjectionMatrix();
      if (reduce) draw();
    };
    const sized = new ResizeObserver(resize);
    sized.observe(box);
    resize();

    // Render only while the hero is on screen.
    const seen = new IntersectionObserver(([entry]) => {
      if (!reduce) renderer.setAnimationLoop(entry?.isIntersecting ? draw : null);
    });
    seen.observe(canvas);
    if (reduce) draw();
    else addEventListener('pointermove', onPointer, { passive: true });

    return () => {
      seen.disconnect();
      sized.disconnect();
      removeEventListener('pointermove', onPointer);
      renderer.setAnimationLoop(null);
      repaintRef.current = () => {};
      [tubeGeo, stationGeo, termGeo, trainGeo].forEach((g) => g.dispose());
      [tubeMat, stationMat, termMat, trainMat].forEach((m) => m.dispose());
      env.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  // A theme switch changes the tokens: repaint once the new class is on <html>.
  useEffect(() => repaintRef.current(), [theme]);

  return <div ref={boxRef} aria-hidden="true" className="h-full w-full" />;
}
