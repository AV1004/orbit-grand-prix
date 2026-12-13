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
import { gsap } from 'gsap';
import {
  ACESFilmicToneMapping,
  Color,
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
import { TouchControls } from '../car/touch.ts';
import { createCarModel } from '../car/model.ts';
import { type DriveInput, Vehicle } from '../car/vehicle.ts';
import { Hud } from '../ui/hud.ts';
import { detectTier, qualityFor } from '../utils/quality.ts';
import { LapTimer } from './lapTimer.ts';
import { Lighting } from './lighting.ts';
import { loadModels } from './assets.ts';
import { createPlanet } from './planet.ts';
import { Post } from './post.ts';
import { createProps } from './props.ts';
import { Sky } from './sky.ts';
import { createStructures } from './structures.ts';
import { lateralOffset, uvFromDir } from './track.ts';
import { createTrack } from './trackMesh.ts';
import { createWater } from './water.ts';

const PHYSICS_DT = 1 / 120;
const AUTOPILOT_RESUME = 8; // seconds of no input before the autopilot drives again
const MAX_STEPS_PER_FRAME = 8; // after a long stall, don't try to catch up forever
const SPAWN_U = -0.06; // just behind the start line: first crossing starts lap 1

export interface World {
  dispose(): void;
}

export async function startWorld(container: HTMLElement): Promise<World> {
  // Models first (Phase 5 turns this into the full loading screen).
  const loading = document.createElement('p');
  loading.className = 'loading';
  loading.setAttribute('role', 'status');
  loading.textContent = 'Warming up tyres… 0%';
  container.appendChild(loading);
  const models = await loadModels((p) => (loading.textContent = `Warming up tyres… ${Math.round(p * 100)}%`));
  loading.remove();

  const params = new URLSearchParams(location.search);
  const debug = params.has('debug');
  /**
   * Autopilot is ON by default: the car tours the circuit by itself. Any
   * drive key takes over; after AUTOPILOT_RESUME seconds without input the
   * autopilot takes back the wheel. ?manual starts with it off.
   */
  let autopilotOn = !params.has('manual');
  let idleTime = 0;
  /** Debug: look at the whole planet from space (Phase 5 turns this into the intro). */
  const overview = params.get('overview');
  const isMobile = matchMedia('(pointer: coarse)').matches;

  const quality = qualityFor(detectTier());
  /** An explicit ?quality= means "I chose this": the FPS watchdog stays out of the way. */
  const watchdog = !params.has('quality');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- renderer ---------------------------------------------------------------
  const renderer = new WebGLRenderer({
    antialias: !quality.post && window.devicePixelRatio < 2,
    powerPreference: 'high-performance',
  });
  let pixelRatio = Math.min(window.devicePixelRatio, quality.maxPixelRatio, isMobile ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  Lighting.configure(renderer, quality.softShadows);
  renderer.domElement.className = 'world-canvas';
  container.appendChild(renderer.domElement);

  // ---- scene ------------------------------------------------------------------
  const scene = new Scene();
  const camera = new PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 2500);
  const sky = new Sky(pixelRatio, models.part('satellite'));
  scene.add(sky.group);
  scene.add(createPlanet(quality.planetDetail));
  const water = createWater();
  scene.add(water.mesh);
  scene.add(createTrack());
  scene.add(createProps(quality, models));
  const structures = createStructures(models);
  scene.add(structures.group);
  const lighting = new Lighting(scene, quality.shadowMapSize);
  const post = quality.post ? new Post(renderer, scene, camera, quality.msaa) : null;

  // ---- car --------------------------------------------------------------------
  const car = new Vehicle();
  car.resetToTrack(SPAWN_U);
  const model = createCarModel(models);
  scene.add(model.root);
  const chase = new ChaseCamera(camera);
  const input = new KeyboardInput();
  const timer = new LapTimer(safeStorage());
  const hud = new Hud(container);
  const touch = isMobile || params.has('touch') ? new TouchControls(container) : null;
  hud.setTouchMode(touch !== null);
  /** Keyboard and touch combined (a laptop with a touch screen can use both). */
  const manual: DriveInput = { throttle: 0, brake: 0, steer: 0, drift: false };
  const mergeInput = () => {
    const k = input.state, t = touch?.state;
    manual.throttle = Math.max(k.throttle, t?.throttle ?? 0);
    manual.brake = Math.max(k.brake, t?.brake ?? 0);
    manual.steer = t && Math.abs(t.steer) > Math.abs(k.steer) ? t.steer : k.steer;
    manual.drift = k.drift || !!t?.drift;
  };

  // Interpolation state.
  const prevPos = car.pos.clone();
  const prevQuat = car.getQuaternion(new Quaternion());
  const curQuat = prevQuat.clone();
  const renderPos = new Vector3();
  const renderQuat = new Quaternion();
  const dir = new Vector3();
  let lastOdometer = 0;

  chase.snap(car, car.pos);

  // ---- golden hour ⇄ night ---------------------------------------------------------
  const tod = { n: 0 };
  let nightTarget = params.has('night') || readFlag('ogp.night');
  const applyNight = (n: number) => {
    lighting.setNight(n);
    sky.setNight(n);
    structures.setGlow(n);
    post?.setNight(n);
    const wu = water.material.uniforms;
    wu.uShallow!.value.set('#4fe0cf').lerp(NIGHT_SHALLOW, n);
    wu.uDeep!.value.set('#1d6aa8').lerp(NIGHT_DEEP, n);
  };
  tod.n = nightTarget ? 1 : 0;
  applyNight(tod.n);
  hud.setNightMode(nightTarget);
  let todTween: gsap.core.Tween | null = null;
  const toggleNight = () => {
    nightTarget = !nightTarget;
    writeFlag('ogp.night', nightTarget);
    hud.setNightMode(nightTarget);
    todTween?.kill();
    todTween = gsap.to(tod, {
      n: nightTarget ? 1 : 0,
      duration: reducedMotion ? 0.01 : 2.2,
      ease: 'sine.inOut',
      onUpdate: () => applyNight(tod.n),
    });
  };
  hud.onNightToggle = toggleNight;

  function setAutopilot(on: boolean): void {
    autopilotOn = on;
    idleTime = 0;
    hud.setAutopilot(on);
  }
  hud.setAutopilot(autopilotOn);
  hud.onAutopilotToggle = () => setAutopilot(!autopilotOn);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyN' && !e.repeat && !(e.target instanceof HTMLInputElement)) toggleNight();
  };
  window.addEventListener('keydown', onKey);

  // ---- loop -------------------------------------------------------------------
  const clock = new Timer();
  clock.connect(document); // ignores time spent in a hidden tab
  let accumulator = 0;
  let frames = 0, fpsTime = 0, fps = 0;
  let raf = 0;
  let elapsed = 0;
  // FPS watchdog: after a warm-up, step down if the device can't keep up.
  let wdFrames = 0, wdTime = 0;

  function physicsStep(): void {
    prevPos.copy(car.pos);
    prevQuat.copy(curQuat);

    const drive = autopilotOn ? autopilot(car) : manual;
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

    mergeInput();
    const st = manual;
    const held = st.throttle > 0 || st.brake > 0 || Math.abs(st.steer) > 0.01 || st.drift || !!touch?.active;
    if (input.driveKeyPressed || touch?.engaged) {
      input.driveKeyPressed = false;
      if (touch) touch.engaged = false;
      idleTime = 0;
      if (autopilotOn) setAutopilot(false);
    } else if (held) {
      idleTime = 0;
    } else if (!autopilotOn && !params.has('manual')) {
      idleTime += dt;
      if (idleTime > AUTOPILOT_RESUME) setAutopilot(true);
    }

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
    let skyUp = chase.up;
    if (overview !== null) {
      // ?overview=<azimuth>,<elevation>[,distance] in radians
      const [az = 0, el = 0.35, dist = 200] = overview.split(',').map(Number);
      camera.position.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(dist);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      skyUp = camera.position.clone().normalize();
      // Light the side we're looking at, from the upper left.
      const side = new Vector3(-1, 0.6, 0).applyQuaternion(camera.quaternion).normalize();
      lighting.update(1, camera.position.clone().setLength(60), skyUp.clone().lerp(side, 0.8).normalize());
    }

    elapsed += dt;
    sky.update(elapsed, camera, skyUp, lighting.sunDir);
    const wu = water.material.uniforms;
    wu.uTime!.value = elapsed;
    wu.uSunDir!.value.copy(lighting.sunDir);
    wu.uSunColor!.value.copy(lighting.sun.color).multiplyScalar(lighting.sun.intensity * 0.32);
    wu.uAmbient!.value.copy(lighting.hemi.color).multiplyScalar(lighting.hemi.intensity * 0.5);
    wu.uSky!.value.copy(sky.horizon);
    structures.update(elapsed);

    const boostLevel = car.boostTime > 0 ? 1 : Math.min(1, car.driftCharge / 2.5);
    hud.update(dt, timer, car.speed, boostLevel);

    if (post?.enabled) post.render(dt);
    else renderer.render(scene, camera);

    if (watchdog && elapsed > 4) {
      wdFrames++;
      wdTime += dt;
      if (wdTime >= 2.5) {
        const avg = wdFrames / wdTime;
        wdFrames = 0;
        wdTime = 0;
        if (avg < 40 && post?.enabled) post.disable();
        else if (avg < 28 && pixelRatio > 1) {
          pixelRatio = 1;
          renderer.setPixelRatio(1);
          sky.setPixelRatio(1);
          onResize();
        }
      }
    }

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
          `${quality.tier}${post?.enabled ? '+post' : ''} · ${fps.toFixed(0)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris\n` +
          `u ${u.toFixed(3)} · lat ${lateralOffset(dir).toFixed(2)} · ${car.grounded ? 'ground' : 'air'}${car.onKerb ? ' · kerb' : ''}${car.drifting ? ' · drift' : ''}`,
        );
      }
    }
  }

  // ---- resize & visibility ------------------------------------------------------
  function onResize(): void {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    post?.setSize(w, h);
    camera.aspect = w / h;
    // Portrait phones: widen the vertical FOV so the horizontal view stays usable.
    chase.baseFov = w < h ? 62 + Math.min(20, (h / w - 1) * 24) : 62;
    camera.updateProjectionMatrix();
  }
  const onVisibility = () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else {
      raf = requestAnimationFrame(frame);
    }
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  onResize();
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      clock.dispose();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      input.dispose();
      touch?.dispose();
      todTween?.kill();
      window.removeEventListener('keydown', onKey);
      post?.dispose();
      type Disposable = { dispose(): void };
      type Mat = Disposable & { map?: Disposable | null };
      scene.traverse((o) => {
        const m = o as { geometry?: Disposable; material?: Mat | Mat[] };
        m.geometry?.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
          mat.map?.dispose();
          mat.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      hud.root.remove();
    },
  };
}

const NIGHT_SHALLOW = new Color('#2f8f9a');
const NIGHT_DEEP = new Color('#0f2d5a');

function readFlag(key: string): boolean {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}

function writeFlag(key: string, on: boolean): void {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* storage blocked */ }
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
