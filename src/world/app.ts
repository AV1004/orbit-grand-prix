/**
 * The 3D world: renderer, scene, game loop. Loaded lazily by boot.ts only
 * when the device can handle WebGL.
 *
 * LOOP
 * ----
 * Physics runs at a fixed 120 Hz (stable, deterministic: same as the sim).
 * Rendering runs at the display rate and *interpolates* between the last two
 * physics states, so motion is smooth on 60 Hz and 144 Hz screens alike
 * without speeding the simulation up or down.
 */
import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import { autopilot } from '../car/autopilot.ts';
import { ChaseCamera } from '../car/chaseCamera.ts';
import { KeyboardInput } from '../car/input.ts';
import { createCarModel } from '../car/model.ts';
import { Vehicle } from '../car/vehicle.ts';
import { Hud } from '../ui/hud.ts';
import { LapTimer } from './lapTimer.ts';
import { Lighting } from './lighting.ts';
import { createPlanet, createSea } from './planet.ts';
import { applySky, createStarfield } from './sky.ts';
import { lateralOffset, uvFromDir } from './track.ts';
import { createTrack } from './trackMesh.ts';

const PHYSICS_DT = 1 / 120;
const MAX_STEPS_PER_FRAME = 8; // after a long stall, don't try to catch up forever
const SPAWN_U = -0.06; // just behind the start line: first crossing starts lap 1

export interface World {
  dispose(): void;
}

export function startWorld(container: HTMLElement): World {
  const params = new URLSearchParams(location.search);
  const debug = params.has('debug');
  const useAutopilot = params.has('autopilot');
  /** Debug: look at the whole planet from space (Phase 5 turns this into the intro). */
  const overview = params.get('overview');
  const isMobile = matchMedia('(pointer: coarse)').matches;

  // ---- renderer ---------------------------------------------------------------
  const renderer = new WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.className = 'world-canvas';
  container.appendChild(renderer.domElement);

  // ---- scene ------------------------------------------------------------------
  const scene = new Scene();
  applySky(scene);
  const camera = new PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 2500);
  scene.add(createStarfield());
  scene.add(createPlanet(isMobile ? 44 : 56));
  scene.add(createSea());
  scene.add(createTrack());
  const lighting = new Lighting(scene, isMobile ? 1024 : 2048);

  // ---- car --------------------------------------------------------------------
  const car = new Vehicle();
  car.resetToTrack(SPAWN_U);
  const model = createCarModel();
  scene.add(model.root);
  const chase = new ChaseCamera(camera);
  const input = new KeyboardInput();
  const timer = new LapTimer(safeStorage());
  const hud = new Hud(container);

  // Interpolation state.
  const prevPos = car.pos.clone();
  const prevQuat = car.getQuaternion(new Quaternion());
  const curQuat = prevQuat.clone();
  const renderPos = new Vector3();
  const renderQuat = new Quaternion();
  const dir = new Vector3();
  let lastOdometer = 0;

  chase.snap(car, car.pos);

  // ---- loop -------------------------------------------------------------------
  const clock = new Timer();
  clock.connect(document); // ignores time spent in a hidden tab
  let accumulator = 0;
  let frames = 0, fpsTime = 0, fps = 0;
  let raf = 0;

  function physicsStep(): void {
    prevPos.copy(car.pos);
    prevQuat.copy(curQuat);

    const drive = useAutopilot ? autopilot(car) : input.state;
    car.step(PHYSICS_DT, drive);
    car.getQuaternion(curQuat);

    dir.copy(car.pos).normalize();
    const events = timer.update(PHYSICS_DT, uvFromDir(dir).u, lateralOffset(dir));
    if (events.length) hud.onLapEvents(events, timer);
  }

  function resetCar(): void {
    dir.copy(car.pos).normalize();
    car.resetToTrack(uvFromDir(dir).u);
    car.getQuaternion(curQuat);
    prevPos.copy(car.pos);
    prevQuat.copy(curQuat);
    timer.invalidate();
    chase.snap(car, car.pos);
    hud.toast('Back on track');
  }

  function frame(time?: number): void {
    raf = requestAnimationFrame(frame);
    clock.update(time);
    const dt = Math.min(clock.getDelta(), 0.1);

    input.update(dt);
    if (input.resetRequested) {
      input.resetRequested = false;
      resetCar();
    }
    input.honkRequested = false; // honk arrives with audio in Phase 5

    accumulator += dt;
    let steps = 0;
    while (accumulator >= PHYSICS_DT && steps < MAX_STEPS_PER_FRAME) {
      physicsStep();
      accumulator -= PHYSICS_DT;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) accumulator = 0;

    // Interpolate the car between the last two physics states.
    const alpha = accumulator / PHYSICS_DT;
    renderPos.lerpVectors(prevPos, car.pos, alpha);
    renderQuat.slerpQuaternions(prevQuat, curQuat, alpha);
    model.root.position.copy(renderPos);
    model.root.quaternion.copy(renderQuat);

    // Wheels: spin by distance travelled, steer the fronts, bounce with suspension.
    const spin = (car.odometer - lastOdometer) / model.wheelRadius;
    lastOdometer = car.odometer;
    for (const w of model.wheels) w.rotation.x -= spin;
    model.steer[0].rotation.y = model.steer[1].rotation.y = -car.steerAngle;
    model.hubs.forEach((h, i) => (h.position.y = -0.04 + (car.compression[i] ?? 0) * 0.6));

    chase.update(dt, car, renderPos);
    lighting.update(dt, renderPos, chase.up);
    if (overview !== null) {
      // ?overview=<azimuth>,<elevation> in radians
      const [az = 0, el = 0.35] = overview.split(',').map(Number);
      camera.position.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(200);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      lighting.update(1, camera.position.clone().setLength(60), camera.position.clone().normalize());
    }

    const boostLevel = car.boostTime > 0 ? 1 : Math.min(1, car.driftCharge / 2.5);
    hud.update(dt, timer, car.speed, boostLevel);

    renderer.render(scene, camera);

    if (debug) {
      frames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        fps = frames / fpsTime;
        frames = 0;
        fpsTime = 0;
        dir.copy(car.pos).normalize();
        const { u } = uvFromDir(dir);
        hud.setDebug(
          `${fps.toFixed(0)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris\n` +
          `u ${u.toFixed(3)} · lat ${lateralOffset(dir).toFixed(2)} · ${car.grounded ? 'ground' : 'air'}${car.onKerb ? ' · kerb' : ''}${car.drifting ? ' · drift' : ''}`,
        );
      }
    }
  }

  // ---- resize & visibility ------------------------------------------------------
  const onResize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const onVisibility = () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else {
      raf = requestAnimationFrame(frame);
    }
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      clock.dispose();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      input.dispose();
      scene.traverse((o) => {
        const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      hud.root.remove();
    },
  };
}

function safeStorage(): Storage | null {
  try {
    const k = '__ogp_test';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return null;
  }
}
