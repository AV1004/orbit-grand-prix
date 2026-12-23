/**
 * Walkers move characters over a world: `walker` on a small sphere (routes in
 * lat/lon), `walkerP` along explicit 3D points with their own up-vector
 * (terraces, bridges, cube faces, lift rides). `avoidPass` keeps the crowd
 * apart: separation, a sidestep to the right when head-on, slowing down,
 * and the hero (no loop) has priority.
 */
import * as THREE from 'three';
import { V3, clamp, lerp, unit, type PathWorld, type SphereWorld, type World } from './kit.ts';
import { animPerson } from '../characters/rig.ts';

export interface LL { v: V3; w: number; h: number; f: V3 | null }
export const ll = (lat: number, lon: number, w = 0, h = 0, f: V3 | null = null): LL => ({ v: unit(lat, lon), w, h, f });
export interface PP { p: V3; n: V3; w: number; f: V3 | null; ride: boolean }
export const P = (x: number, y: number, z: number, o: { n?: V3; w?: number; f?: V3 | null; ride?: boolean } = {}): PP =>
  ({ p: new V3(x, y, z), n: o.n || new V3(0, 1, 0), w: o.w || 0, f: o.f || null, ride: !!o.ride });

/** A start a phase asked for, kept until the runner knows whether he can walk there. */
interface Pend<T> { pt: T; face: V3 | null; pts: T[]; done: (() => void) | null }

export interface Walker {
  W: World;
  p: THREE.Group;
  speed: number;
  moving: boolean;
  wait: number;
  loop: unknown[] | null;
  face: V3 | null;
  slowK: number;
  slowT: number;
  push: V3;
  avoid: V3;
  hero: boolean;
  /** while a phase starts, `place` only notes where he should be (see WorldRun.go) */
  held: boolean;
  /** he has somewhere to go */
  readonly busy: boolean;
  /** pace while catching up with the next phase (1 = normal) */
  readonly boost: number;
  /** world units he would walk to reach the noted start (-1 = none noted) */
  gap(): number;
  /** Take up the noted start: `cut` puts him there, otherwise he walks on from where he is. */
  settle(cut: boolean): void;
  update(dt: number): void;
}
export interface SWalker extends Walker { W: SphereWorld; cur: V3; h: number; place(pt: LL, faceV?: V3 | null): void; go(pts: LL[], done?: () => void): void }
export interface PWalker extends Walker { W: PathWorld; cur: V3; n: V3; place(pt: PP, faceV?: V3 | null): void; go(pts: PP[], done?: () => void): void }

const m4 = new THREE.Matrix4(), tq = new THREE.Quaternion(), tf = new V3(), tr = new V3();
function basisQ(n: V3, f: V3, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromRotationMatrix(m4.makeBasis(tr.crossVectors(n, f), n, f));
}
/** Seconds he takes to catch up with a phase he was tapped into early, and the most he hurries. */
const CATCH_UP = 1.1, HURRY = 3.2;
const turnK = (dt: number, boost: number) => 1 - Math.exp(-dt * 10.5 * (1 + (boost - 1) * 0.25));

/** What both kinds of walker share: the route, waits, easing in and out of a walk, catching up. */
class Route<T extends { w: number; f: V3 | null }> {
  pts: T[] = [];
  done: (() => void) | null = null;
  pend: Pend<T> | null = null;
  /** waypoints left to hurry over, and how fast */
  rush = 0;
  boost = 1;
  /** 0 → 1 as he gets going */
  ease = 0;
  /** distance for this frame; slows for a stop, eases away from one */
  step(st: Walker, dt: number, left: number): number {
    const t = this.pts[0]!, stops = t.w > 0 || (this.pts.length === 1 && !st.loop);
    this.ease = Math.min(1, this.ease + dt * 5);
    if (!this.rush && this.boost > 1) { this.boost = 1 + (this.boost - 1) * Math.exp(-dt * 8); if (this.boost < 1.03) this.boost = 1; }
    const s = st.p.scale.x / 0.5, brake = stops ? clamp(left / (0.22 * s), 0.3, 1) : 1;
    return st.speed * st.slowK * this.boost * dt * Math.min(0.25 + this.ease * 0.75, brake);
  }
  /** Take the first waypoint off the route; true when he stops there. */
  arrive(st: Walker): boolean {
    const t = this.pts.shift()!;
    if (this.rush > 0) this.rush--;
    st.wait = t.w;
    if (!this.pts.length || t.w > 0) st.face = t.f;
    if (!this.pts.length && this.done) { const d = this.done; this.done = null; d(); return true; }
    if (!this.pts.length && st.loop && t.w <= 0) this.pts = (st.loop as T[]).slice();
    return t.w > 0 || !this.pts.length;
  }
  /** Walk on through what is left of the old route, then the new one. */
  join(st: Walker, gap: number, bare: (t: T) => T): void {
    const q = this.pend!;
    this.pend = null;
    const old = gap > 0.02 ? [...this.pts.map(bare), q.pts.length ? bare(q.pt) : { ...q.pt, w: 0, f: q.face }] : [];
    this.pts = [...old, ...q.pts];
    this.done = q.done;
    this.rush = old.length;
    this.boost = old.length ? clamp(gap / (st.speed * CATCH_UP), 1, HURRY) : 1;
    st.wait = 0;
    st.face = this.pts.length ? null : q.face;
  }
}

export function walker(list: Walker[], W: SphereWorld, p: THREE.Group, speed = 1.1, opt: { loop?: LL[] } = {}): SWalker {
  const rt = new Route<LL>();
  let seg: { h0: number; tot: number } | null = null;
  const st: SWalker = {
    W, p, speed, moving: false, wait: 0, loop: opt.loop || null, face: null, slowK: 1, slowT: 1, push: new V3(), avoid: new V3(), hero: !opt.loop, held: false,
    cur: unit(0, 0), h: 0,
    get busy() { return rt.pts.length > 0 && !st.loop; },
    get boost() { return rt.boost; },
    place(pt, faceV) {
      if (st.held) { rt.pend = { pt, face: faceV || null, pts: [], done: null }; return; }
      st.cur = pt.v.clone(); st.h = pt.h || 0; rt.pts = []; rt.done = null; rt.rush = 0; rt.boost = 1; rt.ease = 0; seg = null; st.face = faceV || null; st.wait = 0; st.avoid.set(0, 0, 0);
      pose(faceV || null, 1);
    },
    go(pts, d) {
      if (st.held && rt.pend) { rt.pend.pts = pts.slice(); rt.pend.done = d || null; return; }
      rt.pts = pts.slice(); seg = null; st.wait = 0; rt.done = d || null; st.face = null;
    },
    gap() {
      if (!rt.pend) return -1;
      let a = st.cur, l = 0;
      for (const t of [...rt.pts, rt.pend.pt]) { l += a.angleTo(t.v); a = t.v; }
      return l * W.r;
    },
    settle(cut) {
      const q = rt.pend;
      if (!q) return;
      if (cut) { rt.pend = null; st.place(q.pt, q.face); if (q.pts.length) st.go(q.pts, q.done || undefined); return; }
      rt.join(st, st.gap(), (t) => ({ ...t, w: 0, f: null }));
      seg = null;
    },
    update(dt) {
      if (!rt.pts.length && st.loop && st.wait <= 0) st.go(st.loop as LL[]);
      st.moving = false;
      if (st.wait > 0) st.wait -= dt;
      else if (rt.pts.length) {
        let step = rt.step(st, dt, st.cur.angleTo(rt.pts[0]!.v) * W.r) / W.r, toward: V3 | null = null;
        st.moving = true;
        // several short legs may fit in one frame: spend the whole step, never pause at a waypoint
        for (let guard = 0; rt.pts.length && guard < 12; guard++) {
          const tg = rt.pts[0]!, left = st.cur.angleTo(tg.v);
          if (!seg) seg = { h0: st.h, tot: Math.max(1e-4, left) };
          if (left > step) {
            const ax = new V3().crossVectors(st.cur, tg.v).normalize();
            toward = st.cur.clone().applyAxisAngle(ax, step);
            const n = toward.clone();
            st.h = lerp(seg.h0, tg.h || 0, clamp(1 - (left - step) / seg.tot, 0, 1));
            toward.applyAxisAngle(ax, 0.02);
            st.cur.copy(n);
            break;
          }
          step -= left;
          st.cur.copy(tg.v); st.h = tg.h || 0; seg = null;
          if (rt.arrive(st)) { st.moving = false; break; }
        }
        if (st.moving) { pose(toward, turnK(dt, rt.boost)); animPerson(p, dt, true, 1 + (rt.boost - 1) * 0.4); return; }
      }
      rt.ease = 0;
      pose(st.face, turnK(dt, 1));
      animPerson(p, dt, false);
    },
  };
  function pose(toward: V3 | null, k: number) {
    const n = st.cur.clone().normalize();
    p.position.copy(n).multiplyScalar(W.r + st.h - 0.01);
    if (toward) {
      const f = toward.clone().normalize().sub(n).projectOnPlane(n);
      if (f.lengthSq() < 1e-12) return;
      basisQ(n, f.normalize(), tq);
    } else {
      const f = tf.set(0, 0, 1).applyQuaternion(p.quaternion).projectOnPlane(n);
      if (f.lengthSq() < 1e-8) f.set(1, 0, 0).projectOnPlane(n);
      basisQ(n, f.normalize(), tq);
    }
    if (k < 1) p.quaternion.slerp(tq, k); else p.quaternion.copy(tq);
  }
  W.g.add(p);
  list.push(st);
  return st;
}

export function walkerP(list: Walker[], W: PathWorld, p: THREE.Group, speed = 1.1, opt: { loop?: PP[] } = {}): PWalker {
  const rt = new Route<PP>();
  const dir = new V3(0, 0, 1);
  const orient = (fwd: V3, k: number) => {
    const f = fwd.clone().projectOnPlane(st.n);
    if (f.lengthSq() < 1e-8) return;
    basisQ(st.n, f.normalize(), tq);
    if (k < 1) p.quaternion.slerp(tq, k); else p.quaternion.copy(tq);
  };
  const st: PWalker = {
    W, p, speed, moving: false, wait: 0, loop: opt.loop || null, face: null, slowK: 1, slowT: 1, push: new V3(), avoid: new V3(), hero: !opt.loop, held: false,
    cur: new V3(), n: new V3(0, 1, 0),
    get busy() { return rt.pts.length > 0 && !st.loop; },
    get boost() { return rt.boost; },
    place(pt, faceV) {
      if (st.held) { rt.pend = { pt, face: faceV || null, pts: [], done: null }; return; }
      st.cur.copy(pt.p); st.n.copy(pt.n).normalize(); rt.pts = []; rt.done = null; rt.rush = 0; rt.boost = 1; rt.ease = 0; st.face = faceV || null; st.wait = 0; st.avoid.set(0, 0, 0);
      p.position.copy(st.cur);
      orient(faceV ? faceV.clone().sub(st.cur) : dir, 1);
    },
    go(pts, d) {
      if (st.held && rt.pend) { rt.pend.pts = pts.slice(); rt.pend.done = d || null; return; }
      rt.pts = pts.slice(); st.wait = 0; rt.done = d || null; st.face = null;
    },
    gap() {
      if (!rt.pend) return -1;
      let a = st.cur, l = 0;
      for (const t of [...rt.pts, rt.pend.pt]) { l += a.distanceTo(t.p); a = t.p; }
      return l;
    },
    settle(cut) {
      const q = rt.pend;
      if (!q) return;
      if (cut) {
        rt.pend = null;
        // set off in the direction of the walk, not where he last looked
        const to = q.pts.find((t) => t.p.distanceToSquared(q.pt.p) > 1e-4);
        st.place(q.pt, q.face ?? (to ? to.p : null));
        if (q.pts.length) st.go(q.pts, q.done || undefined);
        return;
      }
      rt.join(st, st.gap(), (t) => ({ ...t, w: 0, f: null }));
    },
    update(dt) {
      if (!rt.pts.length && st.loop && st.wait <= 0) st.go(st.loop as PP[]);
      st.moving = false;
      if (st.wait > 0) st.wait -= dt;
      else if (rt.pts.length) {
        let step = rt.step(st, dt, st.cur.distanceTo(rt.pts[0]!.p));
        const ride = rt.pts[0]!.ride;
        st.moving = true;
        for (let guard = 0; rt.pts.length && guard < 12; guard++) {
          const tg = rt.pts[0]!, d = tg.p.clone().sub(st.cur), len = d.length();
          if (len > step) {
            d.divideScalar(len);
            st.cur.addScaledVector(d, step);
            st.n.lerp(tg.n, clamp(step / len, 0, 1)).normalize();
            if (!tg.ride) dir.copy(d);
            break;
          }
          step -= len;
          st.cur.copy(tg.p); st.n.copy(tg.n).normalize();
          if (rt.arrive(st)) { st.moving = false; break; }
        }
        p.position.copy(st.cur);
        if (st.moving) {
          if (ride) { animPerson(p, dt, false); return; }
          orient(dir, turnK(dt, rt.boost));
          animPerson(p, dt, true, 1 + (rt.boost - 1) * 0.4);
          return;
        }
      }
      rt.ease = 0;
      p.position.copy(st.cur);
      if (st.face) orient(st.face.clone().sub(st.cur), turnK(dt, 1));
      animPerson(p, dt, false);
    },
  };
  W.g.add(p);
  list.push(st);
  return st;
}

/** Nobody walks through anybody. Runs after every walker has moved. */
export function avoidPass(L: Walker[], dt: number): void {
  const up = new V3(), fa = new V3(), d = new V3(), n = new V3(), right = new V3(), fb = new V3();
  for (const w of L) { w.push.set(0, 0, 0); w.slowT = 1; }
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i]!, b = L[j]!;
    if (a.W !== b.W || !a.p.visible || !b.p.visible) continue;
    const R = (0.4 * ((a.p.scale.x + b.p.scale.x) / 2)) / 0.5;
    d.copy(a.p.position).sub(b.p.position);
    up.set(0, 1, 0).applyQuaternion(a.p.quaternion);
    d.projectOnPlane(up);
    const dist = d.length();
    if (dist > R * 1.8 || dist < 1e-5) continue;
    n.copy(d).divideScalar(dist);
    fa.set(0, 0, 1).applyQuaternion(a.p.quaternion).projectOnPlane(up).normalize();
    if (Math.abs(n.dot(fa)) > 0.6) { right.crossVectors(up, fa).normalize(); n.addScaledVector(right, 0.8).normalize(); }
    const k = Math.max(0, (R - dist) / R) + (dist < R * 1.8 ? 0.15 * (1 - dist / (R * 1.8)) : 0);
    const wa = a.hero ? (a.moving ? 0.15 : 0.5) : 1, wb = b.hero ? (b.moving ? 0.15 : 0.5) : 1, s = wa + wb;
    a.push.addScaledVector(n, (R * k * wa) / s * 2);
    b.push.addScaledVector(n, (-R * k * wb) / s * 2);
    fb.set(0, 0, 1).applyQuaternion(b.p.quaternion);
    if (b.moving && fb.dot(n) > 0.3 && dist < R * 1.6) b.slowT = Math.min(b.slowT, b.hero ? 0.8 : 0.35);
    fb.set(0, 0, 1).applyQuaternion(a.p.quaternion);
    if (a.moving && fb.dot(n) < -0.3 && dist < R * 1.6) a.slowT = Math.min(a.slowT, a.hero ? 0.8 : 0.35);
  }
  const k = 1 - Math.exp(-dt * 7), k2 = 1 - Math.exp(-dt * 5);
  for (const w of L) { w.avoid.lerp(w.push, k); w.p.position.add(w.avoid); w.slowK = lerp(w.slowK, w.slowT, k2); }
}
