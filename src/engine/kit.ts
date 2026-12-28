/**
 * The world-building kit. One Kit per world: it owns the world's scene, its
 * registries (glows, lights, ink exclusions, skinned meshes), its update
 * callbacks and its walkers, and it hands out the small set of helpers every
 * world is written with: boxes, cylinders, cones, spheres, signs, plants,
 * trees, lamps, wires, clouds, and the two kinds of world (a small sphere, or
 * free-form ground with paths). `bake()` merges static geometry per material
 * and records camera colliders.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { breathe } from './breathe.ts';
import { LAMPM, WINM, newReg, type Reg } from './core.ts';
import { tone, BUILDING, INKS } from './palette.ts';
import { text } from './text.ts';
import type { Walker } from './walkers.ts';
import type { Board } from './boards.ts';

export const V3 = THREE.Vector3;
export type V3 = THREE.Vector3;
export const D2R = Math.PI / 180;
export const UP = new THREE.Vector3(0, 1, 0);

// ---------- math ----------
export const sm = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
export function vn(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = sm(x - X), fy = sm(y - Y), fz = sm(z - Z), v = (i: number, j: number, k: number) => hash(X + i, Y + j, Z + k);
  return lerp(lerp(lerp(v(0, 0, 0), v(1, 0, 0), fx), lerp(v(0, 1, 0), v(1, 1, 0), fx), fy), lerp(lerp(v(0, 0, 1), v(1, 0, 1), fx), lerp(v(0, 1, 1), v(1, 1, 1), fx), fy), fz);
}
export const fbm = (x: number, y: number, z: number, o = 3) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f, z * f); f *= 2; a *= 0.5; } return s; };
export const latOf = (v: V3) => Math.asin(clamp(v.y, -1, 1)) / D2R;
export const lonOf = (v: V3) => Math.atan2(-v.z, v.x) / D2R;
export const unit = (lat: number, lon: number) => { const la = lat * D2R, lo = lon * D2R; return new V3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)); };
export const angDeg = (a: V3, b: V3) => a.angleTo(b) / D2R;
export const lonD = (a: number, b: number) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

// ---------- cel materials (shared by every world) ----------
const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 255]), 2, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();
export const gradientMap = GRAD;
const MC = new Map<number, THREE.MeshToonMaterial>();
const SHARED = new Set<THREE.Material>();
export function mat(c: number): THREE.MeshToonMaterial {
  let m = MC.get(c);
  if (!m) { m = new THREE.MeshToonMaterial({ color: tone(c), gradientMap: GRAD }); MC.set(c, m); SHARED.add(m); }
  return m;
}
export const toonMat = (o: THREE.MeshToonMaterialParameters) => new THREE.MeshToonMaterial({ gradientMap: GRAD, ...o });
export type MatLike = number | THREE.Material;
const M = (c: MatLike): THREE.Material => (typeof c === 'number' ? mat(c) : c);

// ---------- worlds ----------
export interface Col { inv: THREE.Matrix4; box: THREE.Box3; p: V3 }
export interface WorldBase { g: THREE.Group; r: number; cols: Col[]; noSky: boolean; mesh: THREE.Mesh | null; kind: 'sphere' | 'path' }
export interface SphereWorld extends WorldBase {
  kind: 'sphere';
  colorFn: (v: V3, lat: number, lon: number) => number;
  surf(lat: number, lon: number, h?: number): V3;
  orient(o: THREE.Object3D, n: V3, faceV?: V3 | null): void;
  put<T extends THREE.Object3D>(o: T, lat: number, lon: number, opt?: { h?: number; face?: [number, number]; yaw?: number }): T;
  grass(n?: number, test?: (u: V3, lat: number, lon: number) => boolean): THREE.InstancedMesh;
}
export interface PathWorld extends WorldBase {
  kind: 'path';
  at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, yaw?: number): T;
  atN<T extends THREE.Object3D>(o: T, p: V3, n: V3, fwd?: V3): T;
}
export type World = SphereWorld | PathWorld;

export interface SignOpts {
  size?: number; fg?: string; sub?: string; bg?: string | null; edge?: string; pw?: number; ph?: number; post?: number; depth?: number; frame?: number;
  draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void; ty?: number;
}

export type Upd = (dt: number, t: number) => void;
/** What a tap on something does: open `href`, or run `act`. While `busy`, a tap goes through it. */
export interface Tap { label: string; href?: string; act?: () => void; busy?: () => boolean }
export interface Glint { o: THREE.Mesh; t: number; done: () => boolean }

export class Kit {
  readonly scene = new THREE.Scene();
  readonly reg: Reg = newReg();
  readonly upd: Upd[] = [];
  readonly late: ((dt: number) => void)[] = [];
  readonly picks: THREE.Object3D[] = [];
  readonly walkers: Walker[] = [];
  readonly base: string;
  readonly reducedMotion: boolean;
  private seed = 1;
  private readonly flat = new Map<string, THREE.MeshBasicMaterial>();
  /** things a world can ask the app to do */
  readonly actions: { home?: () => void; board?: (b: Board) => void } = {};
  readonly boards: Board[] = [];
  /** small stars that twinkle now and then on things worth a tap */
  readonly glints: Glint[] = [];

  constructor(base: string, reducedMotion: boolean) {
    this.base = base;
    this.reducedMotion = reducedMotion;
  }

  // ---------- random ----------
  setSeed = (s: number) => { this.seed = s; };
  rnd = () => { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; };
  pick = <T>(a: readonly T[]): T => a[(this.rnd() * a.length) | 0]!;

  // ---------- primitives ----------
  mesh = (g: THREE.BufferGeometry, m: MatLike, p?: THREE.Object3D | null) => {
    const k = new THREE.Mesh(g, M(m));
    k.castShadow = k.receiveShadow = true;
    if (p) p.add(k);
    return k;
  };
  G = (p?: THREE.Object3D | null) => { const g = new THREE.Group(); if (p) p.add(g); return g; };
  B = (w: number, h: number, d: number, c: MatLike, x = 0, y = 0, z = 0, p?: THREE.Object3D | null) => { const k = this.mesh(new THREE.BoxGeometry(w, h, d), c, p); k.position.set(x, y + h / 2, z); return k; };
  Cy = (rt: number, rb: number, h: number, c: MatLike, x = 0, y = 0, z = 0, p?: THREE.Object3D | null, s = 10) => { const k = this.mesh(new THREE.CylinderGeometry(rt, rb, h, s), c, p); k.position.set(x, y + h / 2, z); return k; };
  Co = (r: number, h: number, c: MatLike, x = 0, y = 0, z = 0, p?: THREE.Object3D | null, s = 8) => { const k = this.mesh(new THREE.ConeGeometry(r, h, s), c, p); k.position.set(x, y + h / 2, z); return k; };
  Sp = (r: number, c: MatLike, x = 0, y = 0, z = 0, p?: THREE.Object3D | null, d = 2) => { const k = this.mesh(new THREE.IcosahedronGeometry(r, d), c, p); k.position.set(x, y, z); return k; };
  To = (r: number, tube: number, c: MatLike, p?: THREE.Object3D | null, rs = 8, ts = 32, arc = Math.PI * 2) => this.mesh(new THREE.TorusGeometry(r, tube, rs, ts, arc), c, p);
  dyn = <T extends THREE.Object3D>(g: T): T => { g.userData.dyn = true; return g; };
  nocol = <T extends THREE.Object3D>(g: T): T => { g.userData.nocol = true; return g; };
  nopass = <T extends THREE.Object3D>(o: T): T => { this.reg.nopass.push(o); return o; };
  onUpdate = (f: Upd) => { this.upd.push(f); };

  glow = (p: THREE.Object3D, r = 0.6, x = 0, y = 0.02, z = 0, col = 0xffc977) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    p.add(m);
    this.reg.glows.push(m);
    this.nopass(m);
    return m;
  };
  pointLight = (p: THREE.Object3D, i = 1.2, dist = 3.2, col = 0xffc977, x = 0, y = 0, z = 0) => {
    const L = new THREE.PointLight(col, i, dist, 2);
    L.userData.i = i;
    L.position.set(x, y, z);
    p.add(L);
    this.reg.plights.push(L);
    return L;
  };
  /** Opaque unlit colour that never animates: shared by colour and merged by bake (neon, sign boards). */
  neon = (c: number | string): THREE.MeshBasicMaterial => {
    const key = String(c);
    let m = this.flat.get(key);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c) }); m.userData.merge = true; this.flat.set(key, m); }
    return m;
  };
  /** Flat unlit colour (screens, neon, emissive bits). Not shared, so it can animate. */
  basic = (c: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });

  // ---------- canvas art (posters, screens, pixel art) ----------
  canvasTex = (pw: number, ph: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, bg: string | null = null) => {
    const cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    const g = cv.getContext('2d')!;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, pw, ph); }
    draw(g, pw, ph);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ---------- world text ----------
  /** Text lines laid out like a sign: first line big, the rest smaller. Returns a group centred at 0. */
  lines = (lines: string | string[], w: number, h: number, o: SignOpts = {}) => {
    const L = (Array.isArray(lines) ? lines : [lines]).filter((s) => s !== undefined);
    const g = this.G();
    const pw = o.pw ?? Math.round(Math.min(1024, (320 * w) / h)), ph = o.ph ?? Math.round((pw * h) / w);
    const bigPx = o.size ?? Math.round(ph * 0.42), smallPx = Math.round(bigPx * 0.5), gapPx = bigPx * 0.18;
    const k = h / ph, fitW = w * (1 - 30 / pw);
    const tot = bigPx + (L.length - 1) * (smallPx + gapPx);
    let y = (o.ty ?? ph / 2) - tot / 2 + bigPx / 2;
    L.forEach((s, i) => {
      const sz = (i ? smallPx : bigPx) * k;
      if (s) {
        const t = text(s, sz * (i && /[\u0A80-\u0AFF]/.test(s) ? 1.45 : 0.92), { color: i ? (o.sub ?? INKS.sub) : (o.fg ?? INKS.teal), fitW });
        t.position.y = (ph / 2 - y) * k;
        g.add(t);
        this.nopass(t);
      }
      y += (i ? smallPx : bigPx) / 2 + gapPx + smallPx / 2;
    });
    return g;
  };
  sign = (lines: string | string[], w: number, h: number, o: SignOpts = {}, p?: THREE.Object3D | null) => {
    const g = this.G(p), inner = this.G(g);
    inner.position.y = (o.post || 0) + h / 2;
    const depth = o.depth || 0.05;
    if (o.bg !== null) {
      const fm = o.draw
        ? new THREE.MeshBasicMaterial({ map: this.canvasTex(o.pw ?? 512, o.ph ?? Math.round(((o.pw ?? 512) * h) / w), o.draw, o.bg ?? '#e7e1cf') })
        : this.neon(o.bg ?? '#e7e1cf');
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fm);
      face.position.z = depth / 2 + 0.004;
      inner.add(face);
    }
    const tl = this.lines(lines, w, h, o);
    tl.position.z = depth / 2 + 0.008;
    inner.add(tl);
    this.B(w + 0.04, h + 0.04, depth, o.frame ?? 0xcfc9b6, 0, -(h + 0.04) / 2, 0, inner);
    if (o.post) {
      this.B(0.04, o.post, 0.04, 0x4a5257, -w * 0.35, 0, 0, g);
      if (w > 0.5) this.B(0.04, o.post, 0.04, 0x4a5257, w * 0.35, 0, 0, g);
    }
    return g;
  };
  /** Make an object tappable: opens `href` (or runs `act`). `pad` makes small things easier to hit. */
  tappable = <T extends THREE.Object3D>(o: T, label: string, href?: string, act?: () => void, pad = 0.06): T => {
    o.userData.tap = { label, href, act } satisfies Tap;
    // an invisible hit box, so baking the visible parts can't break the tap
    o.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), bx = new THREE.Box3(), m4 = new THREE.Matrix4();
    o.traverse((x) => {
      const me = x as THREE.Mesh;
      if (!me.isMesh || x instanceof THREE.InstancedMesh || (me as unknown as { isTroikaText?: boolean }).isTroikaText || 'textRenderInfo' in me || me.userData.lettering) return;
      me.geometry.computeBoundingBox();
      bx.union(me.geometry.boundingBox!.clone().applyMatrix4(m4.multiplyMatrices(inv, x.matrixWorld)));
    });
    if (!bx.isEmpty()) {
      const sz = bx.getSize(new V3()).addScalar(pad), hit = new THREE.Mesh(new THREE.BoxGeometry(sz.x, sz.y, sz.z), new THREE.MeshBasicMaterial({ visible: false }));
      bx.getCenter(hit.position);
      o.add(hit);
    }
    this.picks.push(o);
    return o;
  };

  /** A small star that twinkles at x,y,z of `p` until `done`. */
  glint = (p: THREE.Object3D, x: number, y: number, z: number, done: () => boolean, s = 1) => {
    const sh = new THREE.Shape(), R = 0.09 * s, r = 0.018 * s;
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r : R; if (i) sh.lineTo(Math.sin(a) * q, Math.cos(a) * q); else sh.moveTo(0, q); }
    const o = this.nopass(new THREE.Mesh(new THREE.ShapeGeometry(sh), this.basic(0xfff6d8, { fog: false })));
    o.position.set(x, y, z);
    this.dyn(o).userData.glint = true;
    p.add(o);
    this.glints.push({ o, t: this.glints.length * 1.7, done });
  };
  /** counts the stops of a visit, so a surprise answers once at each stop */
  stop = 0;
  /**
   * A small surprise: tapping `o` runs `f` with p going 0 → 1 over `dur`
   * seconds, then once more with 0 to put everything back. It answers once at
   * each stop: the next tap there goes through and moves on, so nobody gets
   * stuck tapping the same thing. `start` runs when it begins.
   */
  surprise = (o: THREE.Object3D, label: string, dur: number, f: (p: number, dt: number) => void, c: { pad?: number; start?: () => void; glint?: [number, number, number]; size?: number } = {}) => {
    let p = -1, at = -1;
    this.tappable(o, label, undefined, () => { if (p < 0) { p = 0; at = this.stop; c.start?.(); } }, c.pad);
    (o.userData.tap as Tap).busy = () => p >= 0 || at === this.stop;
    if (c.glint) this.glint(o, ...c.glint, () => at >= 0, c.size);
    this.onUpdate((dt) => {
      if (p < 0) return;
      p = Math.min(1, p + dt / dur);
      f(p, dt);
      if (p >= 1) { p = -1; f(0, 0); }
    });
  };
  /** An unseen box to tap, for things that are baked or made of many parts. */
  spot = (p: THREE.Object3D, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Group => {
    const g = this.G(p), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    g.position.set(x, y, z);
    g.userData.spot = true;
    g.add(m);
    return g;
  };
  /**
   * A handful of bits thrown up from a point: call the result with p from 0
   * (nothing) to 1 (gone again). One draw call. `place` moves it and picks
   * new colours, so several things can share one.
   */
  burst = (parent: THREE.Object3D, o: { cols: number[]; n?: number; size?: number; geo?: THREE.BufferGeometry; wide?: number; up?: number; fall?: number; /** how far apart they already are when it starts, 0 to 1 */ from?: number }) => {
    const n = o.n ?? 16, wide = o.wide ?? 0.7, up = o.up ?? 1.5, fall = o.fall ?? 1.3, size = o.size ?? 0.045, from = o.from ?? 0;
    const im = new THREE.InstancedMesh(o.geo ?? new THREE.IcosahedronGeometry(1, 0), this.basic(0xffffff, { side: THREE.DoubleSide }), n);
    im.frustumCulled = false;
    im.count = 0;
    const paint = (cols: number[]) => { const c = new THREE.Color(); for (let i = 0; i < n; i++) im.setColorAt(i, c.setHex(cols[i % cols.length]!)); im.instanceColor!.needsUpdate = true; };
    paint(o.cols);
    // spread evenly round the circle, by the golden angle; the world's own random row is left alone
    const bits = Array.from({ length: n }, (_, i) => { const a = i * 2.4, f = ((i * 0.618) % 1); return { x: Math.cos(a) * (0.35 + f * 0.65) * wide, z: Math.sin(a) * (0.35 + f * 0.65) * wide, y: 0.7 + ((i * 0.382) % 1) * 0.6, s: 0.7 + f * 0.6, t: ((i * 0.27) % 1) * 0.25 }; });
    this.dyn(im);
    this.nopass(im);
    parent.add(im);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), sv = new V3();
    const run = (p: number) => {
      im.count = p > 0 ? n : 0;
      if (!p) return;
      bits.forEach((b, i) => {
        const k = clamp((p - b.t) / 0.75, 0, 1), s = size * b.s * Math.min(1, k * 8) * (1 - k * k * k);
        const w = from + (1 - from) * k;
        v.set(b.x * w, up * b.y * (k * 2 - k * k * fall), b.z * w);
        im.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(k * 5 + i, k * 4, i)), sv.setScalar(s)));
      });
      im.instanceMatrix.needsUpdate = true;
    };
    return Object.assign(run, { o: im, paint, place: (host: THREE.Object3D, x: number, y: number, z: number) => { host.add(im); im.position.set(x, y, z); } });
  };

  // ---------- worlds ----------
  world = (radius: number, colorFn: (v: V3, lat: number, lon: number) => number, parent: THREE.Object3D = this.scene, detail = 5): SphereWorld => {
    const g = this.G(parent), geo = new THREE.IcosahedronGeometry(radius, detail), pos = geo.attributes.position!, col = new Float32Array(pos.count * 3), v = new V3(), c = new THREE.Color(), a = new V3();
    for (let f = 0; f < pos.count; f += 3) {
      v.set(0, 0, 0);
      for (let k = 0; k < 3; k++) v.add(a.fromBufferAttribute(pos, f + k));
      v.normalize();
      c.copy(tone(colorFn(v, latOf(v), lonOf(v))));
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD }));
    m.receiveShadow = true;
    g.add(m);
    const W: SphereWorld = {
      kind: 'sphere', g, r: radius, mesh: m, colorFn, cols: [], noSky: false,
      surf: (lat, lon, h = 0) => unit(lat, lon).multiplyScalar(radius + h),
      orient: (o, n, faceV) => {
        const f = (faceV || n.clone().add(new V3(0, -1, 0).projectOnPlane(n).normalize())).clone().sub(n).projectOnPlane(n);
        if (f.lengthSq() < 1e-8) f.set(1, 0, 0).projectOnPlane(n);
        f.normalize();
        o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n, f), n, f));
      },
      put: (o, lat, lon, opt = {}) => {
        const n = unit(lat, lon);
        o.position.copy(n).multiplyScalar(radius + (opt.h || 0) - 0.02);
        W.orient(o, n, opt.face ? unit(opt.face[0], opt.face[1]) : null);
        if (opt.yaw) o.rotateY(opt.yaw * D2R);
        g.add(o);
        return o;
      },
      grass: (n = 1500, test) => {
        const geo2 = new THREE.ConeGeometry(0.03, 0.14, 3);
        geo2.translate(0, 0.07, 0);
        const im = new THREE.InstancedMesh(geo2, mat(0x5f9e55), n);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), q2 = new THREE.Quaternion(), cc = new THREE.Color();
        let k = 0;
        for (let i = 0; i < n * 8 && k < n; i++) {
          const u = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
          const ok = test ? test(u, latOf(u), lonOf(u)) : (cc.setHex(colorFn(u, latOf(u), lonOf(u))), cc.g > cc.r * 1.12 && cc.g > cc.b * 1.12);
          if (!ok) continue;
          q.setFromUnitVectors(UP, u);
          q.multiply(q2.setFromAxisAngle(UP, Math.random() * 6));
          const sc = 0.7 + Math.random() * 0.9;
          s.set(sc, sc, sc);
          m4.compose(u.clone().multiplyScalar(radius - 0.01), q, s);
          im.setMatrixAt(k++, m4);
        }
        im.count = k;
        im.receiveShadow = true;
        g.add(im);
        return im;
      },
    };
    return W;
  };
  pathWorld = (r: number, o: { parent?: THREE.Object3D; noSky?: boolean } = {}): PathWorld => {
    const g = this.G(o.parent || this.scene);
    const W: PathWorld = {
      kind: 'path', g, r, cols: [], mesh: null, noSky: !!o.noSky,
      at: (obj, x, y, z, yaw = 0) => { obj.position.set(x, y, z); obj.rotation.set(0, yaw * D2R, 0); g.add(obj); return obj; },
      atN: (obj, p, n, fwd) => {
        n = n.clone().normalize();
        let f = (fwd || new V3(0, 0, 1)).clone().projectOnPlane(n);
        if (f.lengthSq() < 1e-6) f = new V3(1, 0, 0).projectOnPlane(n);
        f.normalize();
        obj.position.copy(p);
        obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n, f), n, f));
        g.add(obj);
        return obj;
      },
    };
    return W;
  };

  /**
   * Merge static meshes per material (one draw call per colour) and record
   * camera colliders for tall groups. Groups with a dynamic descendant (a
   * character, anything animated) and groups marked nocol are left alone.
   */
  bake = async (W: World) => {
    const g = W.g, m = W.mesh;
    g.updateMatrixWorld(true);
    const hasDyn = (o: THREE.Object3D) => { let d = false; o.traverse((x) => { if (x.userData.dyn && !x.userData.glint) d = true; }); return d; };
    for (const c of [...g.children]) {
      await breathe();
      if (!(c as THREE.Group).isGroup || c.userData.dyn || c.userData.nocol || hasDyn(c)) continue;
      const ci = new THREE.Matrix4().copy(c.matrixWorld).invert(), bx = new THREE.Box3(), m4 = new THREE.Matrix4();
      c.traverse((o) => {
        const me = o as THREE.Mesh;
        if (!me.isMesh || !me.geometry || o instanceof THREE.InstancedMesh || o.parent?.userData.spot) return;
        if (!me.geometry.boundingBox) me.geometry.computeBoundingBox();
        bx.union(me.geometry.boundingBox!.clone().applyMatrix4(m4.multiplyMatrices(ci, o.matrixWorld)));
      });
      const sz = bx.getSize(new V3());
      if (sz.y > 0.7 && Math.max(sz.x, sz.z) > 0.6 && bx.min.y < 0.3) { c.updateMatrix(); W.cols.push({ inv: c.matrix.clone().invert(), box: bx, p: c.position.clone() }); }
    }
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), buckets = new Map<THREE.Material, THREE.BufferGeometry[]>(), kill: THREE.Object3D[] = [];
    const all: THREE.Object3D[] = [];
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o); });
    const take = (o: THREE.Object3D) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh || o === m || o instanceof THREE.InstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || o.userData.keep) return;
      let p: THREE.Object3D | null = o;
      while (p && p !== g) { if (p.userData.dyn || p.userData.keep) return; p = p.parent; }
      const mt = me.material as THREE.Material;
      if (Array.isArray(me.material) || !((mt as THREE.MeshToonMaterial).isMeshToonMaterial || mt === WINM || mt === LAMPM || mt.userData.merge) || (mt as THREE.MeshToonMaterial).vertexColors || mt.transparent) return;
      if (this.reg.nopass.includes(o)) return;
      const geo = me.geometry.index ? me.geometry.toNonIndexed() : me.geometry.clone();
      for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a);
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!buckets.has(mt)) buckets.set(mt, []);
      buckets.get(mt)!.push(geo);
      kill.push(o);
    };
    for (const o of all) { take(o); await breathe(); }
    for (const o of kill) { o.parent!.remove(o); const gg = (o as THREE.Mesh).geometry; if (!gg.userData.shared) gg.dispose(); }
    for (const [mt, arr] of buckets) {
      await breathe();
      const mg = mergeGeometries(arr);
      for (const a of arr) a.dispose();
      if (!mg) continue;
      const mm = new THREE.Mesh(mg, mt);
      mm.castShadow = !!(mt as THREE.MeshToonMaterial).isMeshToonMaterial;
      mm.receiveShadow = true;
      g.add(mm);
    }
  };

  // ---------- props ----------
  plant = (c = 0x4f9a55, s = 1) => {
    const g = this.G();
    this.Cy(0.09 * s, 0.07 * s, 0.12 * s, 0xb0705a, 0, 0, 0, g, 8);
    for (let i = 0; i < 5; i++) { const l = this.Co(0.05 * s, 0.26 * s, c, 0, 0.1 * s, 0, g, 4); l.scale.z = 0.35; l.rotation.set(Math.cos(i * 1.3) * 0.5, i * 1.3, Math.sin(i * 1.3) * 0.5); }
    return g;
  };
  tree = (kind: 'neem' | 'palm' | 'pine' | 'blossom' = 'neem', s = 1) => {
    const g = this.G(), { Cy, Co, Sp } = this;
    if (kind === 'palm') {
      for (let i = 0; i < 6; i++) Cy(0.045, 0.055, 0.22, 0x9c7448, i * 0.035, i * 0.2, 0, g, 6);
      for (let i = 0; i < 7; i++) { const l = Co(0.08, 0.75, 0x4f9a55, 0, 0, 0, g, 4); l.scale.set(1, 1, 0.22); l.position.set(0.28 * Math.cos(i) + 0.2, 1.3, 0.28 * Math.sin(i)); l.rotation.set(Math.sin(i) * 1.5, 0, -Math.cos(i) * 1.5); }
    } else if (kind === 'pine') {
      Cy(0.05, 0.07, 0.35, 0x6b4a2f, 0, 0, 0, g, 6); Co(0.42, 0.65, 0x3f7d55, 0, 0.25, 0, g, 7); Co(0.32, 0.55, 0x4c8f5a, 0, 0.6, 0, g, 7); Co(0.2, 0.4, 0x5aa066, 0, 0.92, 0, g, 7);
    } else if (kind === 'blossom') {
      Cy(0.05, 0.08, 0.5, 0x6b4a3a, 0, 0, 0, g, 6); Sp(0.38, 0xf2b0c6, 0, 0.75, 0, g, 1); Sp(0.27, 0xf7cadb, 0.2, 0.92, 0.07, g, 1);
    } else {
      Cy(0.06, 0.1, 0.6, 0x6b4a2f, 0, 0, 0, g, 6); Sp(0.42, 0x4f8f4a, 0, 0.9, 0, g, 1); Sp(0.32, 0x5f9e55, 0.27, 1.02, 0.1, g, 1); Sp(0.3, 0x6aa85e, -0.22, 1.08, -0.1, g, 1);
    }
    g.scale.setScalar(s);
    return g;
  };
  smoke = (p: THREE.Object3D, x: number, y: number, z: number, col = 0xffffff, size = 1) => {
    const ms: THREE.Mesh[] = [];
    const geo = new THREE.IcosahedronGeometry(0.06 * size, 0);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false }));
      m.userData.k = i / 6;
      p.add(m);
      ms.push(m);
      this.nopass(m);
    }
    return (dt: number) => ms.forEach((m) => {
      m.userData.k = (m.userData.k + dt * 0.35) % 1;
      const k = m.userData.k as number;
      m.position.set(x + Math.sin(k * 8) * 0.04, y + k * 0.7 * size, z);
      m.scale.setScalar(0.6 + k * 1.6);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.5;
    });
  };
  wire = (W: World, a: V3, b: V3, sag = 0.25, col = 0x1d2226) => {
    const pts: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, p = a.clone().lerp(b, t);
      if (W.kind === 'sphere') p.addScaledVector(p.clone().normalize(), -sag * 4 * t * (1 - t));
      else p.y -= sag * 4 * t * (1 - t);
      pts.push(p);
    }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col }));
    W.g.add(l);
    this.nopass(l);
    return l;
  };
  clouds = (W: SphereWorld, n = 7, h = 4) => {
    const cs: THREE.Group[] = [];
    for (let i = 0; i < n; i++) {
      const g = this.dyn(this.G());
      for (const [x, y, r] of [[0, 0, 0.55], [0.5, 0.08, 0.42], [-0.5, 0.06, 0.4], [0.18, 0.3, 0.38]] as const) this.Sp(r, 0xf4f1e8, x, y, 0, g, 1);
      g.userData.a = Math.random() * 6;
      g.userData.lat = -50 + Math.random() * 100;
      g.userData.h = h + Math.random() * 2;
      W.g.add(g);
      cs.push(g);
    }
    this.onUpdate((dt) => cs.forEach((g) => {
      g.userData.a += dt * 0.02;
      const n = unit(g.userData.lat, g.userData.a / D2R);
      g.position.copy(n).multiplyScalar(W.r + g.userData.h);
      W.orient(g, n, null);
    }));
    return cs;
  };
  lampPost = (pl = false) => {
    const g = this.nocol(this.G()), { Cy, B } = this;
    Cy(0.025, 0.035, 1.35, 0x3d4549, 0, 0, 0, g, 6);
    B(0.32, 0.025, 0.025, 0x3d4549, 0.12, 1.33, 0, g);
    B(0.12, 0.05, 0.09, LAMPM, 0.26, 1.27, 0, g);
    this.glow(g, 0.55, 0.26, 0.02, 0);
    if (pl) this.pointLight(g, 1.2, 3.2, 0xffc977, 0.26, 1.15, 0);
    return g;
  };
  lamp = (W: SphereWorld, lat: number, lon: number, face: [number, number] | null, pl = false) => {
    const g = this.lampPost(pl);
    W.put(g, lat, lon, face ? { face } : {});
    return g;
  };
  building = (o: { w?: number; d?: number; floors?: number; col?: number; shop?: string[] | null; big?: boolean; fg?: string; plants?: number; two?: number; name?: string[] }) => {
    const { G, B, Cy, rnd, pick } = this;
    const g = G(), w = o.w || 1, d = o.d || 0.9, fl = o.floors || 2, F = 0.6, col = o.col || pick(BUILDING);
    const dk = new THREE.Color(col).multiplyScalar(0.82).getHex(), lt = new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.3).getHex();
    B(w, F, d, col, 0, 0, 0, g);
    if (o.shop) {
      B(w * 0.8, F * 0.66, 0.03, 0x8d969a, 0, 0, d / 2, g);
      for (let i = 1; i < 5; i++) B(w * 0.8, 0.012, 0.035, 0x6f777b, 0, i * 0.08, d / 2, g);
      const s = this.sign(o.shop, w * 0.92, 0.22, { size: o.big ? 62 : 80, fg: o.fg || INKS.teal, bg: '#e9e4d4', pw: Math.round(w * 520) }, g);
      s.position.set(0, F * 0.76, d / 2 + 0.03);
      if (rnd() < 0.6) { const aw = B(w * 0.95, 0.03, 0.32, pick([0x4f9c95, 0xc4564a, 0xdcaa3e]), 0, F * 0.66, d / 2 + 0.15, g); aw.rotation.x = 0.25; }
    } else {
      B(0.24, 0.44, 0.03, 0x7d5a3c, 0, 0, d / 2, g);
      B(0.2, 0.22, 0.02, rnd() < 0.4 ? WINM : 0x26323a, -w * 0.25, 0.22, d / 2, g);
    }
    for (let f = 1; f < fl; f++) {
      B(w, F, d, f % 2 && o.two ? o.two : col, 0, f * F, 0, g);
      B(w + 0.02, 0.04, d + 0.02, dk, 0, f * F, 0, g);
      const nw = w > 1 ? 3 : 2;
      for (let i = 0; i < nw; i++) { const x = (i - (nw - 1) / 2) * w / nw; B(0.2, 0.26, 0.02, rnd() < 0.45 ? WINM : 0x26323a, x, f * F + 0.18, d / 2, g); B(0.24, 0.03, 0.06, lt, x, f * F + 0.46, d / 2 + 0.02, g); }
      if (rnd() < 0.5 && !(o.shop && f === 1)) { B(w * 0.9, 0.035, 0.2, 0x7d5a3c, 0, f * F, d / 2 + 0.1, g); B(w * 0.9, 0.12, 0.02, 0x5a4030, 0, f * F + 0.035, d / 2 + 0.2, g); }
      if (rnd() < 0.5) B(0.2, 0.14, 0.12, 0xe7e7e0, w / 2 - 0.14, f * F + 0.1, d / 2 + 0.06, g);
    }
    const top = fl * F;
    B(w + 0.04, 0.06, d + 0.04, lt, 0, top, 0, g);
    if (rnd() < 0.6) Cy(0.09, 0.09, 0.2, 0x2b2f33, w * 0.28, top + 0.06, -d * 0.2, g, 10);
    if (rnd() < 0.4) { const a = G(g); a.position.set(-w * 0.3, top + 0.06, -d * 0.1); Cy(0.012, 0.012, 0.55, 0x3d4549, 0, 0, 0, a, 4); for (let i = 0; i < 3; i++) B(0.34 - i * 0.08, 0.012, 0.012, 0x3d4549, 0, 0.32 + i * 0.08, 0, a); }
    if (o.name) { const s = this.sign(o.name, 0.42, 0.18, { size: 62, fg: INKS.navy, bg: '#e9e4d4', pw: 300 }, g); s.position.set(w * 0.28, 0.36, d / 2 + 0.03); }
    if (o.plants) for (let i = 0; i < o.plants; i++) { const pl = this.plant(pick([0x4f9a55, 0x6db36a, 0x3f8a4a]), 0.8 + rnd() * 0.5); pl.position.set((rnd() - 0.5) * w, 0, d / 2 + 0.14); g.add(pl); }
    return g;
  };
  tower2 = (col: number, h: number, o: { w?: number; d?: number; ant?: boolean } = {}) => {
    const g = this.G(), w = o.w || 0.9, d = o.d || 0.9, { B, Cy, rnd } = this;
    B(w, h, d, col, 0, 0, 0, g);
    for (let f = 0; f < Math.floor(h / 0.42) - 1; f++) B(w + 0.02, 0.13, d + 0.02, rnd() < 0.5 ? WINM : 0x2f3d48, 0, 0.28 + f * 0.42, 0, g);
    B(w + 0.06, 0.07, d + 0.06, 0xdfe3e8, 0, h, 0, g);
    if (o.ant) Cy(0.02, 0.02, 0.5, 0x9aa0aa, 0, h + 0.07, 0, g, 4);
    return g;
  };
  floatRock = (r: number, h: number, col = 0x8a7f74, top = 0x7fb069) => {
    const g = this.G();
    this.Cy(r, r * 0.92, 0.35, top, 0, -0.35, 0, g, 14);
    const c = this.Co(r * 0.92, h, col, 0, -0.35 - h, 0, g, 9);
    c.rotation.x = Math.PI;
    c.position.y = -0.35 - h / 2;
    return g;
  };

  /** Free GPU memory for everything this world made. */
  dispose(): void {
    const mats = new Set<THREE.Material>();
    for (const o of [...this.scene.children]) if (o.userData.shared) this.scene.remove(o);
    this.scene.traverse((o) => {
      const me = o as THREE.Mesh;
      if (me.geometry && !me.geometry.userData.shared) me.geometry.dispose();
      const m = me.material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) {
        if (SHARED.has(x) || x === WINM || x === LAMPM || x.userData.shared) continue;
        mats.add(x);
      }
      if ((o as unknown as { dispose?: () => void }).dispose && o.type !== 'Scene') (o as unknown as { dispose: () => void }).dispose();
    });
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  }
}
