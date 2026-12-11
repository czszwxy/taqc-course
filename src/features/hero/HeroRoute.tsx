import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { useSettings } from '../progress/store';
import HERO from './hero.json';

/**
 * A 3 × 3 puzzle cube on the home hero (lazy-loaded, so three.js is its own chunk): solved, its layers go from pale
 * lime at the bottom to lime at the top with one magenta corner. It slowly spins, scrambles itself, waits and solves
 * itself back ("from chaos to order"; owner's pick of 2026-12-11 over a graduation cap and keycaps, replacing a
 * staircase). The learner can play with it: a swipe on a face turns that layer, a drag next to the cube spins the
 * whole cube; after a few idle seconds it undoes every turn, theirs included. It leans towards the pointer; on a phone
 * it follows the gyroscope (iOS asks for permission on the first tap). A touch that starts on the cube does not scroll
 * the page, a touch next to it does. With reduced motion it neither spins nor turns by itself (swipes still turn
 * faces); it renders only while the hero is on screen; without WebGL it draws nothing. Numbers live in hero.json.
 */

const HALF = 0.5;
const SCENE = HERO.scene;
const CUBE = SCENE.cube;
const AXES = ['x', 'y', 'z'] as const;
type Axis = (typeof AXES)[number];
const QUARTER = Math.PI * HALF;
/** Layer indexes, e.g. -1, 0, 1 for a 3 × 3 cube. */
const EDGE = (CUBE.size - 1) * HALF;
const LAYERS = Array.from({ length: CUBE.size }, (_, i) => i - EDGE);
const UNIT: Record<Axis, THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

type Turn = { axis: Axis; layer: number; dir: 1 | -1; undo?: boolean; user?: boolean };
type Pause = { pause: number; solved?: boolean };
type Step = Turn | Pause;

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

function cssColor(name: string): THREE.Color {
  return new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

const clamp = (v: number, limit = 1): number => Math.max(-limit, Math.min(limit, v));
const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)] as T;
const sign = (v: number): 1 | -1 => (v < 0 ? -1 : 1);
const isTurn = (step: Step): step is Turn => 'axis' in step;
const undoes = (a: Turn, b: Turn | undefined): boolean => !!b && a.axis === b.axis && a.layer === b.layer && a.dir === -b.dir;

/** A random turn that does not just repeat the layer of the previous one. */
function randomTurn(previous: Turn | undefined): Turn {
  const turn: Turn = { axis: pick(AXES), layer: pick(LAYERS), dir: pick([1, -1] as const) };
  return previous && turn.axis === previous.axis && turn.layer === previous.layer ? randomTurn(previous) : turn;
}

const scramble = (): Turn[] =>
  Array.from({ length: CUBE.scrambleMoves }).reduce<Turn[]>((turns) => [...turns, randomTurn(turns.at(-1))], []);

/** Undo every turn of the history, last one first. */
const solve = (history: readonly Turn[]): Turn[] =>
  [...history].reverse().map((t) => ({ axis: t.axis, layer: t.layer, dir: (-t.dir) as 1 | -1, undo: true }));

const axisOf = (v: THREE.Vector3): Axis =>
  AXES.reduce((best, a) => (Math.abs(v[a]) > Math.abs(v[best]) ? a : best), AXES[0] as Axis);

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
    // Neutral keeps the lime saturated; ACES washed it out to cream.
    renderer.toneMapping = THREE.NeutralToneMapping;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, SCENE.envBlur).texture;
    scene.environment = env;
    scene.environmentIntensity = SCENE.envIntensity;
    const camera = new THREE.PerspectiveCamera(cam.fov, 1, cam.near, cam.far);
    camera.position.set(0, cam.y, cam.z);

    // group = pose + lean, spinner = its own spin + the learner's drag, root = the cubies (it pops when solved).
    const group = new THREE.Group();
    group.rotation.set(pose.x, pose.y, 0);
    scene.add(group);
    const spinner = new THREE.Group();
    spinner.position.y = CUBE.y;
    spinner.scale.setScalar(CUBE.scale);
    group.add(spinner);
    const root = new THREE.Group();
    spinner.add(root);

    const geo = new RoundedBoxGeometry(CUBE.cubie, CUBE.cubie, CUBE.cubie, CUBE.segments, CUBE.radius);
    const cells = LAYERS.flatMap((x) => LAYERS.flatMap((y) => LAYERS.map((z) => ({ x, y, z }))));
    const cubies = cells.map(({ x, y, z }) => {
      const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ roughness: CUBE.roughness, clearcoat: 1 }));
      mesh.position.set(x, y, z).multiplyScalar(CUBE.step);
      mesh.userData = { height: (y + EDGE) / (EDGE + EDGE), corner: x === EDGE && y === EDGE && z === EDGE };
      root.add(mesh);
      return mesh;
    });
    scene.add(new THREE.HemisphereLight(lights.sky, lights.ground, lights.hemisphere));
    const sun = new THREE.DirectionalLight(lights.sky, lights.sun);
    sun.position.fromArray(lights.sunPosition);
    scene.add(sun);

    const timer = new THREE.Timer();

    // ---- Turns: one step at a time from the queue; history = turns applied and not undone yet. ----
    let queue: Step[] = [];
    const history: Turn[] = [];
    let current: { step: Step; elapsed: number; pivot: THREE.Group | null } | null = null;
    let lastInput = -Infinity;
    let pop = 0;

    const begin = (step: Step): void => {
      current = { step, elapsed: 0, pivot: null };
      if (!isTurn(step)) {
        if (step.solved) pop = 1;
        return;
      }
      const pivot = new THREE.Group();
      root.add(pivot);
      cubies.filter((c) => Math.round(c.position[step.axis] / CUBE.step) === step.layer).forEach((c) => pivot.attach(c));
      current.pivot = pivot;
    };

    /** Put the turning layer in its final place, back on the cube, on exact grid positions. */
    const finish = (): void => {
      const now = current;
      current = null;
      if (!now || !isTurn(now.step) || !now.pivot) return;
      const { step, pivot } = now;
      pivot.rotation[step.axis] = step.dir * QUARTER;
      pivot.updateMatrixWorld();
      [...pivot.children].forEach((c) => {
        root.attach(c);
        c.position.divideScalar(CUBE.step).round().multiplyScalar(CUBE.step);
      });
      root.remove(pivot);
      if (step.undo || undoes(step, history.at(-1))) history.pop();
      else history.push(step);
    };

    /** The next step: the queue first; when idle, solve what is scrambled, else scramble again. */
    const plan = (t: number): Step | undefined => {
      if (!queue.length && !reduce && t - lastInput > CUBE.idle) {
        queue = history.length
          ? [...solve(history), { pause: CUBE.pauseSolved, solved: true }]
          : [{ pause: CUBE.pauseBefore }, ...scramble(), { pause: CUBE.pauseScrambled }];
      }
      return queue.shift();
    };

    const turnTime = (step: Turn): number => (step.undo ? CUBE.solveTurn : CUBE.turn);
    const advance = (t: number, dt: number): void => {
      if (!current) {
        const next = plan(t);
        if (next) begin(next);
      }
      if (current) {
        current.elapsed += dt;
        const { step, elapsed, pivot } = current;
        const length = isTurn(step) ? turnTime(step) : step.pause;
        if (isTurn(step) && pivot) {
          pivot.rotation[step.axis] = step.dir * QUARTER * THREE.MathUtils.smootherstep(elapsed / length, 0, 1);
        }
        if (elapsed >= length) finish();
      }
      pop = Math.max(0, pop - dt * CUBE.popSpeed);
      root.scale.setScalar(1 + Math.sin(pop * Math.PI) * CUBE.pop);
    };

    // ---- The learner's hands: a swipe on a face turns its layer, a drag next to the cube spins it. ----
    const raycaster = new THREE.Raycaster();
    const toNdc = (clientX: number, clientY: number): THREE.Vector2 => {
      const r = canvas.getBoundingClientRect();
      return new THREE.Vector2((clientX - r.left) / r.width / HALF - 1, 1 - (clientY - r.top) / r.height / HALF);
    };
    const hitAt = (clientX: number, clientY: number): THREE.Intersection | undefined => {
      raycaster.setFromCamera(toNdc(clientX, clientY), camera);
      return raycaster.intersectObjects(cubies, false)[0];
    };
    /** Where a point of the cube (its own coordinates) is on the screen, in pixels with y going down. */
    const onScreen = (local: THREE.Vector3): THREE.Vector2 => {
      const ndc = local.clone().applyMatrix4(root.matrixWorld).project(camera);
      const r = canvas.getBoundingClientRect();
      return new THREE.Vector2(ndc.x * r.width, -ndc.y * r.height);
    };
    /** The layer turn whose motion at the touched point best matches the swipe. */
    const turnFor = (point: THREE.Vector3, face: Axis, swipe: THREE.Vector2): Turn => {
      const choices = AXES.filter((a) => a !== face).map((axis) => {
        // How the touched point moves when this layer turns the positive way.
        const moved = point.clone().addScaledVector(new THREE.Vector3().crossVectors(UNIT[axis], point), CUBE.probe);
        const score = onScreen(moved).sub(onScreen(point)).normalize().dot(swipe.clone().normalize());
        return { axis, score };
      });
      const best = choices.reduce((a, b) => (Math.abs(b.score) > Math.abs(a.score) ? b : a));
      return { axis: best.axis, layer: Math.round(point[best.axis] / CUBE.step), dir: sign(best.score), user: true };
    };

    type Drag = { x: number; y: number; face?: { point: THREE.Vector3; axis: Axis }; done?: boolean };
    let drag: Drag | null = null;
    const orbit = { yaw: 0, pitch: 0, vYaw: 0, vPitch: 0 };
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      lastInput = timer.getElapsed();
      // The learner takes over: the layer in motion lands at once, planned self-turns are dropped.
      finish();
      queue = queue.filter((s) => isTurn(s) && s.user);
      root.updateMatrixWorld();
      const hit = hitAt(e.clientX, e.clientY);
      const normal = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld);
      const inverse = root.matrixWorld.clone().invert();
      drag = { x: e.clientX, y: e.clientY };
      if (hit && normal) drag.face = { point: root.worldToLocal(hit.point.clone()), axis: axisOf(normal.transformDirection(inverse)) };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent): void => {
      if (!drag) return;
      lastInput = timer.getElapsed();
      const swipe = new THREE.Vector2(e.clientX - drag.x, e.clientY - drag.y);
      if (drag.face) {
        if (!drag.done && swipe.length() > CUBE.dragPx) {
          queue.push(turnFor(drag.face.point, drag.face.axis, swipe));
          drag.done = true;
        }
        return;
      }
      orbit.vYaw = swipe.x * CUBE.orbit;
      orbit.vPitch = swipe.y * CUBE.orbit;
      orbit.yaw += orbit.vYaw;
      orbit.pitch = clamp(orbit.pitch + orbit.vPitch, CUBE.pitchLimit);
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const onUp = (): void => {
      drag = null;
      canvas.style.cursor = 'grab';
    };
    // A touch that starts on the cube is for the cube, not for scrolling the page.
    const onTouch = (e: TouchEvent): void => {
      const touch = e.touches[0];
      if (touch && hitAt(touch.clientX, touch.clientY)) e.preventDefault();
    };
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'pan-y'; // sideways drags next to the cube spin it, up and down still scrolls
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('touchstart', onTouch, { passive: false });

    // Lean: the pointer on a computer, the gyroscope on a phone (it wins once it reports).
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

    const draw = (): void => {
      timer.update();
      const t = timer.getElapsed();
      advance(t, Math.min(timer.getDelta(), CUBE.maxStep));
      if (!drag) {
        orbit.yaw += orbit.vYaw;
        orbit.pitch = clamp(orbit.pitch + orbit.vPitch, CUBE.pitchLimit);
        orbit.vYaw *= CUBE.orbitDamp;
        orbit.vPitch *= CUBE.orbitDamp;
      }
      spinner.rotation.set(orbit.pitch, orbit.yaw + (reduce ? 0 : t * CUBE.spin), 0);
      if (!reduce) {
        const leanY = tilt.on ? tilt.y * TILT.y : pointer.x * lean.pointerY;
        const leanX = tilt.on ? tilt.x * TILT.x : pointer.y * lean.pointerX;
        group.rotation.y += (pose.y + leanY + Math.sin(t * lean.swaySpeed) * lean.swayY - group.rotation.y) * lean.ease;
        group.rotation.x += (pose.x + leanX - group.rotation.x) * lean.ease;
        group.position.y = Math.sin(t * lean.bobSpeed) * lean.bob;
      }
      renderer.render(scene, camera);
    };

    // Colours come from the theme tokens, so the cube follows a theme switch: pale lime at the bottom, lime on top.
    const paint = (): void => {
      const low = cssColor('--c-lime-light');
      const high = cssColor('--c-highlight');
      const accent = cssColor('--c-accent');
      cubies.forEach((c) => {
        const mat = c.material;
        if (c.userData.corner) mat.color.copy(accent);
        else mat.color.lerpColors(low, high, c.userData.height as number);
      });
    };
    paint();
    repaintRef.current = paint;

    const resize = (): void => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = w < SCENE.phoneWidth ? cam.phoneZ : cam.z;
      camera.updateProjectionMatrix();
    };
    const sized = new ResizeObserver(resize);
    sized.observe(box);
    resize();

    // Render only while the hero is on screen (with reduced motion too: the learner may still turn faces).
    const seen = new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry?.isIntersecting ? draw : null));
    seen.observe(canvas);
    if (!reduce) addEventListener('pointermove', onPointer, { passive: true });

    return () => {
      seen.disconnect();
      sized.disconnect();
      removeEventListener('pointermove', onPointer);
      removeEventListener('pointerdown', askOnTap);
      removeEventListener('deviceorientation', onOrientation);
      renderer.setAnimationLoop(null);
      repaintRef.current = () => {};
      geo.dispose();
      cubies.forEach((c) => c.material.dispose());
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
