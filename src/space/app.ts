/**
 * valay.orbit: the 3D solar-system portfolio.
 *
 * boot.ts lazy-imports this module (three.js never loads in 2D mode).
 * Loading → Launch → the ship flies in from beyond Neptune → the whole system.
 * Tap a body: the ship flies a smooth spline to it (src/space/flight.ts) with
 * a spring chase camera (src/space/camera.ts), then parks in orbit while the
 * camera settles into that planet's moving frame.
 *
 * Modes
 *   loading  slow drift behind the loader
 *   flight   ship on a Flight; camera frame = the ship
 *   system   the overview; camera frame = the Sun
 *   planet   parked at a body; camera frame = that body (it holds still on screen)
 */
import * as THREE from 'three';
import { BODIES, bodyDef, type BodyKey } from './bodies.ts';
import { buildSystem, type Body, type System } from './system.ts';
import { buildSky } from './sky.ts';
import { buildShip } from './ship.ts';
import { Flight, ParkingOrbit } from './flight.ts';
import { CameraDirector } from './camera.ts';
import { damp, smootherstep } from './springs.ts';
import { DebugOverlay } from './debug.ts';
import { Input } from './input.ts';
import { sunView } from './materials.ts';
import { Loader } from '../ui/loader.ts';
import { Corner } from '../ui/corner.ts';
import { Mirror } from '../ui/mirror.ts';
import { makeText, onUITheme, palette, setFontBase, setUITheme, syncText, font } from '../ui/card3d.ts';
import { Audio } from '../audio/audio.ts';
import { prefs, SPEEDS, SPEED_FACTOR, type Speed, type Theme } from '../utils/prefs.ts';
import { detectTier, qualityFor } from '../utils/quality.ts';
import { profile } from '../content/portfolio.ts';
import { preloadFont } from 'troika-three-text';

export interface WorldOptions { onRecruiterMode(): void; onSlow(): void }

const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
/** Orbit speed multiplier while the ship is flying. */
const FLIGHT_ORBIT_SCALE = 0.15;
const HOME_PARK = 9.5;

/** Where a flight ends: a body, or null for the whole-system overview. */
type Dest = BodyKey | null;

export async function startWorld(container: HTMLElement, opts: WorldOptions): Promise<{ dispose(): void }> {
  const base = import.meta.env.BASE_URL;
  setFontBase(base);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const debugOn = params.has('debug');
  const quality = qualityFor(detectTier());
  const audio = new Audio(base);

  // ---- loader -------------------------------------------------------------------
  const loader = new Loader(container, audio.enabled);
  loader.onRecruiter = () => opts.onRecruiterMode();

  // ---- renderer & scenes --------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: quality.tier !== 'low', powerPreference: 'high-performance' });
  let pixelRatio = Math.min(devicePixelRatio, quality.maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'space';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const ui = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 4000);
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0x8899bb, 0.07));
  scene.add(new THREE.PointLight(0xfff4e0, 3.3, 0, 0));

  // ---- post-processing (bloom on the Sun and engines) ------------------------------
  let composer: { render(dt?: number): void; setSize(w: number, h: number): void; dispose(): void } | null = null;
  async function setupPost(): Promise<void> {
    if (!quality.post) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
    const P = await import('postprocessing');
    const c = new P.EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: quality.msaa });
    c.addPass(new P.RenderPass(scene, camera));
    c.addPass(new P.EffectPass(camera,
      new P.BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.82, luminanceSmoothing: 0.2, intensity: 1.15, radius: 0.7 }),
      new P.ToneMappingEffect({ mode: P.ToneMappingMode.ACES_FILMIC })));
    composer = c;
    renderer.toneMapping = THREE.NoToneMapping;
  }

  // ---- load everything -----------------------------------------------------------
  let sys: System;
  {
    let pTex = 0, pFont = 0;
    const report = () => loader.progress(pTex * 0.8 + pFont * 0.2);
    const fontsP = Promise.all(([400, 500, 600] as const).map((w) => new Promise<void>((res) => preloadFont({ font: font(w) }, () => { pFont += 1 / 3; report(); res(); }))));
    const [s] = await Promise.all([buildSystem(base, quality, (p) => { pTex = p; report(); }), fontsP, setupPost()]);
    sys = s;
  }
  scene.add(sys.root);
  const sky = buildSky(quality.tier === 'low' ? 3500 : 7000);
  scene.add(sky.root);
  const ship = buildShip() as ReturnType<typeof buildShip> & { trail: THREE.Line };
  scene.add(ship.group, ship.trail);

  // ---- state ---------------------------------------------------------------------
  const cam = new CameraDirector(camera);
  let W = 1, H = 1;
  let theme: Theme = prefs.theme();
  let speed: Speed = prefs.speed(reducedMotion);
  let mode: 'loading' | 'flight' | 'system' | 'planet' = 'loading';
  /** The body (or overview) we are at, or flying to. */
  let dest: Dest = null;
  let kbHighlight: BodyKey | null = null;
  let flight: Flight | null = null;
  let park: ParkingOrbit | null = null;
  let sizeFrom = 1, sizeTo = 1, parkSize = 1;
  let flightDone: (() => void) | null = null;
  let speedScale = 1;
  const speedScaleVel = { v: 0 };
  let time = 0;
  let paused = false; // test hook: frames render but do not advance
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();

  // overview camera (Sun frame): spherical angles, eased by the springs
  const home = { theta: 0.62, phi: 1.12, dist: 128 };
  // planet camera: drag offsets around the default shot
  const look = { yaw: 0, pitch: 0, zoom: 1 };

  // ---- the name, very faint above the Sun (overview only) ------------------------
  const title = new THREE.Group();
  const titleName = makeText(profile.name, { size: 2.1, weight: 500, anchorX: 'center', anchorY: 'bottom', letterSpacing: 0.02 });
  const titleRole = makeText(profile.role.toUpperCase(), { size: 0.72, weight: 500, tone: 'mute', anchorX: 'center', anchorY: 'top', letterSpacing: 0.24 });
  titleName.position.y = 0.15; titleRole.position.y = -0.25;
  title.add(titleName, titleRole);
  ui.add(title);
  await Promise.all([syncText(titleName), syncText(titleRole)]);
  let titleFade = 0;
  const unTitleTheme = onUITheme(() => { titleName.color = palette().ink; titleRole.color = palette().mute; });

  // ---- geometry helpers ------------------------------------------------------------
  /** Radius the shot frames: the body plus its rings. */
  const effR = (k: BodyKey): number => {
    const d = bodyDef(k);
    if (k === 'belt') return 2.6;
    if (k === 'sun') return d.r * 1.1;
    return d.r * (d.ring ? d.ring.outer * 0.8 : 1);
  };
  const parkRadius = (k: Dest): number => {
    if (!k || k === 'sun') return HOME_PARK;
    if (k === 'belt') return 3.2;
    const d = bodyDef(k);
    return d.ring ? d.r * d.ring.outer * 1.12 : Math.max(d.r * 1.8, d.r + 0.8);
  };
  const shipSize = (k: Dest): number => THREE.MathUtils.clamp(parkRadius(k) * 0.09, 0.1, 0.86);

  /** Centre of a destination (world). Each call site passes its own vector. */
  function centerOf(k: Dest, out: THREE.Vector3): THREE.Vector3 {
    if (!k || k === 'sun') return out.set(0, 0, 0);
    if (k === 'belt') return sys.beltAnchor.getWorldPosition(out);
    return sys.worldPos(k, out);
  }

  /** Camera distance that makes the body fill a comfortable share of the screen. */
  function focusDist(k: BodyKey): number {
    const t = Math.tan((camera.fov * D2R) / 2);
    const frac = W >= H ? 0.42 : 0.36 * (W / H);
    return effR(k) / (frac * t);
  }
  const homeDist = (): number => (W >= H ? 128 : 215);

  /** The camera offset from a destination's centre (its frame), and where it looks. */
  function shot(k: Dest, outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    outLook.set(0, 0, 0);
    if (!k) { outPos.setFromSphericalCoords(home.dist, home.phi, home.theta); return; }
    let theta: number;
    if (k === 'sun') theta = home.theta;
    else {
      centerOf(k, tmp3);
      theta = Math.atan2(-tmp3.x, -tmp3.z) + (k === 'earth' ? 70 : k === 'belt' ? 20 : 55) * D2R;
    }
    const el = 18 * D2R + look.pitch;
    outPos.setFromSphericalCoords(focusDist(k) * look.zoom, Math.PI / 2 - el, theta + look.yaw);
    // ringed planets: keep at least ~26° above (or below) the ring plane, so the rings read
    const body = sys.bodies.get(k);
    if (body?.def.ring) {
      const n = UP_AXIS.set(0, 1, 0).applyQuaternion(body.tilt.getWorldQuaternion(axisQ));
      const len = outPos.length();
      const d = outPos.normalize().dot(n);
      const minS = Math.sin(26 * D2R);
      if (Math.abs(d) < minS) {
        const sgn = d < 0 ? -1 : 1;
        outPos.addScaledVector(n, -d).normalize().multiplyScalar(Math.cos(26 * D2R)).addScaledVector(n, sgn * minS);
      }
      outPos.normalize().multiplyScalar(len);
    }
  }
  const UP_AXIS = new THREE.Vector3();
  const axisQ = new THREE.Quaternion();

  function resize(): void {
    W = container.clientWidth || innerWidth; H = container.clientHeight || innerHeight;
    renderer.setSize(W, H, false);
    composer?.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    home.dist = THREE.MathUtils.clamp(home.dist, 40, 320);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- flights ---------------------------------------------------------------------
  /** Where the ship should arrive: on its parking circle, on the side it comes from. */
  function arrivalFor(k: Dest, from: THREE.Vector3): { offset: THREE.Vector3; tangent: THREE.Vector3 } {
    const c = centerOf(k, new THREE.Vector3());
    const r = parkRadius(k);
    const off = from.clone().sub(c).setY(0);
    if (off.lengthSq() < 1e-6) off.set(1, 0, 0);
    off.normalize();
    const tangent = new THREE.Vector3().crossVectors(UP, off).normalize();
    // keep moving the same way round as the approach
    if (tangent.dot(c.clone().sub(from)) < 0) tangent.negate();
    off.multiplyScalar(r).addScaledVector(UP, r * 0.12);
    return { offset: off, tangent };
  }

  /** Extra height so a flight passes over the Sun rather than through it. */
  function sunClearance(a: THREE.Vector3, b: THREE.Vector3): number {
    const ab = tmp.subVectors(b, a);
    const t = THREE.MathUtils.clamp(-a.dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    if (t <= 0.02 || t >= 0.98) return 0;
    const dmin = tmp2.copy(a).addScaledVector(ab, t).length();
    const need = bodyDef('sun').r + 7;
    return dmin < need ? (need - dmin) / 0.56 + 4 : 0;
  }

  function startFlight(k: Dest, from: THREE.Vector3, heading: THREE.Vector3, onDone?: () => void): void {
    const centerVec = new THREE.Vector3();
    const center = (): THREE.Vector3 => centerOf(k, centerVec);
    const { offset, tangent } = arrivalFor(k, from);
    const end = center().clone().add(offset);
    flight = new Flight(from, heading, center, offset, tangent, sunClearance(from, end));
    sizeFrom = park ? parkSize : 0.86;
    sizeTo = shipSize(k);
    park = null;
    dest = k;
    flightDone = onDone ?? null;
    if (mode !== 'flight') cam.rebase(flight.pos);
    mode = 'flight';
    cam.smooth = 0.32; cam.lookSmooth = 0.22;
    beginBlend(1.4);
  }

  function settle(k: Dest): void {
    mode = k ? 'planet' : 'system';
    centerOf(k, tmp);
    cam.rebase(tmp);
    cam.smooth = 0.45; cam.lookSmooth = 0.35;
    corner.setBack(k !== null);
    mirror.show(k);
    setBodyGlow();
  }

  function arrive(): void {
    if (!flight) return;
    const f = flight;
    const k = dest;
    const centerVec = new THREE.Vector3();
    const offset = f.arrival(new THREE.Vector3()).sub(centerOf(k, tmp));
    park = new ParkingOrbit(() => centerOf(k, centerVec), offset, f.tangent, 0);
    parkSize = sizeTo;
    flight = null;
    settle(k);
    const done = flightDone; flightDone = null;
    done?.();
  }

  /** Skip the rest of a flight (any tap): a short dip to black, then we are there. */
  let cutting = false;
  function skip(): void {
    if (!flight || cutting) return;
    cutting = true;
    corner.cut(() => {
      cutting = false;
      if (!flight) return;
      flight.finish();
      arrive();
      placeShip(0);
      ship.face(park!.dir);
      aimCamera();
      blend.D = 0;
      cam.snap();
    });
  }

  function go(k: Dest): void {
    if (mode === 'loading') return;
    if (k === dest && mode !== 'flight') return;
    if (mode === 'flight') { flight?.finish(); arrive(); }
    audio.click();
    input.clearHover();
    if (!prefs.hinted()) prefs.setHinted();
    look.yaw = 0; look.pitch = 0; look.zoom = 1;
    if (k === null) home.dist = homeDist();
    if (k === 'belt') {
      // the belt has no centre: park at the nearest point of the belt to the camera
      const local = sys.beltGroup.worldToLocal(camera.position.clone());
      const a = Math.atan2(local.z, local.x), d = bodyDef('belt').d;
      sys.beltAnchor.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    }
    // Sun ↔ overview share the same parking orbit: only the camera moves
    const sameCentre = park && (k === null || k === 'sun') && (dest === null || dest === 'sun');
    if (sameCentre) { dest = k; settle(k); beginBlend(1.6); return; }
    if (reducedMotion) {
      corner.cut(() => {
        const from = park ? park.pos.clone() : camera.position.clone();
        startFlight(k, from, tmp.set(1, 0, 0));
        flight!.finish(); arrive(); placeShip(0); ship.face(park!.dir); aimCamera(); blend.D = 0; cam.snap();
      });
      return;
    }
    audio.whoosh();
    const from = park ? park.pos.clone() : ship.group.position.clone();
    const heading = park ? park.dir.clone() : tmp.set(0, 0, -1).applyQuaternion(ship.group.quaternion).clone();
    startFlight(k, from, heading);
  }
  const goHome = (): void => go(null);

  // ---- ship & camera, every frame -------------------------------------------------
  function placeShip(dt: number): void {
    if (flight) {
      flight.update(dt);
      const s = flight.s;
      ship.pose(flight.pos, flight.dir, 1 - 0.75 * s, THREE.MathUtils.lerp(sizeFrom, sizeTo, s), dt, 7);
      if (flight.done) arrive();
    }
    if (!flight && park) {
      park.update(dt);
      ship.pose(park.pos, park.dir, 0.15, parkSize, dt, 4);
    }
  }

  const want = new THREE.Vector3(), wantLook = new THREE.Vector3();
  /**
   * Shot changes never step the springs' targets: the target eases from where
   * the camera was (held in the new frame) to the new shot over `D` seconds.
   */
  const blend = { from: new THREE.Vector3(), fromLook: new THREE.Vector3(), t: 0, D: 0 };
  function beginBlend(D: number): void {
    blend.from.copy(cam.pos.value);
    blend.fromLook.copy(cam.look.value);
    blend.t = 0; blend.D = D;
  }
  /** Set the springs' targets for the current mode (frame-local). */
  function aimCamera(): void {
    if (mode === 'flight' && flight) {
      const sp = flight.pos;
      const w = THREE.MathUtils.smoothstep(flight.s, 0.55, 1);
      const size = THREE.MathUtils.lerp(sizeFrom, sizeTo, flight.s);
      const back = 1.8 + 2.8 * size, up = 0.4 * back;
      // chase: behind and above the ship, looking ahead and toward the target
      const chase = tmp.copy(flight.dir).multiplyScalar(-back).addScaledVector(UP, up);
      const chaseLook = tmp3.copy(flight.dir).multiplyScalar(10);
      shot(dest, want, wantLook);
      const destC = centerOf(dest, tmp2);
      want.add(destC).sub(sp);       // planet shot, relative to the ship
      wantLook.add(destC).sub(sp);   // its look point, relative to the ship
      // look ahead, turned partly toward the target from the start
      const toT = bA.copy(wantLook).normalize();
      chaseLook.normalize().multiplyScalar(0.5).addScaledVector(toT, 0.5).normalize().multiplyScalar(10);
      blendPose(chase, chaseLook, want, wantLook, w, cam.wantPos, cam.wantLook);
      cam.fov = 40 + 6 * Math.sin(Math.PI * flight.s) * (1 - w);
      return;
    }
    cam.fov = 40;
    if (mode === 'system' || mode === 'planet') {
      shot(dest, cam.wantPos, cam.wantLook);
    }
  }
  const bq0 = new THREE.Quaternion(), bq1 = new THREE.Quaternion(), bA = new THREE.Vector3(), bB = new THREE.Vector3();
  const FWD = new THREE.Vector3(0, 0, 1);
  /**
   * Blend two camera poses (position + look point). The look DIRECTION turns
   * by angle (slerp), so the look point never sweeps past the camera.
   * Outputs may alias the "to" inputs.
   */
  function blendPose(p0: THREE.Vector3, l0: THREE.Vector3, p1: THREE.Vector3, l1: THREE.Vector3, e: number, outP: THREE.Vector3, outL: THREE.Vector3): void {
    bA.subVectors(l0, p0);
    bB.subVectors(l1, p1);
    const d0 = Math.max(6, bA.length()), d1 = Math.max(6, bB.length());
    bq0.setFromUnitVectors(FWD, bA.normalize());
    bq1.setFromUnitVectors(FWD, bB.normalize());
    bq0.slerp(bq1, e);
    outP.lerpVectors(p0, p1, e);
    outL.copy(FWD).applyQuaternion(bq0).multiplyScalar(THREE.MathUtils.lerp(d0, d1, e)).add(outP);
  }
  function applyBlend(dt: number): void {
    if (blend.t >= blend.D) return;
    blend.t = Math.min(blend.D, blend.t + dt);
    blendPose(blend.from, blend.fromLook, cam.wantPos, cam.wantLook, smootherstep(blend.t / blend.D), cam.wantPos, cam.wantLook);
  }

  function frameOrigin(out: THREE.Vector3): THREE.Vector3 {
    if (mode === 'flight' && flight) return out.copy(flight.pos);
    return centerOf(mode === 'planet' ? dest : null, out);
  }

  // ---- picking: screen-space, with generous invisible margins ----------------------
  const ray = new THREE.Raycaster();
  const ndcV = new THREE.Vector3();
  const pickR = new THREE.Vector3();
  function pickBody(ndc: THREE.Vector2): { key: BodyKey } | null {
    const margin = (W < 700 ? 30 : 22); // CSS px around each body
    let best: BodyKey | null = null, bestScore = Infinity;
    const camDir = camera.getWorldDirection(tmp2);
    for (const b of sys.bodies.values()) {
      const k = b.def.key;
      if (k === 'belt') continue;
      if (mode === 'planet' && k === dest) continue;
      const c = centerOf(k, pickR);
      const depth = tmp.subVectors(c, camera.position).dot(camDir);
      if (depth <= 0.1) continue;
      ndcV.copy(c).project(camera);
      const px = (ndcV.x - ndc.x) * W / 2, py = (ndcV.y - ndc.y) * H / 2;
      const d = Math.hypot(px, py);
      const rad = (k === 'sun' ? b.def.r : effR(k)) * (H / 2) / (depth * Math.tan((camera.fov * D2R) / 2));
      if (d > rad + margin) continue;
      const score = d / (rad + margin);
      if (score < bestScore) { bestScore = score; best = k; }
    }
    if (best) return { key: best };
    if (dest !== 'belt') {
      ray.setFromCamera(ndc, camera);
      if (ray.intersectObject(sys.belt, false).length) return { key: 'belt' };
    }
    return null;
  }

  function setBodyGlow(hover: BodyKey | null = null): void {
    for (const b of sys.bodies.values()) {
      const k = b.def.key;
      b.glowTarget = k === hover || k === kbHighlight ? 1 : 0;
    }
  }

  // ---- UI chrome --------------------------------------------------------------------
  const corner = new Corner(container, {
    onBack: () => goHome(),
    onTheme: () => applyTheme(theme === 'real' ? 'holo' : 'real'),
    onSound: () => { void audio.setEnabled(!audio.enabled); corner.setSound(audio.enabled); },
    onSpeed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!; prefs.setSpeed(speed); corner.setSpeed(speed); audio.click(); },
    onRecruiter: () => opts.onRecruiterMode(),
  });
  corner.root.hidden = true;
  corner.setSpeed(speed);
  corner.setSound(audio.enabled);

  const mirror = new Mirror(container, base, {
    onFocusBody: (k) => { kbHighlight = k; setBodyGlow(); },
    onOpen: (k) => go(k),
    onBack: () => goHome(),
  });

  function applyTheme(t: Theme): void {
    theme = t;
    prefs.setTheme(t);
    document.documentElement.dataset.theme = t;
    scene.background = new THREE.Color(t === 'holo' ? 0x000306 : 0x000000);
    setUITheme(t);
    sys.setTheme(t === 'holo');
    sky.setTheme(t === 'holo');
    ship.setTheme(t === 'holo');
    corner.setTheme(t);
  }
  applyTheme(theme);

  // ---- input ---------------------------------------------------------------------
  const settled = (): boolean => mode === 'system' || mode === 'planet';
  const input = new Input(renderer.domElement, {
    hitTest: (ndc) => {
      if (!settled()) return null;
      const hit = pickBody(ndc);
      if (!hit) return null;
      return { onTap: () => go(hit.key), hover: (on: boolean) => { setBodyGlow(on ? hit.key : null); audio.hover(on); }, drag: 'camera', key: hit.key };
    },
    onTapEmpty: () => {},
    onAnyTap: () => {
      if (mode === 'flight') { skip(); return true; }
      return false;
    },
    orbit: (dx, dy) => {
      if (mode === 'system') {
        home.theta -= dx * 0.005;
        home.phi = THREE.MathUtils.clamp(home.phi - dy * 0.004, 0.45, 1.5);
      } else if (mode === 'planet') {
        look.yaw = THREE.MathUtils.clamp(look.yaw - dx * 0.005, -0.5, 0.5);
        look.pitch = THREE.MathUtils.clamp(look.pitch + dy * 0.004, -0.3, 0.3);
      }
    },
    rotate: () => {},
    zoom: (f) => {
      if (mode === 'system') home.dist = THREE.MathUtils.clamp(home.dist * f, 40, 320);
      else if (mode === 'planet') look.zoom = THREE.MathUtils.clamp(look.zoom * f, 0.75, 1.4);
    },
    onInteract: () => {},
  });

  const onKey = (e: KeyboardEvent) => {
    if (mode === 'loading') return;
    const target = e.target as HTMLElement;
    const inMirror = mirror.root.contains(target);
    if (e.key === 'Escape') {
      if (mode === 'flight') { skip(); return; }
      if (dest) { const was = dest; goHome(); if (inMirror) mirror.focusBody(was); }
      return;
    }
    if (inMirror || target.closest('button, a, input')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); mirror.step(kbHighlight ?? dest, 1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); mirror.step(kbHighlight ?? dest, -1); }
  };
  addEventListener('keydown', onKey);

  // ---- frame rate watchdog ------------------------------------------------------------
  let frames = 0, fpsT = 0, lowStreak = 0, stepped = false, watching = false;
  function watchdog(dt: number): void {
    if (!watching || document.hidden) return;
    frames++; fpsT += dt;
    if (fpsT < 4) return;
    const fps = frames / fpsT;
    frames = 0; fpsT = 0;
    if (fps < 24) lowStreak++; else lowStreak = 0;
    if (lowStreak >= 1 && !stepped) {
      stepped = true; lowStreak = 0;
      composer?.dispose(); composer = null;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      pixelRatio = 1; renderer.setPixelRatio(1); resize();
    } else if (stepped && lowStreak >= 2 && fps < 14) {
      watching = false;
      opts.onSlow();
    }
  }

  // ---- per frame ---------------------------------------------------------------------
  const origin = new THREE.Vector3();
  function update(dt: number): void {
    time += dt;
    speedScale = damp(speedScale, mode === 'flight' ? FLIGHT_ORBIT_SCALE : 1, speedScaleVel, 0.45, dt);
    const sp = mode === 'loading' ? 1 : SPEED_FACTOR[speed] * speedScale;
    sys.update(dt, sp, time);
    sky.update(dt, time, reducedMotion);

    if (mode === 'loading') {
      camera.position.set(Math.cos(time * 0.02) * 260, 70, Math.sin(time * 0.02) * 260);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    } else {
      placeShip(dt);
      aimCamera();
      applyBlend(dt);
      cam.update(dt, frameOrigin(origin));
    }
    ship.update(dt, time);

    // the name fades in only at the overview, and stays very faint
    titleFade += ((mode === 'system' ? 1 : 0) - titleFade) * Math.min(1, dt * 2);
    title.visible = titleFade > 0.01;
    if (title.visible) {
      title.position.set(0, bodyDef('sun').r + 5.2, 0);
      title.quaternion.copy(camera.quaternion);
      const s = camera.position.length() / 128;
      title.scale.setScalar(Math.max(0.8, s) * (W < H ? 0.8 : 1));
      titleName.fillOpacity = titleFade * 0.32;
      titleRole.fillOpacity = titleFade * 0.24;
    }
  }

  function render(dt: number): void {
    camera.updateMatrixWorld();
    sunView.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    renderer.autoClear = true;
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(ui, camera);
  }

  const debug = debugOn ? new DebugOverlay(container) : null;
  let raf = 0;
  function frame(): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!paused) update(dt);
    input.frame();
    render(dt);
    watchdog(dt);
    if (debug) {
      const e = cam.error();
      debug.frame(dt, {
        mode, dest: dest ?? 'system',
        flight: flight ? `${flight.t.toFixed(2)} / ${flight.T.toFixed(2)} s  s=${flight.s.toFixed(3)}` : '-',
        spline: flight ? flight.length : 0,
        camErr: e.pos, lookErr: e.look, camVel: e.speed,
        orbitX: speedScale * SPEED_FACTOR[speed],
      });
    }
  }
  frame();

  loader.ready();

  // ---- launch & intro: the ship flies in from beyond Neptune -----------------------
  loader.onStart = (sound) => {
    void audio.setEnabled(sound);
    corner.setSound(sound);
    loader.hide(reducedMotion);
    corner.root.hidden = false;
    home.dist = homeDist();
    const done = () => { watching = true; };
    if (reducedMotion) {
      mode = 'system';
      park = new ParkingOrbit(() => tmp2.set(0, 0, 0), new THREE.Vector3(HOME_PARK, 1, 0), new THREE.Vector3(0, 0, -1), 0.3);
      parkSize = shipSize(null);
      placeShip(0); ship.face(park.dir);
      settle(null); aimCamera(); cam.rebase(origin.set(0, 0, 0)); cam.update(0, origin); cam.snap();
      done();
      return;
    }
    const nep = sys.worldPos('neptune', new THREE.Vector3());
    const out = nep.clone().setY(0).normalize();
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const from = nep.clone().addScaledVector(out, 40).addScaledVector(side, 10).add(new THREE.Vector3(0, 6, 0));
    const heading = new THREE.Vector3().subVectors(nep, from).normalize();
    ship.pose(from, heading, 1, 0.86, 0); ship.face(heading);
    mode = 'loading'; // so startFlight rebases from a clean frame
    cam.origin.copy(from);
    startFlight(null, from, heading, done);
    blend.D = 0;
    aimCamera();
    // start a little behind the chase position, so the first moment settles in
    cam.wantPos.multiplyScalar(1.6);
    cam.snap();
    audio.whoosh();
  };

  const onVis = () => { if (!document.hidden) clock.getDelta(); };
  document.addEventListener('visibilitychange', onVis);

  // ---- test hooks (?debug): deterministic stepping for the smoothness test ----------
  if (debugOn) {
    (window as unknown as { __vo: unknown }).__vo = {
      go: (k: string | null) => go(k as Dest),
      skip,
      state: () => ({ mode, dest, flight: flight ? { t: flight.t, T: flight.T, s: flight.s, length: flight.length } : null }),
      setSpeed: (s: Speed) => { speed = s; corner.setSpeed(s); },
      pause: (p: boolean) => { paused = p; },
      /** Advance n fixed steps without rendering; returns camera, look and ship positions per step. */
      sim: (n: number, dt: number) => {
        const out: number[][] = [];
        const fwd = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
          update(dt);
          camera.getWorldDirection(fwd);
          const p = camera.position, s = ship.group.position;
          out.push([p.x, p.y, p.z, fwd.x, fwd.y, fwd.z, s.x, s.y, s.z, flight ? flight.s : -1, cam.look.value.distanceTo(cam.pos.value), blend.t < blend.D ? blend.t : -1]);
        }
        return out;
      },
    };
  }

  return {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      input.dispose();
      unTitleTheme();
      titleName.dispose(); titleRole.dispose();
      sys.dispose(); sky.dispose(); ship.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      corner.dispose(); mirror.dispose(); loader.root.remove();
      debug?.dispose();
      audio.dispose();
    },
  };
}

export type { Body };
void BODIES;
