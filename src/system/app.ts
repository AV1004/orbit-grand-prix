/**
 * The app: owns the loop and decides where you are.
 *
 *   overview   the star system, orbiting slowly (explore mode)
 *   star       the Reactor Core's own three shots
 *   flight     the ship flies to a world, camera behind it
 *   world      one world's phases
 *
 * Right two-thirds of the screen = next, left third = back; arrows and Space
 * too; Esc leaves. Story mode runs star → every world in order. The tour
 * (tour.ts) plays the highlights in about a minute. Worlds are
 * separate scenes: the ship's arrival frames the small world exactly like
 * the big one's opening shot, and a short dip hides the swap.
 */
import * as THREE from 'three';
import { breathe } from '../engine/breathe.ts';
import { Engine, env, type Tod } from '../engine/core.ts';
import { Input } from '../engine/input.ts';
import { Kit, unit, type Tap } from '../engine/kit.ts';
import { WorldRun } from '../engine/runner.ts';
import { loadGujarati, setFontBase, textsReady } from '../engine/text.ts';
import { loadLittleMe } from '../characters/anime.ts';
import { profile } from '../content/portfolio.ts';
import { Audio } from '../audio/audio.ts';
import { Corner } from '../ui/corner.ts';
import { Dots, TapHint } from '../ui/dots.ts';
import { Loader } from '../ui/loader.ts';
import { Mirror } from '../ui/mirror.ts';
import { Wait } from '../ui/wait.ts';
import { prefs, SPEEDS, SPEED_FACTOR } from '../utils/prefs.ts';
import { followed, visit } from '../utils/stats.ts';
import { detectTier, qualityFor, rememberTier, type Tier } from '../utils/quality.ts';
import { STREET, WORLDS, type WorldEntry } from '../worlds/index.ts';
import { StarSystem } from './star.ts';
import { TOUR } from './tour.ts';

export interface AppOptions { onRecruiterMode(): void; onSlow(): void }
export interface AppHandle { dispose(): void }

const STAR_SHOTS = ['core', 'open', 'beams'] as const;
const STAR_SR = [
  `The star at the centre of the system: a reactor core behind armour plates, with a small ship circling.`,
  `The plates open and show a monogram: VA, for ${profile.name}.`,
  `The core lights the orbit of each world in turn: ${WORLDS.map((w) => w.name).join(', ')}.`,
];
const AUTO_STEP = 7;

type Loc = { at: 'overview' } | { at: 'star'; i: number } | { at: 'fly'; to: number; phase: number } | { at: 'world'; i: number };

export async function startWorld(root: HTMLElement, opts: AppOptions): Promise<AppHandle> {
  const params = new URLSearchParams(location.search);
  const debug = params.has('debug');
  const base = import.meta.env.BASE_URL;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setFontBase(base);

  // ---------- chrome ----------
  const canvas = document.createElement('canvas');
  canvas.className = 'space';
  canvas.tabIndex = -1;
  root.appendChild(canvas);
  const audio = new Audio(base);
  const loader = new Loader(root, audio.enabled);
  loader.onRecruiter = () => opts.onRecruiterMode();
  loader.progress(0.1);

  let tier: Tier = detectTier();
  const q0 = qualityFor(tier);
  const engine = new Engine(canvas, { maxDpr: q0.maxPixelRatio, msaa: q0.msaa, halfNormals: q0.halfNormals });
  engine.setShadows(q0.shadow);
  env.tod = prefs.tod();
  let speed = prefs.speed(reduced);
  const applyTheme = () => {
    const t = prefs.theme();
    document.documentElement.setAttribute('data-theme', t);
    env.accent.setHex(t === 'cyan' ? 0x4fe3ff : 0xffffff);
    sys.setTheme();
    corner.setTheme(t);
  };
  const sys = new StarSystem(base, engine.camera, WORLDS, reduced);
  sys.speed = SPEED_FACTOR[speed];

  let loc: Loc = { at: 'overview' };
  let story = false;
  let auto = false;
  let autoT = 0;
  /** the tour's current stop (-1 = not on tour), and how long it has been on screen */
  let tour = -1, tourT = 0;
  let run: { entry: WorldEntry; idx: number; r: WorldRun } | null = null;
  let disposed = false;
  let started = false;
  const building = new Map<string, Promise<WorldRun>>();
  /** how far each world being prepared has got, 0..1 */
  const ready = new Map<string, number>();

  const corner = new Corner(root, {
    onBack: () => home(),
    onStory: () => (story ? stopStory() : startStory()),
    onTour: () => (tour >= 0 ? stopTour() : startTour()),
    onTod: () => { const t: Tod = env.tod === 'night' ? 'morning' : 'night'; env.tod = t; prefs.setTod(t); corner.setTod(t); audio.click(); },
    onTheme: () => { prefs.setTheme(prefs.theme() === 'white' ? 'cyan' : 'white'); applyTheme(); audio.click(); },
    onSound: () => { void audio.setEnabled(!audio.enabled); corner.setSound(audio.enabled); },
    onSpeed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!; prefs.setSpeed(speed); sys.speed = SPEED_FACTOR[speed]; corner.setSpeed(speed); audio.click(); },
    onRecruiter: () => opts.onRecruiterMode(),
  });
  corner.root.hidden = true;
  corner.setTod(env.tod);
  corner.setSound(audio.enabled);
  corner.setSpeed(speed);
  applyTheme();
  const dots = new Dots(root);
  const hint = new TapHint(root);
  const wait = new Wait(root);
  const mirror = new Mirror(root, WORLDS, { onOpen: (i) => { stopTour(); stopStory(); void flyWorld(i); }, onBack: () => home() });

  // ---------- transitions ----------
  let dip: { t: number; mid: (() => void) | null } | null = null;
  /** Dip to space, run `mid` while the screen is covered, come back. */
  function cut(mid: () => void): void {
    if (dip?.mid) dip.mid();
    dip = { t: engine.fade * IN, mid };
  }
  const IN = 0.28, OUT = 0.5;
  function stepDip(dt: number): void {
    if (!dip) return;
    dip.t += dt;
    if (dip.mid && dip.t >= IN) { const m = dip.mid; dip.mid = null; engine.fade = 1; dip.t = IN; m(); return; }
    engine.fade = dip.t < IN ? dip.t / IN : Math.max(0, 1 - (dip.t - IN) / OUT);
    if (dip.t >= IN + OUT) { dip = null; engine.fade = 0; }
  }

  // ---------- worlds ----------
  /** The view a world opens with: the ship arrives on it, and leaving starts from it. */
  const opening = (e: WorldEntry): [THREE.Vector3, number] => [unit(e.open[0], e.open[1]), e.open[2] * (engine.camera.aspect < 0.8 ? 1.25 : 1)];
  function build(e: WorldEntry): Promise<WorldRun> {
    let p = building.get(e.id);
    if (!p) {
      p = (async () => {
        const at = (f: number) => { ready.set(e.id, f); };
        at(0.05);
        const [mod] = await Promise.all([e.load(), loadLittleMe(base, (f) => at(0.05 + f * 0.2)), loadGujarati()]);
        at(0.25);
        await breathe(true);
        const k = new Kit(base, reduced);
        k.actions.home = () => home();
        k.actions.board = (b) => { const r = run?.r; if (!r) return; r.show(b); if (reduced) r.snap(); sync(); };
        const def = await mod.default(k);
        at(0.45);
        await textsReady(k.scene, 3000);
        at(0.55);
        const r = await WorldRun.make(engine, k, def);
        at(0.65);
        await engine.warm(k.scene, k.reg, (f) => at(0.65 + f * 0.35));
        return r;
      })();
      p.catch(() => { building.delete(e.id); });
      building.set(e.id, p);
    }
    return p;
  }
  function drop(e: WorldEntry): void {
    const p = building.get(e.id);
    building.delete(e.id);
    ready.delete(e.id);
    void p?.then((r) => r.k.dispose()).catch(() => undefined);
  }

  /** Fly (or, with reduced motion / direct links, cut) to world `i`. */
  async function flyWorld(i: number, phase = 0, direct = reduced): Promise<void> {
    const e = WORLDS[i]!;
    if (loc.at === 'fly') return;
    leaveScene();
    loc = { at: 'fly', to: i, phase };
    const token = loc;
    sync();
    audio.whoosh();
    const pending = build(e);
    const arrived = direct ? Promise.resolve() : new Promise<void>((res) => sys.flyTo(i, ...opening(e), res));
    try {
      const [r] = await Promise.all([pending, arrived]);
      if (disposed || loc !== token) return;
      cut(() => enter(e, i, r, phase));
    } catch (err) {
      console.error(err);
      if (loc === token) { loc = { at: 'overview' }; sys.setShot('overview'); sync(); }
    }
  }
  function enter(e: WorldEntry, i: number, r: WorldRun, phase: number): void {
    run = { entry: e, idx: i, r };
    loc = { at: 'world', i };
    r.go(Math.min(phase, r.n - 1));
    // a few hidden steps so walkers and bones are posed before the first frame
    settle(r, 0.05);
    mirror.setLinks(r.k.picks.map((o) => o.userData.tap as { label: string; href?: string; act?: () => void }));
    autoT = 0;
    audio.setWorld(e.id);
    wait.set(null);
    sync();
    const next = WORLDS[i + 1];
    if (story && next) void next.load();
  }
  /** Let `s` seconds pass unseen, open the tour stop's board if it has one, and put the camera in place. */
  function settle(r: WorldRun, s: number): void {
    const stop = TOUR[tour], at = stop && 'world' in stop ? stop : null;
    for (let n = Math.ceil((s + (at?.skip ?? 0)) * 60); n > 0; n--) r.update(1 / 60, reduced);
    if (at?.board !== undefined) r.show(r.cur?.boards?.[at.board] ?? null);
    r.snap();
  }
  /** Back in the star system, framed on the world we just left. */
  function leaveScene(): void {
    if (!run) return;
    const { entry, idx } = run;
    run = null;
    if (idx >= 0) sys.frameWorld(idx, ...opening(entry));
    drop(entry);
    audio.setWorld(null);
    mirror.setLinks([]);
  }

  // ---------- navigation ----------
  function home(): void {
    stopTour();
    stopStory();
    if (loc.at === 'overview') return;
    if (loc.at === 'fly') { cut(() => { sys.cancel(); loc = { at: 'overview' }; sync(); }); return; }
    if (loc.at === 'world') cut(() => { leaveScene(); sys.setShot('overview'); loc = { at: 'overview' }; sync(); });
    else { sys.setShot('overview'); loc = { at: 'overview' }; sync(); }
  }
  function goStar(i: number): void { loc = { at: 'star', i }; sys.setShot(STAR_SHOTS[i]!); autoT = 0; sync(); }
  function startStory(): void {
    stopTour();
    story = true;
    audio.click();
    if (loc.at === 'world') { sync(); return; }
    if (loc.at !== 'fly') goStar(0);
    sync();
  }
  function stopStory(): void { story = false; setAuto(false); sync(); }
  function setAuto(on: boolean): void { auto = on; autoT = 0; dots.setAuto(on); }

  // ---------- the one-minute tour ----------
  function startTour(): void {
    stopStory();
    audio.click();
    visit('/tour');
    goStop(0);
  }
  /** Leave the tour where it is. */
  function stopTour(): void {
    if (tour < 0) return;
    tour = -1;
    // a world prepared for a stop we will not reach
    for (const w of WORLDS) if (building.has(w.id) && run?.entry !== w && !(loc.at === 'fly' && WORLDS[loc.to] === w)) drop(w);
    sync();
  }
  function goStop(i: number): void {
    const s = TOUR[i];
    if (!s) return;
    tour = i; tourT = 0;
    if ('star' in s) {
      if (loc.at === 'world') cut(() => { leaveScene(); goStar(s.star); }); else goStar(s.star);
    } else {
      const to = WORLDS.findIndex((w) => w.id === s.world), r = run?.r;
      if (!r || run!.idx !== to) { if (r) cut(() => { void flyWorld(to, s.phase); }); else void flyWorld(to, s.phase); }
      else if (r.i === s.phase && s.board !== undefined) r.show(r.cur?.boards?.[s.board] ?? null);
      else cut(() => { r.go(s.phase, true); settle(r, 0); sync(); });
    }
    sync();
  }
  function stepTour(dt: number): void {
    if (dip || loc.at === 'fly') return;
    tourT += dt;
    const now = TOUR[tour]!, then = TOUR.slice(tour).find((s) => 'world' in s && ('star' in now || s.world !== now.world));
    // the next world gets ready while this one is on screen, so nobody waits for it
    if (then && 'world' in then && tourT > 0.8) { const e = WORLDS.find((w) => w.id === then.world)!; if (!building.has(e.id)) void build(e).catch(() => undefined); }
    if (tourT < now.hold) return;
    if (tour < TOUR.length - 1) goStop(tour + 1); else stopTour();
  }

  /** Another phase of this world; a short dip hides it when little-me has to be somewhere else. */
  function goPhase(i: number): void {
    const place = run!.r.go(i);
    if (place) { if (reduced) place(); else cut(place); }
    sync();
  }
  function next(): void {
    autoT = 0;
    if (dip?.mid) return;
    if (loc.at === 'fly') { sys.finishFlight(); return; }
    if (tour >= 0) { if (tour < TOUR.length - 1) goStop(tour + 1); else stopTour(); return; }
    if (loc.at === 'overview') { goStar(0); return; }
    if (loc.at === 'star') {
      if (loc.i < STAR_SHOTS.length - 1) goStar(loc.i + 1);
      else { story = true; void flyWorld(0); }
      return;
    }
    const r = run!.r;
    if (r.more()) { if (reduced) r.snap(); sync(); return; }
    if (r.i < r.n - 1) { goPhase(r.i + 1); return; }
    const to = run!.idx + 1;
    if (story && run!.idx >= 0 && to < WORLDS.length) cut(() => { void flyWorld(to); });
    else home();
  }
  function prev(): void {
    autoT = 0;
    if (dip?.mid || loc.at === 'overview' || loc.at === 'fly') return;
    if (tour >= 0) { goStop(Math.max(0, tour - 1)); return; }
    if (loc.at === 'star') { if (loc.i > 0) goStar(loc.i - 1); else home(); return; }
    const r = run!.r;
    if (r.less()) { if (reduced) r.snap(); sync(); return; }
    if (r.i > 0) goPhase(r.i - 1); else home();
  }

  /** Dots, icons, mirror and hash follow the location. */
  function sync(): void {
    if (disposed) return;
    corner.setBack(loc.at !== 'overview');
    corner.setStory(story);
    corner.setTour(tour >= 0);
    let hash = '';
    if (loc.at === 'world' && run) {
      const r = run.r;
      dots.set(r.n, r.i);
      mirror.say(r.board?.words ?? r.cur?.sr ?? '');
      hash = `#${run.entry.id}/${r.i + 1}`;
    } else if (loc.at === 'star') { dots.set(STAR_SHOTS.length, loc.i); mirror.say(STAR_SR[loc.i]!); hash = `#star/${loc.i + 1}`; }
    else if (loc.at === 'fly') { dots.set(0, 0); mirror.say(`Flying to ${WORLDS[loc.to]!.name}: ${WORLDS[loc.to]!.about}.`); }
    else { dots.set(0, 0); mirror.say(`${profile.name}, ${profile.role}. A star system of ${WORLDS.length} small worlds.`); }
    if (tour >= 0) { dots.set(0, 0); dots.setTrack(TOUR.length, tour); }
    else dots.setTrack(story ? WORLDS.length + 1 : 0, loc.at === 'world' && run ? run.idx + 1 : loc.at === 'fly' ? loc.to + 1 : 0);
    if (started && loc.at !== 'fly') visit(loc.at === 'world' && run ? `/${run.entry.id}` : loc.at === 'star' ? '/star' : '/');
    if (started && loc.at !== 'fly' && location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
  }
  function openHash(h: string): boolean {
    const m = /^#?([a-z]+)(?:\/(\d+))?$/.exec(h);
    if (!m) return false;
    const n = Math.max(0, Number(m[2] ?? 1) - 1);
    if (m[1] === 'star') { goStar(Math.min(n, STAR_SHOTS.length - 1)); return true; }
    if (m[1] === 'street') { void build(STREET).then((r) => cut(() => enter(STREET, -1, r, n))); return true; }
    const i = WORLDS.findIndex((w) => w.id === m[1]);
    if (i < 0) return false;
    if (run && run.idx === i) { goPhase(Math.min(n, run.r.n - 1)); } else void flyWorld(i, n, true);
    return true;
  }

  // ---------- input ----------
  const ray = new THREE.Raycaster();
  function tapUnder(ndc: THREE.Vector2): Tap | null {
    // while a board is open a tap anywhere moves on, so nobody gets stuck reading
    if (!run || loc.at !== 'world' || !run.r.k.picks.length || run.r.board) return null;
    ray.setFromCamera(ndc, engine.camera);
    const hits = ray.intersectObjects(run.r.k.picks, true);
    const hit = hits[0];
    if (!hit || hit.distance > 10) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o) {
      const t = o.userData.tap as Tap | undefined;
      if (t) return t.busy?.() || (tour >= 0 && !t.href) ? null : t;
      o = o.parent;
    }
    return null;
  }
  const doTap = (t: Tap) => {
    audio.click();
    if (t.act) t.act();
    else if (t.href) {
      followed(t.label);
      if (t.href.startsWith('mailto:') || t.href.startsWith('tel:')) location.href = t.href;
      else window.open(t.href, '_blank', 'noopener,noreferrer');
    }
  };
  const input = new Input(canvas, {
    hitTest: (ndc) => {
      const t = tapUnder(ndc);
      if (t) return { onTap: () => doTap(t), hover: () => undefined, drag: 'camera', key: t };
      if (loc.at !== 'overview') return null;
      const hit = sys.pick((ndc.x + 1) / 2, (1 - ndc.y) / 2, engine.width, engine.height);
      if (hit === null) return null;
      return {
        onTap: () => { audio.click(); if (hit === 'star') goStar(0); else void flyWorld(hit); },
        hover: (on) => { sys.hover = on ? hit : null; audio.hover(on); }, drag: 'camera', key: hit,
      };
    },
    onTapEmpty: (x) => { if (x > 1 / 3) next(); else prev(); },
    onLongPress: () => { stopTour(); if (loc.at === 'overview') startStory(); setAuto(!auto); },
    onAnyTap: () => { if (auto) { setAuto(false); return true; } return false; },
    orbit: (dx, dy) => {
      if (run && loc.at === 'world') {
        const rig = run.r.rig, space = !!run.r.cur?.space;
        rig.yawOff = space ? rig.yawOff - dx * 0.006 : THREE.MathUtils.clamp(rig.yawOff - dx * 0.006, -1.6, 1.6);
        rig.pitchOff = THREE.MathUtils.clamp(rig.pitchOff + dy * 0.008, space ? -3 : -0.3, space ? 3 : 2.4);
      } else sys.drag(dx, dy);
    },
    rotate: () => undefined,
    zoom: (f) => { if (loc.at === 'overview') sys.zoomBy(f); else if (run) run.r.rig.zoomBy(f); },
    onInteract: () => { if (started && !prefs.hinted()) prefs.setHinted(); },
  });
  const onKey = (e: KeyboardEvent) => {
    if (!started || e.altKey || e.ctrlKey || e.metaKey) return;
    const el = document.activeElement;
    const inUi = !!el && (el.closest('button, a') !== null);
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || ((e.key === ' ' || e.key === 'Enter') && !inUi)) { e.preventDefault(); setAuto(false); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); setAuto(false); prev(); }
    else if (e.key === 'Escape') { const r = run?.r; if (r?.board && tour < 0) { r.show(null); if (reduced) r.snap(); sync(); } else home(); }
  };
  addEventListener('keydown', onKey);
  const onHash = () => { if (location.hash) openHash(location.hash); else home(); };
  addEventListener('hashchange', onHash);
  const onResize = () => engine.resize(root.clientWidth || innerWidth, root.clientHeight || innerHeight);
  addEventListener('resize', onResize);
  onResize();

  // ---------- loop ----------
  const dbg = debug ? document.createElement('pre') : null;
  if (dbg) { dbg.className = 'debug'; root.appendChild(dbg); }
  let last = performance.now(), paused = false, raf = 0, fps = 60, slowT = 0, warm = 0, manual = false;
  function step(dt: number): void {
    engine.time += dt;
    if (loc.at !== 'fly' || run === null) stepDip(dt);
    engine.space = !run;
    if (run) {
      engine.stepTod(dt, run.r.k.reg);
      run.r.update(dt, reduced);
    } else {
      engine.stepTod(dt, null);
      sys.update(dt, engine.width >= engine.height);
      engine.lightFor(sys.focus, 4);
      (engine.stars.material as THREE.PointsMaterial).opacity = 1;
    }
    if (tour >= 0) stepTour(dt);
    else if (auto && !dip && loc.at !== 'fly') { autoT += dt; if (run?.r.busy) autoT = Math.min(autoT, AUTO_STEP - 2.5); if (autoT > AUTO_STEP) next(); }
  }
  function draw(): void {
    if (run) run.r.render(); else engine.render(sys.k.scene, sys.k.reg);
    wait.set(loc.at === 'fly' ? ready.get(WORLDS[loc.to]!.id) ?? 0 : null);
    const showHint = started && !prefs.hinted() && loc.at === 'overview';
    hint.place(engine.width / 2, engine.height / 2, showHint);
    if (dbg) dbg.textContent = `${fps.toFixed(0)} fps  ${tier}  dpr ${engine.dpr}\ncalls ${engine.calls}  tris ${engine.tris}\n${JSON.stringify(where())}\ncam ${engine.camera.position.toArray().map((x) => x.toFixed(1)).join(' ')}`;
  }
  const where = () => ({ at: loc.at, world: run?.entry.id ?? null, phase: run ? run.r.i : loc.at === 'star' ? loc.i : -1, story, auto, tour, board: run?.r.board?.words ?? null, dip: !!dip, flight: sys.flightS });
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    if (paused || document.hidden) return;
    input.frame();
    step(Math.min(raw, 0.05));
    draw();
    if (raw > 0 && raw < 1) fps += (1 / raw - fps) * 0.05;
    watch(raw);
  }
  /** Step quality down when the device can't keep up; give up only at the bottom. */
  function watch(raw: number): void {
    if (!started || manual || dip || loc.at === 'fly') { slowT = 0; return; }
    warm += raw;
    if (warm < 4) return;
    slowT = fps < 26 ? slowT + raw : 0;
    if (slowT < 3) return;
    slowT = 0; warm = 0;
    if (tier === 'low') { if (fps < 14) opts.onSlow(); return; }
    tier = tier === 'high' ? 'medium' : 'low';
    rememberTier(tier);
    const q = qualityFor(tier);
    engine.setOptions({ maxDpr: q.maxPixelRatio, msaa: q.msaa, halfNormals: q.halfNormals });
    engine.setShadows(q.shadow);
  }

  loader.progress(0.5);
  await Promise.race([textsReady(sys.k.scene, 4000), new Promise((r) => setTimeout(r, 4000))]);
  engine.stepTod(0, null, true);
  sys.setShot('overview');
  step(1 / 60);
  draw();
  loader.progress(1);
  loader.ready();
  loader.onTour = (sound) => { params.set('tour', ''); loader.onStart?.(sound); };
  loader.onStart = (sound) => {
    if (started) return;
    started = true;
    void audio.setEnabled(sound).catch(() => undefined);
    corner.setSound(sound);
    corner.root.hidden = false;
    loader.hide(reduced);
    canvas.focus({ preventScroll: true });
    const w = params.get('world');
    const h = w ? `#${w}/${Number(params.get('phase') ?? 0) + 1}` : location.hash;
    if (params.has('tour')) startTour();
    else if (!h || !openHash(h)) sync();
    // the character and first world stream in while the star plays
    setTimeout(async () => {
      await loadLittleMe(base).catch(() => undefined);
      // then the other worlds' (small) code, one by one, so a tap has less to wait for
      for (const w of WORLDS) { if (disposed) return; await w.load().catch(() => undefined); }
    }, 1200);
  };
  raf = requestAnimationFrame((n) => { last = n; frame(n); });

  if (debug) {
    (window as unknown as { __hs: unknown }).__hs = {
      state: where, next, prev, home, startStory, startTour, setAuto, THREE,
      open: openHash,
      pause: (p: boolean) => { paused = p; manual = true; },
      tod: (t: Tod) => { env.tod = t; engine.stepTod(0, run?.r.k.reg ?? null, true); },
      sim1: step,
      sim: (n: number, dt = 1 / 60) => { for (let i = 0; i < n; i++) step(dt); draw(); return { calls: engine.calls, tris: engine.tris }; },
      run: () => run?.r, engine, sys,
    };
  }

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('hashchange', onHash);
      removeEventListener('resize', onResize);
      input.dispose(); audio.dispose(); mirror.dispose(); dots.dispose(); hint.dispose(); wait.dispose(); corner.dispose();
      for (const p of building.values()) void p.then((r) => r.k.dispose()).catch(() => undefined);
      sys.dispose();
      engine.dispose();
      root.replaceChildren();
    },
  };
}
