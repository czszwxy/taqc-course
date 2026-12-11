import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { useSettings } from '../progress/store';
import HERO from './hero.json';

/**
 * "From zero to your first job" as a small 3D object on the home hero (lazy-loaded, so three.js is its own chunk):
 * a staircase of rounded steps from pale lime to lime, the magenta "First job" block on the top step, and a magenta
 * ball (the learner) that hops up step by step, waits at the top while the block pulses, and starts again.
 * (It replaced a curvy route line that looked like a worm on a phone, owner 2026-12-11.)
 * It leans towards the pointer; on a phone it follows the gyroscope (iOS asks for permission on the first tap).
 * With reduced motion it is one still frame; it renders only while the hero is on screen; without WebGL it draws
 * nothing (the hero stays complete without it). Sizes, timings and lights live in hero.json.
 */

const HALF = 0.5;
const SCENE = HERO.scene;
const { steps: STEPS, goal: GOAL, ball: BALL } = SCENE;
/** The ball hops up to the step below the block, then waits there. */
const LAST_STEP = STEPS.count - 1;
const HOPS = LAST_STEP - 1;
const HOPPING = HOPS * BALL.hop;
const CYCLE = HOPPING + BALL.rest;
/** The ball grows back in during the first half of its first hop. */
const GROW_IN = 2;

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

function cssColor(name: string): THREE.Color {
  return new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

const clamp = (v: number): number => Math.max(-1, Math.min(1, v));

/** Centre of step i: the staircase climbs to the right, centred on the origin. */
function stepCenter(i: number): THREE.Vector3 {
  const k = i - (STEPS.count - 1) * HALF;
  return new THREE.Vector3(k * STEPS.run, k * STEPS.rise, 0);
}

/** Where the ball sits on step i. */
function onStep(i: number): THREE.Vector3 {
  return stepCenter(i).add(new THREE.Vector3(0, STEPS.height * HALF + BALL.radius, 0));
}

/** The ball at time t: a parabola per hop, then resting at the top; it grows back in on the first hop. */
function ballAt(t: number): { position: THREE.Vector3; scale: number } {
  const time = t % CYCLE;
  const hop = Math.floor(time / BALL.hop);
  if (hop >= HOPS) return { position: onStep(HOPS), scale: 1 };
  const f = (time - hop * BALL.hop) / BALL.hop;
  const position = new THREE.Vector3().lerpVectors(onStep(hop), onStep(hop + 1), f);
  position.y += Math.sin(f * Math.PI) * BALL.arc;
  return { position, scale: hop === 0 ? Math.min(1, f * GROW_IN) : 1 };
}

/** The block's scale: a single soft pulse while the ball waits next to it. */
function goalScale(t: number): number {
  const time = t % CYCLE;
  return time < HOPPING ? 1 : 1 + Math.sin(((time - HOPPING) / BALL.rest) * Math.PI) * BALL.grow;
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
    const { camera: cam, lean, tilt: TILT, pose, lights } = SCENE;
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
    group.rotation.set(pose.x, pose.y, 0);
    scene.add(group);

    const stepGeo = new RoundedBoxGeometry(STEPS.width, STEPS.height, STEPS.depth, STEPS.segments, STEPS.radius);
    const stepMats = Array.from({ length: STEPS.count }, () => new THREE.MeshPhysicalMaterial({ roughness: STEPS.roughness, clearcoat: 1 }));
    stepMats.forEach((mat, i) => {
      const step = new THREE.Mesh(stepGeo, mat);
      step.position.copy(stepCenter(i));
      group.add(step);
    });
    const goalGeo = new RoundedBoxGeometry(GOAL.size, GOAL.size, GOAL.size, STEPS.segments, GOAL.radius);
    const goalMat = new THREE.MeshPhysicalMaterial({ roughness: GOAL.roughness, clearcoat: 1 });
    const goal = new THREE.Mesh(goalGeo, goalMat);
    goal.position.copy(stepCenter(LAST_STEP)).add(new THREE.Vector3(0, (STEPS.height + GOAL.size) * HALF + GOAL.lift, 0));
    goal.rotation.set(GOAL.pose.x, GOAL.pose.y, 0);
    group.add(goal);
    const ballGeo = new THREE.SphereGeometry(BALL.radius, BALL.widthSegments, BALL.heightSegments);
    const ballMat = new THREE.MeshStandardMaterial({ emissiveIntensity: BALL.glow });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.copy(onStep(BALL.stillStep));
    group.add(ball);
    scene.add(new THREE.HemisphereLight(lights.sky, lights.ground, lights.hemisphere));
    const sun = new THREE.DirectionalLight(lights.sky, lights.sun);
    sun.position.fromArray(lights.sunPosition);
    scene.add(sun);

    // Input: the pointer on a computer, the gyroscope on a phone (it wins once it reports).
    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent): void => {
      pointer.x = e.clientX / innerWidth - HALF;
      pointer.y = e.clientY / innerHeight - HALF;
    };
    const tilt: { x: number; y: number; on: boolean; rest: number | null } = { x: 0, y: 0, on: false, rest: null };
    // shortcut: reads gamma / beta as in portrait; in landscape the axes swap, which only changes the lean direction.
    const onOrientation = (e: DeviceOrientationEvent): void => {
      if (e.gamma === null || e.beta === null) return;
      tilt.rest ??= e.beta; // the way the phone is held when the page opens counts as "straight"
      tilt.y = clamp(e.gamma / TILT.maxDegrees);
      tilt.x = clamp((e.beta - tilt.rest) / TILT.maxDegrees);
      tilt.on = true;
    };
    const listenToTilt = (): void => addEventListener('deviceorientation', onOrientation);
    const permission = (globalThis.DeviceOrientationEvent as unknown as OrientationPermission | undefined)?.requestPermission;
    // iOS shows its own "allow motion" prompt, and only after a tap; Android just sends the events.
    const askOnTap = async (): Promise<void> => {
      removeEventListener('pointerdown', askOnTap);
      try {
        if ((await permission?.()) === 'granted') listenToTilt();
      } catch {
        /* refused or not allowed here: the object keeps its own sway */
      }
    };
    if (!reduce && matchMedia('(pointer: coarse)').matches) {
      if (permission) addEventListener('pointerdown', askOnTap);
      else listenToTilt();
    }

    const timer = new THREE.Timer();
    const draw = (): void => {
      timer.update();
      const t = timer.getElapsed();
      if (!reduce) {
        const now = ballAt(t);
        ball.position.copy(now.position);
        ball.scale.setScalar(now.scale);
        goal.scale.setScalar(goalScale(t));
        goal.rotation.y = GOAL.pose.y + t * GOAL.spin;
        const leanY = tilt.on ? tilt.y * TILT.y : pointer.x * lean.pointerY;
        const leanX = tilt.on ? tilt.x * TILT.x : pointer.y * lean.pointerX;
        group.rotation.y += (pose.y + leanY + Math.sin(t * lean.swaySpeed) * lean.swayY - group.rotation.y) * lean.ease;
        group.rotation.x += (pose.x + leanX - group.rotation.x) * lean.ease;
        group.position.y = Math.sin(t * lean.bobSpeed) * lean.bob;
      }
      renderer.render(scene, camera);
    };

    // Colours come from the theme tokens, so the object follows a theme switch: steps go from pale lime to lime.
    const paint = (): void => {
      const low = cssColor('--c-lime-light');
      const high = cssColor('--c-highlight');
      const accent = cssColor('--c-accent');
      stepMats.forEach((mat, i) => mat.color.lerpColors(low, high, i / LAST_STEP));
      goalMat.color.copy(accent);
      ballMat.color.copy(accent);
      ballMat.emissive.copy(accent);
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
      removeEventListener('pointerdown', askOnTap);
      removeEventListener('deviceorientation', onOrientation);
      renderer.setAnimationLoop(null);
      repaintRef.current = () => {};
      [stepGeo, goalGeo, ballGeo].forEach((g) => g.dispose());
      [...stepMats, goalMat, ballMat].forEach((m) => m.dispose());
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
