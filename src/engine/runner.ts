/**
 * Runs one world: its phases (space shots and chase shots), its update
 * callbacks, its walkers and crowd avoidance, the sky/fog blend by altitude,
 * the camera-following key light, and drawing through the ink pass.
 */
import * as THREE from 'three';
import { env, type Engine } from './core.ts';
import type { Board } from './boards.ts';
import { CamRig, type Phase } from './camera.ts';
import { clamp, lerp, type Kit, type World } from './kit.ts';
import { avoidPass } from './walkers.ts';

export interface WorldDef {
  main: World;
  phases: Phase[];
  /** worlds to bake (default: main) */
  bake?: World[];
}
export type WorldBuild = (k: Kit) => WorldDef | Promise<WorldDef>;

export class WorldRun {
  readonly k: Kit;
  readonly def: WorldDef;
  readonly rig: CamRig;
  i = -1;
  cur: Phase | null = null;
  private readonly engine: Engine;
  private readonly fog = new THREE.Fog(0x000000, 1000, 2000);
  private readonly bg = new THREE.Color();
  time = 0;
  private readonly texts: THREE.Object3D[] = [];
  private frame = 0;

  /** Characters over the horizon or far off are skipped (skinning is the dearest thing on a phone). */
  private cullPeople(): void {
    const cam = this.engine.camera.position, who = this.cur?.who;
    // nobody may walk between the lens and the person being followed, or the board being read
    const b = this.board, lens = b ? b.g.localToWorld(tv.copy(b.mid)).distanceTo(cam) : who ? who.p.getWorldPosition(tv).distanceTo(cam) * 0.85 : 0;
    for (const w of this.k.walkers) {
      w.p.getWorldPosition(tv);
      const d = tv.distanceTo(cam);
      let on = d < 17;
      if (on && d > 6 && w.W.kind === 'sphere') { w.W.g.getWorldPosition(tv2); on = tv.sub(tv2).dot(tv3.copy(cam).sub(tv2)) > w.W.r * w.W.r * 0.85; }
      w.p.visible = (on && d > lens) || w === who;
    }
  }

  /** Lettering that faces away from the camera, or is too far off to read, is not drawn. */
  private cullTexts(): void {
    if (this.frame++ % 6) return;
    this.cullPeople();
    const cam = this.engine.camera.position, far = this.def.main.r * 2.2;
    for (const t of this.texts) {
      const e = t.matrixWorld.elements;
      tv.set(cam.x - e[12]!, cam.y - e[13]!, cam.z - e[14]!);
      t.visible = tv.x * e[8]! + tv.y * e[9]! + tv.z * e[10]! > 0 && (!!this.cur?.space || tv.length() < far);
    }
  }

  /** Merge the world's static geometry a little at a time, then make it runnable. */
  static async make(engine: Engine, k: Kit, def: WorldDef): Promise<WorldRun> {
    for (const W of def.bake || [def.main]) await k.bake(W);
    return new WorldRun(engine, k, def);
  }

  private constructor(engine: Engine, k: Kit, def: WorldDef) {
    this.engine = engine;
    this.k = k;
    this.def = def;
    this.rig = new CamRig(engine.camera);
    k.scene.fog = this.fog;
    k.scene.background = this.bg;
    k.scene.updateMatrixWorld(true);
    k.scene.traverse((o) => { if ('textRenderInfo' in o || o.userData.lettering) this.texts.push(o); });
  }

  get n(): number { return this.def.phases.length; }

  /** the board being read, if any */
  board: Board | null = null;
  show(b: Board | null): void {
    if (b === this.board) return;
    if (this.board) this.board.open = false;
    this.board = b;
    if (b) b.open = b.seen = true;
    this.rig.begin();
  }
  /** Open the next board of this stop. False = all read, time to move on. */
  more(): boolean {
    const L = this.cur?.boards;
    if (!L) return false;
    const b = L[this.board ? L.indexOf(this.board) + 1 : 0];
    if (!b) return false;
    this.show(b);
    return true;
  }
  /** Back to the board before, or to little-me. False = no board was open. */
  less(): boolean {
    if (!this.board) return false;
    this.show(this.cur?.boards?.[this.cur.boards.indexOf(this.board) - 1] ?? null);
    return true;
  }

  /**
   * Go to phase i. Little-me never jumps to its start: from the phase before
   * he walks on (hurrying when tapped early). When that is too far, or going
   * back, the returned function puts him there: call it while the screen is
   * covered. Null = nothing to hide. `cut` puts him there at once (the screen is already covered).
   */
  go(i: number, cut = false): (() => void) | null {
    if (i < 0 || i >= this.n) return null;
    const first = !this.cur, back = i < this.i, L = this.k.walkers;
    this.show(null);
    this.k.stop++;
    this.i = i;
    this.cur = this.def.phases[i]!;
    this.rig.begin();
    if (!this.cur.space && !this.cur.who) this.cur.who = L[0];
    for (const w of L) w.held = w.hero;
    this.cur.on?.();
    let late = false;
    for (const w of L) {
      w.held = false;
      const gap = w.gap();
      if (gap < 0) continue;
      if (first || cut || !w.p.visible) w.settle(true);
      else if (gap <= (back ? 0.3 : WALK_ON) * (w.p.scale.x / 0.5)) w.settle(false);
      else late = true;
    }
    return late ? () => { for (const w of L) w.settle(true); this.update(1 / 60, true); this.snap(); } : null;
  }

  /** The person being followed is still on the way. */
  get busy(): boolean { return !!this.cur?.who?.busy; }

  /** Put the camera straight onto the current phase's shot. */
  snap(): void { this.goal(); this.rig.snap(); }

  private goal(): World {
    const ph = this.cur!;
    if (this.board) { this.rig.read(this.board); return this.def.main; }
    return ph.space ? this.rig.space(ph, this.def.main) : this.rig.chase(ph);
  }

  update(dt: number, reducedMotion: boolean): void {
    this.time += dt;
    const k = this.k, t = this.time;
    for (const f of k.upd) f(dt, t);
    const who = this.cur?.who;
    if (who) tv4.copy(who.p.position);
    for (const w of k.walkers) w.update(dt);
    avoidPass(k.walkers, dt);
    // when he hurries, the camera is carried along so he never runs out of the shot
    if (who && who.boost > 1 && !this.board) this.rig.carry(tv4.subVectors(who.p.position, tv4).applyQuaternion(who.W.g.getWorldQuaternion(tq)).multiplyScalar(1 - 1 / who.boost));
    for (const f of k.late) f(dt);
    for (const b of k.boards) b.step(dt, reducedMotion);
    this.twinkle(dt, reducedMotion);
    if (!this.cur) return;
    const W = this.goal();
    this.rig.step(dt, reducedMotion ? 0.01 : this.cur.space ? 2.4 : 3.2);
    this.rig.keep(this.cur.space || !who || this.board ? null : who.p.localToWorld(tv.set(0, 0.6, 0)), reducedMotion ? 1 : dt);
    const cam = this.engine.camera;
    const ctr = W.g.getWorldPosition(tv), alt = cam.position.distanceTo(ctr) - W.r;
    const sk = clamp((W.r * 1.1 - alt) / (W.r * 0.8), 0, 1) * (W.noSky ? 0 : 1);
    this.bg.copy(env.space).lerp(env.sky, sk);
    this.fog.color.copy(this.bg);
    this.fog.near = lerp(1000, W.r * 0.5, sk);
    this.fog.far = lerp(2000, W.r * 2.4, sk);
    (this.engine.stars.material as THREE.PointsMaterial).opacity = 1 - sk * (env.tod === 'night' ? 0.55 : 0.97);
    this.engine.lightFor(ctr, W.r);
    this.cullTexts();
  }

  /** Every few seconds a small star turns once on the things that answer a tap, until they have been tapped. */
  private twinkle(dt: number, still: boolean): void {
    const cam = this.engine.camera;
    for (const g of this.k.glints) {
      g.t += dt;
      const c = (g.t % 5.5) / 0.9, on = c < 1 && !still && !this.board && !this.cur?.space && !g.done();
      g.o.visible = on;
      if (!on) continue;
      g.o.parent!.getWorldQuaternion(tq).invert().multiply(cam.quaternion);
      g.o.quaternion.copy(tq);
      g.o.rotateZ(c * 1.6);
      g.o.scale.setScalar(Math.sin(c * Math.PI) + 0.001);
    }
  }

  render(): void { this.engine.render(this.k.scene, this.k.reg); }
}
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3(), tv4 = new THREE.Vector3(), tq = new THREE.Quaternion();
/** how far little-me will walk to catch up with the next phase (world units, adult size) */
const WALK_ON = 4.5;
