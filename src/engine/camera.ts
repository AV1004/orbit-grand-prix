/**
 * Shots. A phase is either a space shot of a world (the whole little planet)
 * or a chase shot behind a walker: over the shoulder at street level,
 * slightly to the side. If a building blocks the view the camera rises over
 * the rooftops, otherwise it pulls in; it never ends inside a wall.
 * `CamRig` eases the real camera toward the goal with critically damped
 * exponential smoothing.
 */
import * as THREE from 'three';
import { D2R, V3, unit, type World } from './kit.ts';
import type { Board } from './boards.ts';
import type { Walker } from './walkers.ts';

export interface CamOpts { yaw?: number; back?: number; up?: number; ahead?: number; lookUp?: number; side?: number; /** how much further back on a tall phone screen (default 1.4) */ tall?: number; /** on a tall phone screen look this far to the right (negative: left), so a sign beside him fits */ aim?: number }
export interface Phase {
  /** a space shot of a whole world */
  space?: boolean;
  W?: World;
  at?: [number, number];
  tilt?: number;
  dist?: number;
  /** a chase shot behind this walker */
  who?: Walker;
  cam?: CamOpts;
  on?: () => void;
  /** words for screen readers (the offscreen mirror) */
  sr: string;
  /** boards to read at this stop: each tap opens the next one before moving on */
  boards?: Board[];
}

export class CamRig {
  readonly goal = new V3();
  readonly target = new V3();
  readonly up = new V3(0, 1, 0);
  readonly look = new V3();
  /** drag offsets */
  yawOff = 0;
  pitchOff = 0;
  zoom = 1;
  zoomBy(f: number): void { this.zoom = Math.max(0.55, Math.min(1.6, this.zoom * f)); }
  /** 0 → 1 over a phase transition */
  tr = 1;
  private readonly cam: THREE.PerspectiveCamera;
  constructor(cam: THREE.PerspectiveCamera) { this.cam = cam; }

  /** how firmly the person followed is kept in the frame (eases in after a space shot) */
  private hold = 0;
  /** After `step`: when he turns a corner the camera turns its head, so he never leaves the picture. */
  keep(p: V3 | null, dt: number): void {
    this.hold = p ? this.hold + (1 - this.hold) * (1 - Math.exp(-dt * 2.5)) : 0;
    if (!p) return;
    this.cam.updateMatrixWorld();
    const l = this.cam.worldToLocal(tv.copy(p)), ty = Math.tan((this.cam.fov * D2R) / 2);
    if (l.lengthSq() < 0.04) return;
    const over = (a: number, lim: number) => (Math.abs(a) > lim ? a - Math.sign(a) * lim : 0);
    const x = over(Math.atan2(l.x, -l.z), Math.atan(ty * this.cam.aspect * 0.62)), y = over(Math.atan2(l.y, Math.hypot(l.x, l.z)), Math.atan(ty * 0.7));
    if (x) this.cam.rotateY(-x * this.hold);
    if (y) this.cam.rotateX(y * this.hold);
  }

  begin(): void { this.tr = 0; this.yawOff = 0; this.pitchOff = 0; this.zoom = 1; }

  space(ph: Phase, main: World): World {
    const W = ph.W || main;
    W.g.updateMatrixWorld(true);
    const c = W.g.getWorldPosition(tv);
    const lat = (ph.at ? ph.at[0] : 10) - (ph.tilt == null ? 24 : ph.tilt) + this.pitchOff * 18;
    const lon = (ph.at ? ph.at[1] : 0) + this.yawOff * 40;
    const dir = unit(Math.max(-80, Math.min(80, lat)), lon).applyQuaternion(W.g.getWorldQuaternion(tq));
    this.goal.copy(c).addScaledVector(dir, W.r * (ph.dist || 3.2) * this.zoom * (this.cam.aspect < 0.8 ? 1.25 : 1));
    this.target.copy(c);
    this.up.set(0, 1, 0);
    return W;
  }

  /** A straight look at a board: it fills a phone's width, and leaves some world around it on a wide screen. */
  read(b: Board): void {
    const q = b.g.getWorldQuaternion(tq), n = tv.set(0, 0, 1).applyQuaternion(q), ty = Math.tan((this.cam.fov * D2R) / 2);
    this.up.set(0, 1, 0).applyQuaternion(q);
    n.applyAxisAngle(this.up, this.yawOff * 0.6);
    const d = Math.max((b.h / 2 / ty) * 1.55, ((b.w + 0.1) / 2 / (ty * this.cam.aspect)) * 1.1) * this.zoom;
    b.g.localToWorld(this.target.copy(b.mid));
    this.goal.copy(this.target).addScaledVector(n, d).addScaledVector(this.up, d * 0.07);
  }

  chase(ph: Phase): World {
    const st = ph.who!, c = ph.cam || {}, p = st.p.getWorldPosition(new V3());
    const q = st.p.getWorldQuaternion(new THREE.Quaternion()), n = new V3(0, 1, 0).applyQuaternion(q).normalize();
    const f = new V3(0, 0, 1).applyQuaternion(q).projectOnPlane(n).normalize();
    f.applyAxisAngle(n, (c.yaw == null ? 0 : c.yaw) * D2R + this.yawOff);
    const rt = new V3().crossVectors(f, n);
    const s = st.p.scale.x / 0.5;
    const tall = this.cam.aspect < 0.8;
    const back = (c.back || 1.75) * (tall ? c.tall ?? 1.4 : 1) * s * this.zoom, up = (c.up || 0.72) * s + this.pitchOff * s, ahead = (c.ahead || 1.8) * s, look = (c.lookUp || 0.85) * s, side = (c.side == null ? 0.22 : c.side) * (tall ? 0.5 : 1) * s;
    this.goal.copy(p).addScaledVector(n, up).addScaledVector(f, -back).addScaledVector(rt, side);
    this.target.copy(p).addScaledVector(n, look).addScaledVector(f, ahead).addScaledVector(rt, tall ? (c.aim ?? 0) * s : 0);
    this.up.copy(n);
    const W = st.W;
    if (!W.cols.length) return W;
    const H = p.clone().addScaledVector(n, look), hl = W.g.worldToLocal(H.clone());
    const blockT = (goal: V3): [number, number] => {
      const cl = W.g.worldToLocal(goal.clone()), dir = cl.clone().sub(hl), len = dir.length();
      let best = len;
      const r = new THREE.Ray(), o = new V3(), q2 = new V3(), dd = new V3(), hit = new V3();
      for (const cc of W.cols) {
        if (cc.p.distanceTo(hl) > len + 3) continue;
        o.copy(hl).applyMatrix4(cc.inv);
        if (cc.box.containsPoint(o)) continue;
        q2.copy(cl).applyMatrix4(cc.inv);
        if (cc.box.containsPoint(q2)) best = Math.min(best, len * 0.5);
        dd.copy(q2).sub(o).normalize();
        r.set(o, dd);
        if (r.intersectBox(cc.box, hit)) { const t = hit.distanceTo(o); if (t < best) best = t; }
      }
      return [best, len];
    };
    const [b0, l0] = blockT(this.goal);
    if (b0 >= l0) return W;
    for (const k of [0.8, 1.6, 2.6, 3.8]) {
      const g2 = p.clone().addScaledVector(n, up + k * s).addScaledVector(f, -back * Math.max(0.35, 1 - k * 0.18)).addScaledVector(rt, side);
      const [b, l] = blockT(g2);
      if (b >= l) { this.goal.copy(g2); return W; }
    }
    const cl = W.g.worldToLocal(this.goal.clone()), dir = cl.sub(hl).normalize();
    this.goal.copy(W.g.localToWorld(hl.clone().addScaledVector(dir, Math.max(0.8 * s, b0 - 0.2))));
    return W;
  }

  /** Ease the camera; `dur` is the length of a phase transition in seconds. */
  step(dt: number, dur: number): void {
    this.tr = Math.min(1, this.tr + dt / Math.max(0.01, dur));
    const k = 1 - Math.exp(-dt * (this.tr < 1 ? 1.5 + this.tr * 4 : 4.5));
    this.cam.position.lerp(this.goal, k);
    this.look.lerp(this.target, k);
    this.cam.up.lerp(this.up, k).normalize();
    this.cam.lookAt(this.look);
  }

  /** Move with the person followed. */
  carry(d: V3): void { this.cam.position.add(d); this.look.add(d); }

  snap(): void {
    this.tr = 1;
    this.cam.position.copy(this.goal);
    this.look.copy(this.target);
    this.cam.up.copy(this.up);
    this.cam.lookAt(this.look);
  }
}
const tv = new V3(), tq = new THREE.Quaternion();
