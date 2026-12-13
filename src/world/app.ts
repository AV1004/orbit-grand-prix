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
import { Audio } from '../audio/audio.ts';
import { Hud } from '../ui/hud.ts';
import { Loader } from '../ui/loader.ts';
import { Labels } from '../ui/labels.ts';
import { Panel } from '../ui/panel.ts';
import { SECTIONS, type SectionId, setAssetBase } from '../ui/sections.ts';
import { detectTier, qualityFor } from '../utils/quality.ts';
import { formatLapTime, LapTimer } from './lapTimer.ts';
import { CarEffects } from './effects.ts';
import { createDelights } from './delights.ts';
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
import { RocketLaunch } from './launch.ts';
import { createZones, type Moon } from './zones.ts';

const PHYSICS_DT = 1 / 120;
const AUTOPILOT_RESUME = 8; // seconds of no input before the autopilot drives again
const MAX_STEPS_PER_FRAME = 8; // after a long stall, don't try to catch up forever
const SPAWN_U = -0.06; // just behind the start line: first crossing starts lap 1

export interface World {
  dispose(): void;
  openSection(id: SectionId): void;
}

export interface WorldOptions {
  /** The visitor pressed "Recruiter mode". */
  onRecruiterMode?: () => void;
  /** The device can't keep up even at the lowest settings. */
  onSlow?: () => void;
}

export async function startWorld(container: HTMLElement, opts: WorldOptions = {}): Promise<World> {
  setAssetBase(import.meta.env.BASE_URL);
  const audio = new Audio(import.meta.env.BASE_URL);
  const loader = new Loader(container, audio.enabled);
  loader.onRecruiter = () => opts.onRecruiterMode?.();
  container.classList.add('pre-start');
  const models = await loadModels((p) => loader.progress(p * 0.85));
  loader.progress(0.9, 'Building the planet…');
  await new Promise((r) => setTimeout(r, 30)); // let the bar paint before the heavy build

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
  renderer.domElement.setAttribute('aria-hidden', 'true'); // everything interactive is real HTML on top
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
  const zones = createZones();
  scene.add(zones.group);
  const launch = new RocketLaunch(structures.rocket);
  const effects = new CarEffects(pixelRatio);
  scene.add(effects.group);
  const delights = createDelights();
  scene.add(delights.group);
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
    zones.setNight(n);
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

  // ---- sections: panels, labels, camera fly-to ------------------------------------
  const panel = new Panel(container);
  const labels = new Labels(container);
  container.insertBefore(labels.root, hud.root); // labels sit under the HUD panels
  /** While a panel is open the car rolls to a stop and the controls are ignored. */
  let paused = false;
  const insideZone = new Set<SectionId>();

  /**
   * Camera fly-to: `k` blends from the chase camera (0) to a fixed view (1).
   * The path goes over the planet (slerp of the direction + a lift), never
   * through it. `follow` re-aims the view every frame (moons, the rocket).
   */
  const fly = { k: 0, eye: new Vector3(), look: new Vector3(), up: new Vector3(0, 1, 0), follow: null as null | (() => void) };
  let flyTween: gsap.core.Tween | null = null;
  /** A helper camera: lookAt on a camera points −Z at the target, like the real one. */
  const aim = new PerspectiveCamera();
  const _from = new Vector3(), _to = new Vector3(), _look = new Vector3(), _right = new Vector3(), _q = new Quaternion(), _q0 = new Quaternion();
  const flyTo = (eye: Vector3, look: Vector3, follow: null | (() => void) = null) => {
    fly.eye.copy(eye);
    fly.look.copy(look);
    fly.up.copy(look).normalize();
    fly.follow = follow;
    flyTween?.kill();
    flyTween = gsap.to(fly, { k: 1, duration: reducedMotion ? 0 : 1.8, ease: 'power2.inOut' });
  };
  const flyBack = () => {
    flyTween?.kill();
    flyTween = gsap.to(fly, { k: 0, duration: reducedMotion ? 0 : 1.3, ease: 'power2.inOut', onComplete: () => (fly.follow = null) });
  };

  const moonView = (m: Moon) => () => {
    // Stand off from the moon on the planet side, a little above its orbit plane.
    fly.look.copy(m.pos);
    fly.eye.copy(m.pos).multiplyScalar(1 - 16 / m.pos.length()).addScaledVector(m.orbit.axis, 4);
    fly.up.copy(m.pos).normalize();
  };

  function openSection(id: SectionId, o: { fly?: boolean; scrollTo?: string; moon?: Moon } = {}): void {
    const zone = zones.zones.find((z) => z.id === id)!;
    if (o.moon) flyTo(o.moon.pos, o.moon.pos, moonView(o.moon));
    else if (o.fly) flyTo(zone.eye, zone.look);
    paused = true;
    input.enabled = false;
    labels.enabled = false;
    hud.setMenuOpen(false);
    audio.click();
    container.classList.add('panel-open');
    panel.open(id, { scrollTo: o.scrollTo });
  }
  panel.onClose = () => {
    audio.click();
    paused = false;
    input.enabled = true;
    labels.enabled = true;
    container.classList.remove('panel-open');
    if (fly.k > 0 && !launch.running) flyBack();
  };
  panel.onLaunch = () => {
    const pad = zones.zones.find((z) => z.id === 'contact')!;
    fly.eye.copy(pad.eye);
    flyTo(pad.eye, launch.worldPos, () => fly.look.copy(launch.worldPos));
    paused = true;
    labels.enabled = false;
    hud.toast('3… 2… 1… Liftoff!', 3);
    launch.start();
    audio.rocket(true);
  };
  launch.onLanded = () => {
    audio.rocket(false);
    paused = false;
    labels.enabled = true;
    flyBack();
    hud.toast('Touchdown! Ping me anytime 👋', 3);
  };

  for (const z of zones.zones) {
    const meta = SECTIONS.find((s) => s.id === z.id)!;
    labels.add({
      key: z.id,
      text: meta.label,
      sub: meta.place,
      className: `label-zone label-${z.id}`,
      at: z.labelAt,
      maxDistance: z.id === 'skills' || z.id === 'contact' ? 110 : 75,
      onClick: () => openSection(z.id, { fly: true }),
    });
  }
  for (const m of zones.moons) {
    labels.add({
      key: m.project.id,
      text: m.project.title,
      sub: m.project.industry ?? 'Project',
      className: 'label-moon',
      at: m.pos,
      maxDistance: 150,
      onClick: () => openSection('projects', { scrollTo: `project-${m.project.id}`, moon: m }),
    });
  }
  labels.add({
    key: 'station',
    text: 'Ring station',
    sub: 'Try docking',
    className: 'label-moon',
    at: delights.station.pos,
    maxDistance: 260,
    onClick: () => {
      if (delights.station.docking || panel.isOpen) return;
      audio.click();
      paused = true;
      labels.enabled = false;
      flyTo(delights.station.pos, delights.station.pos, () => {
        const st = delights.station;
        // Watch from the side of the station, a little ahead of the shuttle.
        fly.look.copy(st.pos).addScaledVector(st.axis, 8);
        fly.eye.copy(st.pos).addScaledVector(st.axis, 26).addScaledVector(fly.up.copy(st.pos).normalize(), 12);
      });
      hud.toast('Matching the spin…', 3);
      delights.station.dock();
    },
  });
  delights.station.onDocked = () => {
    hud.toast('Docked. Smooth flying! 🛰️', 2.5);
    paused = false;
    labels.enabled = true;
    flyBack();
  };
  labels.add({
    key: 'arcade',
    text: 'Arcade',
    sub: 'High score',
    className: 'label-moon',
    at: delights.arcade.labelAt,
    maxDistance: 45,
    onClick: () => {
      audio.click();
      hud.toast(timer.bestLap !== null ? `High score: ${formatLapTime(timer.bestLap)}. Take the wheel and beat it!` : 'No high score yet. Take the wheel and set one!', 3.5);
    },
  });
  hud.onMenu = (id) => openSection(id, { fly: true });
  hud.onRecruiter = () => opts.onRecruiterMode?.();
  hud.onSoundToggle = () => {
    void audio.setEnabled(!audio.enabled);
    hud.setSound(audio.enabled);
    hud.toast(audio.enabled ? 'Sound on' : 'Sound off', 1.2);
  };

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

    const drive = paused
      ? { throttle: 0, brake: car.forwardSpeed > 0.3 ? 1 : 0, steer: 0, drift: false }
      : autopilotOn ? autopilot(car) : manual;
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
    if (input.honkRequested) {
      input.honkRequested = false;
      audio.honk();
    }

    mergeInput();
    if (paused) { input.driveKeyPressed = false; if (touch) touch.engaged = false; }
    const st = paused ? { throttle: 0, brake: 0, steer: 0, drift: false } : manual;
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
    let skyUp = chase.up;
    if (fly.k > 0.0001) {
      fly.follow?.();
      const k = fly.k;
      // Position: slerp the direction around the planet, lerp the radius, lift mid-way.
      _from.copy(camera.position);
      const r0 = _from.length(), r1 = fly.eye.length();
      const ang = _from.angleTo(fly.eye);
      _to.copy(_from).normalize();
      _q0.setFromUnitVectors(_to, _to.clone().copy(fly.eye).normalize());
      _q.identity().slerp(_q0, k);
      camera.position.copy(_to.applyQuaternion(_q)).multiplyScalar(r0 + (r1 - r0) * k + Math.sin(Math.PI * k) * ang * 40);
      // Orientation: blend the chase view into a look-at of the target, aimed
      // from the blended position so the target stays centred.
      aim.position.copy(camera.position);
      aim.up.copy(fly.up);
      _look.copy(fly.look);
      if (panel.isOpen && container.clientWidth > 720) {
        // The panel covers the right side: aim right of the target so it sits on the left.
        _right.subVectors(fly.look, camera.position).cross(fly.up).normalize();
        _look.addScaledVector(_right, camera.position.distanceTo(fly.look) * 0.32);
      }
      aim.lookAt(_look);
      camera.quaternion.slerp(aim.quaternion, Math.min(1, k * 1.4));
      skyUp = _from.copy(camera.position).normalize();
    }
    const flyFocus = fly.k > 0.5 && (launch.running || fly.look.lengthSq() > 100);
    const focus = flyFocus ? (launch.running ? launch.worldPos : fly.look) : renderPos;
    lighting.update(dt, focus, flyFocus ? focus.clone().normalize() : chase.up);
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
    launch.update(dt, elapsed);
    delights.update(dt, elapsed);
    effects.update(dt, elapsed, car, !paused && !autopilotOn && manual.brake > 0 && car.forwardSpeed > 4);
    delights.arcade.setBest(formatLapTime(timer.bestLap));
    zones.update(elapsed, panel.current);
    labels.update(camera, container.clientWidth, container.clientHeight);

    // Drive into a ring → open its panel (once per visit to the ring).
    if (!panel.isOpen && !launch.running) {
      for (const z of zones.zones) {
        const inside = renderPos.distanceTo(z.center) < z.trigger;
        if (inside && !insideZone.has(z.id)) openSection(z.id);
        if (inside) insideZone.add(z.id);
        else insideZone.delete(z.id);
      }
    }

    audio.update(car.speed, paused || autopilotOn ? 0.5 : manual.throttle, paused);
    const boostLevel = car.boostTime > 0 ? 1 : Math.min(1, car.driftCharge / 2.5);
    hud.update(dt, timer, car.speed, boostLevel);

    if (post?.enabled) post.render(dt);
    else renderer.render(scene, camera);

    if (watchdog && started && elapsed - startedAt > 4) {
      wdFrames++;
      wdTime += dt;
      if (wdTime >= 2.5) {
        const avg = wdFrames / wdTime;
        wdFrames = 0;
        wdTime = 0;
        if (avg < 40 && post?.enabled) post.disable();
        else if (avg < 18 && pixelRatio <= 1 && elapsed - startedAt > 12) opts.onSlow?.();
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

  // ---- intro: wait in deep space for Start, then swoop down to the car ------------------
  input.enabled = false;
  labels.enabled = false;
  let started = false, startedAt = 0;
  const spaceEye = () => {
    // Behind and above the car, far out in space, looking at the planet.
    dir.copy(car.pos).normalize();
    return dir.clone().multiplyScalar(240).addScaledVector(car.fwd, -120);
  };
  fly.k = 1;
  fly.eye.copy(spaceEye());
  fly.look.set(0, 0, 0);
  fly.up.copy(car.fwd);
  renderer.compile(scene, camera);
  loader.ready();
  loader.onStart = (sound) => {
    started = true;
    startedAt = elapsed;
    void audio.setEnabled(sound);
    hud.setSound(sound);
    loader.hide(reducedMotion);
    container.classList.remove('pre-start');
    input.enabled = true;
    flyTween?.kill();
    flyTween = gsap.to(fly, {
      k: 0,
      duration: reducedMotion ? 0 : 4.2,
      ease: 'power2.inOut',
      onComplete: () => {
        labels.enabled = true;
        // Deep link: /#projects opens that section once we've landed.
        const hash = location.hash.slice(1) as SectionId;
        if (SECTIONS.some((x) => x.id === hash)) openSection(hash, { fly: true });
      },
    });
  };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      clock.dispose();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      input.dispose();
      flyTween?.kill();
      panel.root.remove();
      labels.dispose();
      audio.dispose();
      loader.root.remove();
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
    openSection: (id) => openSection(id, { fly: true }),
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
