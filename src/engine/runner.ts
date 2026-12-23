/**
 * Runs one world: its phases (space shots and chase shots), its update
 * callbacks, its walkers and crowd avoidance, the sky/fog blend by altitude,
 * the camera-following key light, and drawing through the ink pass.
 */
import * as THREE from 'three';
import { env, type Engine } from './core.ts';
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
    // nobody may walk between the lens and the person being followed
    const lens = who ? who.p.getWorldPosition(tv).distanceTo(cam) * 0.85 : 0;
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

  constructor(engine: Engine, k: Kit, def: WorldDef) {
    this.engine = engine;
    this.k = k;
    this.def = def;
    this.rig = new CamRig(engine.camera);
    k.scene.fog = this.fog;
    k.scene.background = this.bg;
    for (const W of def.bake || [def.main]) k.bake(W);
    k.scene.updateMatrixWorld(true);
    k.scene.traverse((o) => { if ('textRenderInfo' in o || o.userData.lettering) this.texts.push(o); });
  }

  get n(): number { return this.def.phases.length; }

  go(i: number): void {
    if (i < 0 || i >= this.n) return;
    this.i = i;
    this.cur = this.def.phases[i]!;
    this.rig.begin();
    if (!this.cur.space && !this.cur.who) this.cur.who = this.k.walkers[0];
    this.cur.on?.();
  }

  /** Put the camera straight onto the current phase's shot. */
  snap(): void { this.goal(); this.rig.snap(); }

  private goal(): World {
    const ph = this.cur!;
    return ph.space ? this.rig.space(ph, this.def.main) : this.rig.chase(ph);
  }

  update(dt: number, reducedMotion: boolean): void {
    this.time += dt;
    const k = this.k, t = this.time;
    for (const f of k.upd) f(dt, t);
    for (const w of k.walkers) w.update(dt);
    avoidPass(k.walkers, dt);
    for (const f of k.late) f(dt);
    if (!this.cur) return;
    const W = this.goal();
    this.rig.step(dt, reducedMotion ? 0.01 : this.cur.space ? 2.4 : 3.2);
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

  render(): void { this.engine.render(this.k.scene, this.k.reg); }
}
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
