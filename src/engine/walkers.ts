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
  bounce: number;
  update(dt: number): void;
}
export interface SWalker extends Walker { W: SphereWorld; cur: V3; h: number; place(pt: LL, faceV?: V3 | null): void; go(pts: LL[], done?: () => void): void }
export interface PWalker extends Walker { W: PathWorld; cur: V3; n: V3; place(pt: PP, faceV?: V3 | null): void; go(pts: PP[], done?: () => void): void }

const m4 = new THREE.Matrix4(), tq = new THREE.Quaternion(), tf = new V3(), tr = new V3();
function basisQ(n: V3, f: V3, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromRotationMatrix(m4.makeBasis(tr.crossVectors(n, f), n, f));
}

export function walker(list: Walker[], W: SphereWorld, p: THREE.Group, speed = 1.1, opt: { loop?: LL[]; bounce?: number } = {}): SWalker {
  let route: LL[] = [], seg: { h0: number; tot: number } | null = null, done: (() => void) | null = null;
  const st: SWalker = {
    W, p, speed, moving: false, wait: 0, loop: opt.loop || null, face: null, slowK: 1, slowT: 1, push: new V3(), avoid: new V3(), hero: !opt.loop, bounce: opt.bounce || 0,
    cur: unit(0, 0), h: 0,
    place(pt, faceV) { st.cur = pt.v.clone(); st.h = pt.h || 0; route = []; seg = null; st.face = faceV || null; done = null; st.wait = 0; pose(faceV || null, false); },
    go(pts, d) { route = pts.slice(); seg = null; st.wait = 0; done = d || null; st.face = null; },
    update(dt) {
      if (!route.length && st.loop && st.wait <= 0) st.go(st.loop as LL[]);
      if (st.wait > 0) { st.wait -= dt; st.moving = false; }
      else if (route.length) {
        const tg = route[0]!;
        if (!seg) seg = { h0: st.h, tot: Math.max(1e-4, st.cur.angleTo(tg.v)) };
        const step = (st.speed * st.slowK * dt) / W.r, left = st.cur.angleTo(tg.v);
        if (left <= step) {
          st.cur.copy(tg.v); st.h = tg.h || 0; st.wait = tg.w || 0; st.face = tg.f || null; route.shift(); seg = null;
          if (!route.length && done) { const d = done; done = null; d(); }
        } else {
          const ax = new V3().crossVectors(st.cur, tg.v).normalize(), next = st.cur.clone().applyAxisAngle(ax, step);
          st.h = lerp(seg.h0, tg.h || 0, clamp(1 - (left - step) / seg.tot, 0, 1));
          pose(next, true);
          st.cur.copy(next);
          st.moving = true;
          animPerson(p, dt, true, st.bounce);
          return;
        }
      } else st.moving = false;
      pose(st.face, true);
      animPerson(p, dt, false, st.bounce);
    },
  };
  function pose(toward: V3 | null, smooth: boolean) {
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
    if (smooth) p.quaternion.slerp(tq, 0.16); else p.quaternion.copy(tq);
  }
  W.g.add(p);
  list.push(st);
  return st;
}

export function walkerP(list: Walker[], W: PathWorld, p: THREE.Group, speed = 1.1, opt: { loop?: PP[]; bounce?: number } = {}): PWalker {
  let route: PP[] = [], done: (() => void) | null = null;
  const dir = new V3(0, 0, 1);
  const orient = (fwd: V3, smooth: boolean) => {
    const f = fwd.clone().projectOnPlane(st.n);
    if (f.lengthSq() < 1e-8) return;
    basisQ(st.n, f.normalize(), tq);
    if (smooth) p.quaternion.slerp(tq, 0.16); else p.quaternion.copy(tq);
  };
  const st: PWalker = {
    W, p, speed, moving: false, wait: 0, loop: opt.loop || null, face: null, slowK: 1, slowT: 1, push: new V3(), avoid: new V3(), hero: !opt.loop, bounce: opt.bounce || 0,
    cur: new V3(), n: new V3(0, 1, 0),
    place(pt, faceV) {
      st.cur.copy(pt.p); st.n.copy(pt.n).normalize(); route = []; done = null; st.face = faceV || null; st.wait = 0;
      p.position.copy(st.cur);
      orient(faceV ? faceV.clone().sub(st.cur) : dir, false);
    },
    go(pts, d) { route = pts.slice(); st.wait = 0; done = d || null; st.face = null; },
    update(dt) {
      if (!route.length && st.loop && st.wait <= 0) st.go(st.loop as PP[]);
      if (st.wait > 0) { st.wait -= dt; st.moving = false; }
      else if (route.length) {
        const tg = route[0]!, d = tg.p.clone().sub(st.cur), len = d.length(), step = st.speed * st.slowK * dt;
        if (len <= step) {
          st.cur.copy(tg.p); st.n.copy(tg.n).normalize(); st.wait = tg.w; st.face = tg.f; route.shift();
          if (!route.length && done) { const f = done; done = null; f(); }
        } else {
          d.normalize();
          st.cur.addScaledVector(d, step);
          st.n.lerp(tg.n, clamp(step / len, 0, 1)).normalize();
          p.position.copy(st.cur);
          st.moving = true;
          if (tg.ride) { animPerson(p, dt, false, st.bounce); return; }
          dir.copy(d);
          orient(d, true);
          animPerson(p, dt, true, st.bounce);
          return;
        }
      } else st.moving = false;
      p.position.copy(st.cur);
      if (st.face) orient(st.face.clone().sub(st.cur), true);
      animPerson(p, dt, false, st.bounce);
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
