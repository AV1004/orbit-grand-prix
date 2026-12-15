/**
 * valay.orbit: the 3D solar-system portfolio.
 *
 * boot.ts lazy-imports this module (three.js never loads in 2D mode).
 * Loading → Launch → intro drift past Neptune → the whole system. Tap a body:
 * the camera rides behind the ship along a curve, the ship parks in orbit and
 * that body's section (src/sections/) builds its 3D content and glass cards.
 */
import * as THREE from 'three';
import { BODIES, ORDER, bodyDef, type BodyKey } from './bodies.ts';
import { buildSystem, type Body, type System } from './system.ts';
import { buildSky } from './sky.ts';
import { buildShip } from './ship.ts';
import { Rig, type Pose } from './rig.ts';
import { Input, type DragTarget } from './input.ts';
import { sunView } from './materials.ts';
import { Loader } from '../ui/loader.ts';
import { Corner } from '../ui/corner.ts';
import { Mirror } from '../ui/mirror.ts';
import { Panel, makeText, onUITheme, palette, setFontBase, setUITheme, syncText, font, type Pickable, type UIEnv } from '../ui/card3d.ts';
import { Audio } from '../audio/audio.ts';
import { prefs, SPEEDS, SPEED_FACTOR, type Speed, type Theme } from '../utils/prefs.ts';
import { detectTier, qualityFor } from '../utils/quality.ts';
import { profile } from '../content/portfolio.ts';
import type { Layout, Section, SectionCtx, SectionFactory } from '../sections/types.ts';
import { preloadFont } from 'troika-three-text';

export interface WorldOptions { onRecruiterMode(): void; onSlow(): void }

const SECTIONS: Record<BodyKey, () => Promise<{ default: SectionFactory }>> = {
  sun: () => import('../sections/sun.ts'),
  mercury: () => import('../sections/mercury.ts'),
  venus: () => import('../sections/venus.ts'),
  earth: () => import('../sections/earth.ts'),
  moon: () => import('../sections/moon.ts'),
  mars: () => import('../sections/mars.ts'),
  belt: () => import('../sections/belt.ts'),
  jupiter: () => import('../sections/jupiter.ts'),
  saturn: () => import('../sections/saturn.ts'),
  uranus: () => import('../sections/uranus.ts'),
  neptune: () => import('../sections/neptune.ts'),
  pluto: () => import('../sections/pluto.ts'),
};

const D2R = Math.PI / 180;

export async function startWorld(container: HTMLElement, opts: WorldOptions): Promise<{ dispose(): void }> {
  const base = import.meta.env.BASE_URL;
  setFontBase(base);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  renderer.localClippingEnabled = true;
  renderer.domElement.className = 'space';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const ui = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 4000);
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0x8899bb, 0.07));
  scene.add(new THREE.PointLight(0xfff4e0, 3.3, 0, 0));
  const stage = new THREE.Group(); scene.add(stage);
  const hud = new THREE.Group(); ui.add(hud);

  // ---- post-processing (bloom on the Sun, engines, city lights) ------------------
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
    const report = () => loader.progress(pTex * 0.8 + pFont * 0.2, 'Calibrating orbits…');
    const fontsP = Promise.all([400, 500, 600].map((w) => new Promise<void>((res) => preloadFont({ font: font(w as 400 | 500 | 600) }, () => { pFont += 1 / 3; report(); res(); }))));
    const [s] = await Promise.all([buildSystem(base, quality, (p) => { pTex = p; report(); }), fontsP, setupPost()]);
    sys = s;
  }
  scene.add(sys.root);
  const sky = buildSky(quality.tier === 'low' ? 3500 : 7000);
  scene.add(sky.root);
  const ship = buildShip() as ReturnType<typeof buildShip> & { trail: THREE.Line };
  scene.add(ship.group, ship.trail);

  // ---- state ---------------------------------------------------------------------
  const rig = new Rig(camera);
  let W = 1, H = 1;
  let theme: Theme = prefs.theme();
  let speed: Speed = prefs.speed(reducedMotion);
  let focused: BodyKey | null = null;
  let section: Section | null = null;
  let sectionKey: BodyKey | null = null;
  let mode: 'loading' | 'intro' | 'home' | 'flying' | 'focus' = 'loading';
  let kbHighlight: BodyKey | null = null;
  const sections = new Map<BodyKey, Section>();
  const pickables = new Map<THREE.Object3D, Pickable>();
  const pivot = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const clock = new THREE.Clock();
  let time = 0;

  // ---- home title: name and role in the corona -----------------------------------
  const title = new THREE.Group();
  const titleName = makeText(profile.name, { size: 2.3, weight: 600, anchorX: 'center', anchorY: 'bottom', letterSpacing: 0.01 });
  const titleRole = makeText(profile.role.toUpperCase(), { size: 0.85, weight: 500, tone: 'mute', anchorX: 'center', anchorY: 'top', letterSpacing: 0.22 });
  titleName.position.y = 0.15; titleRole.position.y = -0.25;
  title.add(titleName, titleRole);
  ui.add(title);
  await Promise.all([syncText(titleName), syncText(titleRole)]);
  let titleFade = 0;
  const unTitleTheme = onUITheme(() => { titleName.color = palette().ink; titleRole.color = palette().mute; });

  // ---- layout ---------------------------------------------------------------------
  const effR = (k: BodyKey): number => {
    const d = bodyDef(k);
    if (k === 'belt') return 2.6;
    if (k === 'sun') return d.r * 1.25;
    return d.r * (d.ring ? 1.55 : 1);
  };
  function focusDist(k: BodyKey): number {
    const landscape = W >= H;
    const f = landscape ? 0.2 : Math.min(0.15, (0.34 * W) / H);
    return effR(k) / (2 * f * Math.tan((camera.fov * D2R) / 2));
  }
  function layout(): Layout {
    const landscape = W >= H * 0.95;
    const ppu = rig.ppu(rig.dist, H);
    const k = focused ?? 'sun';
    const rPx = effR(k) * ppu;
    if (landscape) {
      const cardW = Math.min(460, Math.max(300, W * 0.38));
      const left = W - cardW - 72;
      const planet = { x: -W / 2 + 24 + left / 2, y: 0, r: rPx };
      return { w: W, h: H, landscape, ppu, planet, card: { x: W / 2 - cardW - 40, y: H / 2 - 84, w: cardW, h: H - 132 } };
    }
    const cardW = Math.min(W - 28, 440);
    const planet = { x: 0, y: H / 2 - 70 - rPx, r: rPx };
    const top = planet.y - rPx - 18;
    return { w: W, h: H, landscape, ppu, planet, card: { x: -cardW / 2, y: top, w: cardW, h: top + H / 2 - 16 } };
  }
  const homeDist = () => (W >= H ? 128 : 215);

  function resize(): void {
    W = container.clientWidth || innerWidth; H = container.clientHeight || innerHeight;
    renderer.setSize(W, H, false);
    composer?.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    if (focused && mode === 'focus') {
      const L = layout();
      rig.shift.set(L.planet.x, L.planet.y);
      section?.relayout?.(L);
    } else if (mode === 'home') {
      rig.tDist = THREE.MathUtils.clamp(rig.tDist, 40, 320);
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- picking --------------------------------------------------------------------
  const ray = new THREE.Raycaster();
  const visible = (o: THREE.Object3D | null): boolean => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const isUI = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === ui) return true; return false; };
  const bodyHover = new Map<BodyKey, (on: boolean) => void>();
  for (const b of BODIES) bodyHover.set(b.key, (on) => { const body = sys.bodies.get(b.key)!; body.glowTarget = on ? 1 : b.key === focused ? 0.35 : 0; audio.hover(on); });

  function hitTest(ndc: THREE.Vector2): { onTap?: () => void; hover?: (on: boolean) => void; drag: DragTarget; key?: unknown } | null {
    if (mode === 'loading' || mode === 'intro' || mode === 'flying') return null;
    ray.setFromCamera(ndc, camera);
    const list = [...pickables.values()].filter((p) => visible(p.object));
    // 1. cards & their buttons (drawn on top of everything)
    const uiList = list.filter((p) => isUI(p.object));
    const uiHit = ray.intersectObjects(uiList.map((p) => p.object), false)[0];
    if (uiHit) { const p = pickables.get(uiHit.object)!; return { onTap: p.onTap, hover: p.onHover ?? (() => {}), drag: 'camera', key: uiHit.object }; }
    const panels: THREE.Object3D[] = [];
    hud.traverseVisible((o) => { if (o.userData.panel) panels.push(o); });
    const panelHit = ray.intersectObjects(panels, false)[0];
    if (panelHit) { const pn = panelHit.object.userData.panel as Panel; return { drag: pn.scrollable ? { scroll: pn } : 'camera', key: panelHit.object }; }
    // 2. section props in the world, then bodies
    const worldList = list.filter((p) => !isUI(p.object));
    const bodyHits: THREE.Object3D[] = [];
    for (const b of sys.bodies.values()) if (b.def.key !== 'belt') bodyHits.push(b.hit);
    if (focused !== 'belt') bodyHits.push(sys.belt);
    const hits = ray.intersectObjects([...worldList.map((p) => p.object), ...bodyHits], true);
    for (const h of hits) {
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) {
        const p = pickables.get(o);
        if (p) return { onTap: p.onTap, hover: p.onHover ?? (() => {}), drag: 'content', key: o };
        const k = o.userData.body as BodyKey | undefined;
        if (k) {
          if (k === focused) return { drag: 'content', key: o };
          return {
            onTap: () => openBody(k, k === 'belt' ? h.point : undefined),
            hover: bodyHover.get(k),
            drag: 'camera',
            key: k,
          };
        }
      }
    }
    return null;
  }

  const env: UIEnv = {
    pick: { add: (p) => pickables.set(p.object, p), remove: (o) => pickables.delete(o) },
    click: () => audio.click(),
    openUrl: (url, download) => {
      if (url.startsWith('mailto:') || url.startsWith('tel:')) { location.href = url; return; }
      const a = document.createElement('a');
      a.href = url; a.rel = 'noopener noreferrer';
      if (download) a.download = ''; else a.target = '_blank';
      a.click();
    },
  };

  // ---- sections -------------------------------------------------------------------
  function sectionCtx(k: BodyKey): SectionCtx {
    return {
      ...env, key: k, body: sys.bodies.get(k) ?? null, system: sys, stage, hud, camera, base, reducedMotion, audio, layout,
    };
  }
  async function showSection(k: BodyKey): Promise<void> {
    let s = sections.get(k);
    if (!s) {
      const mod = await SECTIONS[k]();
      if (focused !== k) return;
      s = mod.default(sectionCtx(k));
      sections.set(k, s);
    }
    if (focused !== k || mode !== 'focus') return;
    section = s; sectionKey = k;
    placeStage();
    await s.open(layout());
  }
  function hideSection(): void {
    section?.close();
    section = null; sectionKey = null;
  }

  // ---- navigation ------------------------------------------------------------------
  /** Camera angles for a body: from the sunward side, turned so the terminator shows. */
  function viewAngles(k: BodyKey): { theta: number; phi: number } {
    if (k === 'sun') { const s = new THREE.Spherical().setFromVector3(camera.position); return { theta: s.theta, phi: THREE.MathUtils.clamp(s.phi, 1.0, 1.35) }; }
    sys.worldPos(k, tmp);
    const sunward = Math.atan2(-tmp.x, -tmp.z);
    const turn = k === 'earth' ? 72 : k === 'belt' ? 20 : 52;
    return { theta: sunward + turn * D2R, phi: k === 'saturn' ? 1.2 : 1.32 };
  }

  function pivotOf(k: BodyKey | null, out: THREE.Vector3): THREE.Vector3 {
    if (!k) return out.set(0, 0, 0);
    if (k === 'belt') return sys.beltAnchor.getWorldPosition(out);
    return sys.worldPos(k, out);
  }

  function setBodyGlow(): void {
    for (const b of sys.bodies.values()) b.glowTarget = b.def.key === kbHighlight ? 1 : b.def.key === focused ? 0.35 : 0;
  }

  function openBody(k: BodyKey, beltPoint?: THREE.Vector3): void {
    if (mode === 'loading' || mode === 'intro') return;
    if (k === focused && mode === 'focus') return;
    audio.click();
    if (!prefs.hinted()) prefs.setHinted();
    corner.showHint(null);
    input.clearHover();
    hideSection();
    if (k === 'belt' && beltPoint) {
      // park the belt "anchor" where it was tapped
      const local = sys.beltGroup.worldToLocal(beltPoint.clone());
      const a = Math.atan2(local.z, local.x), d = bodyDef('belt').d;
      sys.beltAnchor.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    }
    focused = k;
    setBodyGlow();
    corner.setBack(true);
    mirror.show(k);
    const ang = viewAngles(k);
    const dist = focusDist(k);
    rig.theta = rig.tTheta = ang.theta; rig.phi = rig.tPhi = ang.phi; rig.dist = rig.tDist = dist;
    rig.minDist = dist * 0.55; rig.maxDist = dist * 2.6;
    const L = layout();
    rig.shift.set(L.planet.x, L.planet.y);
    const dest = (): Pose => rig.pose(pivotOf(k, pivot), H);
    const arrive = () => { mode = 'focus'; void showSection(k); };
    const span = camera.position.distanceTo(dest().pos);
    if (reducedMotion) {
      mode = 'flying';
      corner.cut(() => { const p = dest(); camera.position.copy(p.pos); camera.lookAt(p.look); parkShip(0, true); arrive(); });
      return;
    }
    mode = 'flying';
    audio.whoosh();
    rig.fly(dest, THREE.MathUtils.clamp(span / 38, 1.8, 4.2), (pos, fwd, s) => { if (s < 0.9) ship.fly(pos, fwd, 1 - s * 0.6); }, arrive);
  }

  function goHome(): void {
    if (mode === 'loading' || mode === 'intro') return;
    if (mode === 'flying') { rig.flight = null; }
    if (!focused && mode === 'home') return;
    audio.click();
    hideSection();
    focused = null;
    setBodyGlow();
    corner.setBack(false);
    mirror.show(null);
    rig.shift.set(0, 0);
    const s = new THREE.Spherical().setFromVector3(camera.position);
    rig.theta = rig.tTheta = s.theta; rig.phi = rig.tPhi = 1.12; rig.dist = rig.tDist = homeDist();
    rig.minDist = 40; rig.maxDist = 320;
    const dest = (): Pose => rig.pose(pivot.set(0, 0, 0), H);
    const arrive = () => { mode = 'home'; };
    if (reducedMotion) { mode = 'flying'; corner.cut(() => { const p = dest(); camera.position.copy(p.pos); camera.lookAt(p.look); arrive(); }); return; }
    mode = 'flying';
    audio.whoosh();
    rig.fly(dest, 2.6, (pos, fwd, s) => { if (s < 0.9) ship.fly(pos, fwd, 0.8); }, arrive);
  }

  // ship parking: around the open body, or the Sun at home
  function parkShip(dt: number, snap = false): void {
    const k = focused;
    const center = pivotOf(k, tmp);
    const d = k ? bodyDef(k) : null;
    const r = !k ? 9.5 : k === 'belt' ? 3.2 : k === 'sun' ? 9.5 : d!.ring ? d!.r * d!.ring.outer * 1.12 : Math.max(d!.r * 1.8, d!.r + 0.8);
    ship.park(center, r, snap ? 10 : dt, SPEED_FACTOR[speed]);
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
    onOpen: (k) => openBody(k),
    onBack: () => { goHome(); },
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
  const input = new Input(renderer.domElement, {
    hitTest,
    onTapEmpty: () => {},
    onAnyTap: () => {
      if (mode === 'intro' || mode === 'flying') { rig.skip(); return true; }
      return false;
    },
    orbit: (dx, dy) => { if (mode === 'home' || mode === 'focus') rig.orbit(dx, dy); },
    rotate: (dx, dy) => {
      if (mode !== 'focus') return;
      if (section?.rotate?.(dx, dy)) return;
      const b = focused ? sys.bodies.get(focused) : null;
      if (b && focused !== 'belt') b.spinOffset += dx * 0.01;
      else rig.orbit(dx, dy);
    },
    zoom: (f) => { if (mode === 'home' || mode === 'focus') rig.zoom(f); },
    onInteract: () => {},
  });

  const onKey = (e: KeyboardEvent) => {
    if (mode === 'loading') return;
    const target = e.target as HTMLElement;
    const inMirror = mirror.root.contains(target);
    if (e.key === 'Escape') {
      if (mode === 'intro' || mode === 'flying') { rig.skip(); return; }
      if (focused) { goHome(); if (inMirror) mirror.focusBody(sectionKey ?? 'sun'); }
      return;
    }
    if (inMirror || target.closest('button, a, input')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); mirror.step(kbHighlight ?? focused, 1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); mirror.step(kbHighlight ?? focused, -1); }
  };
  addEventListener('keydown', onKey);

  // ---- per-frame -----------------------------------------------------------------
  function placeStage(): void {
    if (!focused) return;
    pivotOf(focused, stage.position);
    stage.quaternion.copy(camera.quaternion);
    const ppu = rig.ppu(rig.dist, H);
    const p = rig.pose(stage.position, H, rig.theta, rig.phi, rig.dist);
    hud.position.copy(p.look);
    hud.quaternion.copy(camera.quaternion);
    hud.scale.setScalar(1 / ppu);
  }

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

  let raf = 0;
  function frame(): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    const sp = mode === 'loading' ? 1 : SPEED_FACTOR[speed];
    sys.update(dt, sp, time);
    sky.update(dt, time, reducedMotion);

    if (mode === 'intro' || mode === 'flying') {
      rig.stepFlight(dt);
      if (mode === 'flying' && rig.flight && rig.flight.t / rig.flight.T > 0.9) parkShip(dt);
    } else if (mode === 'home') {
      rig.follow(pivot.set(0, 0, 0), H, dt);
      parkShip(dt);
    } else if (mode === 'focus' && focused) {
      rig.follow(pivotOf(focused, pivot), H, dt);
      parkShip(dt);
      placeStage();
      section?.update(dt, time);
    } else if (mode === 'loading') {
      // slow drift behind the loader
      camera.position.set(Math.cos(time * 0.02) * 260, 70, Math.sin(time * 0.02) * 260);
      camera.lookAt(0, 0, 0);
    }
    ship.update(dt, time);
    input.frame();

    // home title fades in only at the overview
    titleFade += ((mode === 'home' ? 1 : 0) - titleFade) * Math.min(1, dt * 3);
    title.visible = titleFade > 0.01;
    if (title.visible) {
      title.position.set(0, bodyDef('sun').r + 5.2, 0);
      title.quaternion.copy(camera.quaternion);
      const s = camera.position.length() / 128;
      title.scale.setScalar(Math.max(0.8, s) * (W < H ? 0.8 : 1));
      titleName.fillOpacity = titleRole.fillOpacity = titleFade;
    }
    hud.visible = mode === 'focus';

    camera.updateMatrixWorld();
    sunView.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    renderer.autoClear = true;
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(ui, camera);
    watchdog(dt);
  }
  frame();

  loader.ready();

  // ---- launch & intro -------------------------------------------------------------
  loader.onStart = (sound) => {
    void audio.setEnabled(sound);
    corner.setSound(sound);
    loader.hide(reducedMotion);
    corner.root.hidden = false;
    const done = () => {
      mode = 'home';
      watching = true;
      if (!prefs.hinted()) {
        corner.showHint('Tap a planet');
        window.setTimeout(() => corner.showHint(null), 9000);
      }
    };
    rig.shift.set(0, 0);
    rig.theta = rig.tTheta = 0.62; rig.phi = rig.tPhi = 1.12; rig.dist = rig.tDist = homeDist();
    const dest = (): Pose => rig.pose(pivot.set(0, 0, 0), H);
    if (reducedMotion) { const p = dest(); camera.position.copy(p.pos); camera.lookAt(p.look); done(); return; }
    // start in deep space beyond Neptune, looking in past it
    const nep = sys.worldPos('neptune', new THREE.Vector3());
    const out = nep.clone().setY(0).normalize();
    camera.position.copy(nep).addScaledVector(out, 60).add(new THREE.Vector3(0, 9, 0)).addScaledVector(new THREE.Vector3(-out.z, 0, out.x), 14);
    camera.lookAt(nep);
    mode = 'intro';
    audio.whoosh();
    rig.fly(dest, 7, (pos, fwd, s) => ship.fly(pos, fwd, 1 - s * 0.5), done);
  };

  const onVis = () => { if (!document.hidden) clock.getDelta(); };
  document.addEventListener('visibilitychange', onVis);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      input.dispose();
      for (const s of sections.values()) s.dispose();
      unTitleTheme();
      titleName.dispose(); titleRole.dispose();
      sys.dispose(); sky.dispose(); ship.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      corner.dispose(); mirror.dispose(); loader.root.remove();
      audio.dispose();
      void ORDER;
    },
  };
}

export type { Body };
