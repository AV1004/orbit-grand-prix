/**
 * The star system: the Reactor Core (a white-hot faceted core inside
 * breathing armour plates that open to the VA monogram, gyroscope rings),
 * nine worlds on slow orbits, beams that light each orbit in turn, and the
 * little ship. Shots:
 *   core      close on the core, ship circling
 *   open      plates open, monogram glows
 *   beams     from above, each orbit lights up
 *   overview  the resting explore view (orbits lit)
 * plus chase flights to a world.
 */
import * as THREE from 'three';
import { Kit, V3, mat, sm, toonMat } from '../engine/kit.ts';
import { env } from '../engine/core.ts';
import { text } from '../engine/text.ts';
import { buildMini, fuse, hasMini } from './minis.ts';

export interface WorldInfo { id: string; name: string; r: number; col: [number, number, number]; feature?: 'moon' | 'cube' | 'tower'; /** its opening shot, so the flight ends on the same view: lat, lon, distance in radii */ open: [number, number, number] }

export const CORE_R = 4;
/** Between orbits. Small enough that the ninth world stays in the overview's frame. */
const ORBIT_GAP = 3;
type Shot = 'core' | 'open' | 'beams' | 'overview';
const SHOTS: Record<Shot, [number, number, number]> = { core: [0, 5, 24], open: [0, 2, 14], beams: [0, 50, 64], overview: [0, 46, 66] };

interface Proxy {
  info: WorldInfo; g: THREE.Group; line: THREE.Line; beam: THREE.Mesh; orbitR: number; a: number; on: number; sw: number; rad: number; tick?: (t: number) => void; fine: THREE.Object3D[];
}
interface Flight { t: number; T: number; from: V3; target: number; onArrive: () => void; ctrl: V3; camFrom: V3; lookFrom: V3; blend: number }

export class StarSystem {
  readonly k: Kit;
  readonly proxies: Proxy[] = [];
  readonly ship = new THREE.Group();
  shot: Shot = 'overview';
  /** orbit speed factor (visitor's choice); eased while flying */
  speed = 1;
  /** what the mouse is over: it swells a little */
  hover: number | 'star' | null = null;
  private spd = 1;
  private openK = 0;
  private beamT = -1;
  private readonly plates: { m: THREE.Mesh; n: V3; cen: V3; ph: number }[] = [];
  private readonly rings: THREE.Group[] = [];
  private readonly core: THREE.Mesh;
  private readonly inner: THREE.Mesh;
  private readonly halo: THREE.Sprite;
  private readonly mono: THREE.Group;
  private readonly acc: THREE.MeshBasicMaterial[] = [];
  private flight: Flight | null = null;
  private readonly cam: THREE.PerspectiveCamera;
  private readonly look = new V3();
  private yaw = 0.35;
  private pitch = 0;
  private zoom = 1;
  private t = 0;
  /** extra framing around a proxy while handing off to/from its world */
  private hold: { i: number; dist: number; dir: V3 } | null = null;
  /** seconds the ship has been circling, waiting for a world (-1 = not waiting) */
  private landT = -1;
  /** the planet turns to face you as you arrive */
  private turn = { from: 0, to: 0 };
  private readonly landFrom = new V3();

  constructor(base: string, cam: THREE.PerspectiveCamera, worlds: WorldInfo[], reducedMotion: boolean) {
    this.cam = cam;
    const k = this.k = new Kit(base, reducedMotion);
    k.scene.background = new THREE.Color().copy(env.space);
    k.setSeed(33);
    // ---- core
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), new THREE.MeshBasicMaterial({ color: 0xfffdf5 }));
    k.scene.add(this.core);
    this.inner = new THREE.Mesh(new THREE.IcosahedronGeometry(3.05, 1), this.accM({ transparent: true, opacity: 0.28, depthWrite: false }));
    k.nopass(this.inner);
    k.scene.add(this.inner);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.setScalar(26);
    k.nopass(this.halo);
    k.scene.add(this.halo);
    this.mono = new THREE.Group();
    const va = text('VA', 2.5, { color: '#0a0f18' });
    k.nopass(va);
    this.mono.add(va);
    this.mono.visible = false;
    k.scene.add(this.mono);
    // ---- armour plates
    const g0 = new THREE.IcosahedronGeometry(CORE_R, 1), p = g0.attributes.position!;
    const armour = mat(0x3a4552), edge = mat(0x55636f);
    for (let f = 0; f < p.count; f += 3) {
      const a = new V3().fromBufferAttribute(p, f), b = new V3().fromBufferAttribute(p, f + 1), c = new V3().fromBufferAttribute(p, f + 2);
      const cen = a.clone().add(b).add(c).divideScalar(3), n = cen.clone().normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n), qi = q.clone().invert();
      const l = [a, b, c].map((v) => v.clone().sub(cen).multiplyScalar(0.86).applyQuaternion(qi));
      const sh = new THREE.Shape();
      sh.moveTo(l[0]!.x, l[0]!.y); sh.lineTo(l[1]!.x, l[1]!.y); sh.lineTo(l[2]!.x, l[2]!.y);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }), (f / 3) % 4 === 0 ? edge : armour);
      m.quaternion.copy(q);
      m.position.copy(cen);
      k.scene.add(m);
      this.plates.push({ m, n, cen, ph: k.rnd() * 6.28 });
    }
    // ---- gyroscope rings
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(6 + i * 1.2, 0.06, 6, 96), this.accM()));
      for (let j = 0; j < 6; j++) {
        const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.accM());
        const a = (j / 6) * Math.PI * 2;
        o.position.set(Math.cos(a) * (6 + i * 1.2), Math.sin(a) * (6 + i * 1.2), 0);
        g.add(o);
      }
      k.scene.add(g);
      this.rings.push(g);
    }
    // ---- worlds
    worlds.forEach((info, i) => this.addProxy(info, i));
    // ---- ship
    this.buildShip();
    k.scene.add(this.ship);
    this.ship.position.set(9, 1, 0);
  }

  private accM(o: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial({ color: env.accent.clone(), ...o });
    this.acc.push(m);
    return m;
  }

  private addProxy(info: WorldInfo, i: number): void {
    const k = this.k, R = 13.5 + i * ORBIT_GAP;
    const pts: V3[] = [];
    for (let j = 0; j <= 160; j++) { const a = (j / 160) * Math.PI * 2; pts.push(new V3(Math.cos(a) * R, 0, Math.sin(a) * R)); }
    const lm = new THREE.LineBasicMaterial({ color: env.accent.clone(), transparent: true, opacity: 0 });
    this.acc.push(lm as unknown as THREE.MeshBasicMaterial);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm);
    k.nopass(line);
    k.scene.add(line);
    const g = new THREE.Group();
    const [c0, c1, c2] = info.col;
    const r = info.r * 1.5;
    const mini = hasMini(info.id) ? buildMini(k, info.id, r, g) : null;
    if (mini) {
      // the outer worlds come as models of the real place
    } else if (info.feature === 'cube') {
      k.B(r * 1.5, r * 1.5, r * 1.5, c0, 0, -r * 0.75, 0, g);
      for (let j = 0; j < 10; j++) k.B(0.18, 0.12 + k.rnd() * 0.3, 0.18, j % 2 ? c1 : c2, (k.rnd() - 0.5) * r * 1.2, r * 0.75, (k.rnd() - 0.5) * r * 1.2, g);
    } else if (info.feature === 'tower') {
      for (let j = 0; j < 3; j++) { k.Cy(r * (0.95 - j * 0.25), r * (1 - j * 0.25), r * 0.45, j % 2 ? c1 : c0, 0, -r * 0.9 + j * r * 0.55, 0, g, 9); }
      k.B(r * 0.18, r * 0.6, r * 0.18, c2, 0, r * 0.65, 0, g);
    } else {
      const geo = new THREE.IcosahedronGeometry(r, 3), pos = geo.attributes.position!, col = new Float32Array(pos.count * 3), v = new V3(), c = new THREE.Color();
      for (let f = 0; f < pos.count; f += 3) {
        v.set(0, 0, 0);
        for (let j = 0; j < 3; j++) v.add(new V3().fromBufferAttribute(pos, f + j));
        v.normalize();
        const h = Math.sin(v.x * 4.1 + i) + Math.sin(v.y * 5.3 + i * 2) + Math.sin(v.z * 4.7 + i * 3);
        c.setHex(h > 0.7 ? c1 : h > -0.6 ? c0 : c2);
        for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (f + j) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.add(new THREE.Mesh(geo, toonMat({ vertexColors: true })));
      for (let j = 0; j < 14; j++) { const n = new V3(k.rnd() - 0.5, k.rnd() - 0.5, k.rnd() - 0.5).normalize(); const b = k.B(0.09, 0.08 + k.rnd() * 0.16, 0.09, j % 3 ? c2 : 0xffc66e, 0, 0, 0, g); b.position.copy(n).multiplyScalar(r); b.quaternion.setFromUnitVectors(new V3(0, 1, 0), n); }
    }
    if (info.feature === 'moon') { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.32, 1), mat(0xa8aab4)); m.position.set(r * 1.7, r * 0.4, 0); m.name = 'moon'; g.add(m); }
    if (!mini) fuse(g);
    g.traverse((o) => { o.castShadow = false; });
    k.scene.add(g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), this.accM({ transparent: true, opacity: 0 }));
    k.nopass(beam);
    k.scene.add(beam);
    this.proxies.push({ info, g, line, beam, orbitR: R, a: i * 0.9 + 0.4, on: 0, sw: 0, rad: r, tick: mini?.tick, fine: mini?.fine ?? [] });
  }

  private buildShip(): void {
    const k = this.k, g = this.ship;
    const inner = new THREE.Group();
    inner.scale.setScalar(0.55);
    g.add(inner);
    const hull = 0xe7e1cf, trim = 0xc4564a, dark = 0x2b3236;
    // built along +Z (lookAt points +Z at the target for plain groups)
    const nose = k.Co(0.32, 0.9, hull, 0, 0, 0, inner, 8); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0, 1.05);
    const body = k.Cy(0.32, 0.36, 1.2, hull, 0, 0, 0, inner, 8); body.rotation.x = Math.PI / 2; body.position.set(0, 0, 0);
    const band = k.Cy(0.345, 0.345, 0.14, trim, 0, 0, 0, inner, 8); band.rotation.x = Math.PI / 2; band.position.set(0, 0, 0.4);
    const canopy = k.Sp(0.24, 0x7fc7d1, 0, 0.24, 0.35, inner, 2); canopy.scale.set(0.9, 0.7, 1.4);
    for (const s of [-1, 1]) {
      const w = k.B(0.9, 0.06, 0.5, hull, s * 0.6, -0.08, -0.35, inner); w.rotation.y = s * 0.35;
      const tip = k.B(0.08, 0.34, 0.36, trim, s * 1.02, -0.12, -0.5, inner); tip.rotation.y = s * 0.35;
      const en = k.Cy(0.13, 0.15, 0.5, dark, 0, 0, 0, inner, 8); en.rotation.x = Math.PI / 2; en.position.set(s * 0.42, -0.1, -0.7);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.6, 8), this.accM({ transparent: true, opacity: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.position.set(s * 0.42, -0.1, -1.2); k.nopass(fl); inner.add(fl); fl.name = 'flame';
    }
    const fin = k.B(0.05, 0.4, 0.42, trim, 0, 0.3, -0.5, inner); fin.rotation.x = -0.4;
    g.traverse((o) => { o.castShadow = false; });
  }

  setTheme(): void {
    for (const m of this.acc) m.color.copy(env.accent);
    this.halo.material.color.copy(env.accent).lerp(new THREE.Color(1, 1, 1), 0.6);
  }

  // ---------- control ----------
  setShot(s: Shot): void {
    this.shot = s;
    this.hold = null;
    if (s === 'core' || s === 'open') this.beamT = -1;
    if (s === 'beams') this.beamT = 0;
    if (s === 'overview') this.beamT = 99;
  }
  drag(dx: number, dy: number): void { this.yaw -= dx * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.6, 0.7); }
  zoomBy(f: number): void { this.zoom = THREE.MathUtils.clamp(this.zoom * f, 0.45, 1.5); }

  /** Start a flight to world `i`. `arrive` fires when the framing matches the world's own opening shot. */
  flyTo(i: number, dir: V3, distRatio: number, arrive: () => void): void {
    const p = this.proxies[i]!, from = this.ship.position.clone(), to = p.g.position;
    const mid = from.clone().lerp(to, 0.5), d = from.distanceTo(to);
    // keep clear of the star
    const flat = mid.clone().setY(0);
    if (flat.length() < 12) flat.setLength(14 + d * 0.1);
    const ctrl = flat.setY(4 + d * 0.12);
    this.hold = { i, dist: distRatio * p.rad, dir: dir.clone().normalize() };
    this.landT = -1;
    const turn = p.g.rotation.y, T2 = Math.PI * 2;
    this.turn = { from: turn, to: Math.round(turn / T2) * T2 };
    this.flight = { t: 0, T: THREE.MathUtils.clamp(2.6 + d * 0.05, 3.2, 6), from, target: i, onArrive: arrive, ctrl, camFrom: this.cam.position.clone(), lookFrom: this.look.clone(), blend: 0 };
    this.shot = 'overview';
  }
  /** Abandon a flight and return to the overview. */
  cancel(): void { this.flight = null; this.setShot('overview'); }
  /** what the key light should favour */
  get focus(): V3 { return this.hold ? this.proxies[this.hold.i]!.g.position : CENTRE; }
  get flying(): boolean { return !!this.flight; }
  get flightS(): number { return this.flight ? this.flight.t / this.flight.T : 0; }
  /** Finish a running flight at once (skip). */
  finishFlight(): void { if (this.flight) this.flight.t = this.flight.T; }

  /** Place the camera so world `i` is framed exactly like the end of a flight (leaving a world). */
  frameWorld(i: number, dir: V3, distRatio: number): void {
    const p = this.proxies[i]!;
    this.hold = { i, dist: distRatio * p.rad, dir: dir.clone().normalize() };
    this.flight = null;
    this.landT = -1;
    p.g.rotation.y = 0;
    this.ship.position.copy(p.g.position).addScaledVector(this.hold.dir, this.hold.dist * 0.55).add(new V3(0, p.rad * 0.4, 0));
    this.cam.position.copy(p.g.position).addScaledVector(this.hold.dir, this.hold.dist);
    this.look.copy(p.g.position);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.look);
  }

  /** World index under a screen point, 'star' for the core, or null. */
  pick(x01: number, y01: number, w: number, h: number): number | 'star' | null {
    let best: number | 'star' | null = null, bd = Infinity;
    const test = (pos: V3, r: number, id: number | 'star') => {
      const q = pos.clone().project(this.cam);
      if (q.z > 1) return;
      const px = ((q.x + 1) / 2 - x01) * w, py = ((1 - q.y) / 2 - y01) * h;
      const dist = this.cam.position.distanceTo(pos);
      const rp = (r / dist) * (h / 2) / Math.tan((this.cam.fov * Math.PI) / 360);
      const d = Math.hypot(px, py);
      if (d < rp + 24 && d < bd) { bd = d; best = id; }
    };
    this.proxies.forEach((p, i) => { if (p.on > 0.5) test(p.g.position, p.rad, i); });
    test(new V3(), CORE_R, 'star');
    return best;
  }

  // ---------- frame ----------
  update(dt: number, landscape: boolean): void {
    this.t += dt;
    const t = this.t, dtO = dt;
    const flying = !!this.flight || !!this.hold;
    this.spd += ((flying ? 0.05 : this.speed) - this.spd) * (1 - Math.exp(-dt * 2));
    this.core.rotation.y = t * 0.2;
    this.inner.scale.setScalar(1 + Math.sin(t * 2) * 0.04);
    this.halo.scale.setScalar(26 + Math.sin(t * 1.3) * 1.5);
    const open = this.shot !== 'core' ? 1 : 0;
    this.openK += (open - this.openK) * (1 - Math.exp(-dt * 1.6));
    const cd = tv3.copy(this.cam.position).normalize();
    for (const pl of this.plates) {
      const o = (Math.sin(t * 0.8 + pl.ph) * 0.5 + 0.5) * (1 - this.openK) * 0.6 + this.openK * 3.2;
      pl.m.position.copy(pl.cen).addScaledVector(pl.n, o);
      // plates between the camera and the monogram slide aside
      const face = pl.n.dot(cd);
      if (face > 0.2 && this.openK > 0.01) pl.m.position.addScaledVector(tv2.copy(pl.n).addScaledVector(cd, -face).normalize(), this.openK * sm(Math.min(1, (face - 0.2) / 0.5)) * 5.5);
    }
    this.mono.visible = this.openK > 0.2;
    this.mono.quaternion.copy(this.cam.quaternion);
    this.mono.position.set(0, 0, 0).addScaledVector(tv.copy(this.cam.position).normalize(), 3.3);
    this.mono.scale.setScalar(sm(Math.min(1, this.openK * 1.2)));
    this.rings[0]!.rotation.set(t * 0.4, t * 0.25, 0);
    this.rings[1]!.rotation.set(-t * 0.3, 0, t * 0.35);
    if (this.beamT >= 0 && this.beamT < 50) this.beamT += dt;
    this.proxies.forEach((p, i) => {
      const bt = this.beamT * 1.4 - i * 0.45;
      const want = this.shot === 'beams' ? Math.min(1, Math.max(0, bt)) : this.beamT >= 50 || this.shot === 'overview' ? 1 : 0;
      p.on += (want - p.on) * (1 - Math.exp(-dt * 5));
      // one pace for all (with a slow drift each), so neighbours never meet
      p.a += dtO * 0.035 * this.spd;
      const a = p.a + Math.sin(p.a * 1.7 + i * 2) * 0.14;
      p.g.position.set(Math.cos(a) * p.orbitR, 0, Math.sin(a) * p.orbitR);
      if (this.hold?.i !== i) p.g.rotation.y += dt * 0.15 * this.spd;
      if (p.on > 0.01) p.tick?.(t);
      if (p.fine.length) { const near = this.cam.position.distanceTo(p.g.position) < p.rad * 13; for (const o of p.fine) o.visible = near; }
      p.sw += ((this.hover === i ? 0.22 : 0) - p.sw) * (1 - Math.exp(-dt * 10));
      p.g.scale.setScalar(Math.max(0.001, p.on * (1 + p.sw)));
      (p.line.material as THREE.LineBasicMaterial).opacity = p.on * 0.32;
      const fire = this.shot === 'beams' && bt > 0 && bt < 1 ? 0.9 : 0;
      const bm = p.beam.material as THREE.MeshBasicMaterial;
      bm.opacity += (fire - bm.opacity) * (1 - Math.exp(-dt * 8));
      p.beam.visible = bm.opacity > 0.02;
      p.beam.position.copy(p.g.position).multiplyScalar(0.5);
      p.beam.scale.set(1, Math.max(0.1, p.g.position.length() - CORE_R), 1);
      p.beam.quaternion.setFromUnitVectors(new V3(0, 1, 0), tv.copy(p.g.position).normalize());
    });
    if (this.flight) this.updateFlight(dt);
    else this.updateIdle(dt, landscape);
    (this.k.scene.background as THREE.Color).copy(env.space);
  }

  private updateIdle(dt: number, landscape: boolean): void {
    // ship circles the core (or stays by the held world)
    const t = this.t;
    if (this.hold && this.landT >= 0) {
      // the world isn't ready yet: circle it
      const p = this.proxies[this.hold.i]!, o = this.landT;
      this.landT += dt;
      const at = (time: number, out: V3) => {
        const e = sm(Math.min(1, time / 1.6)), a = e * time * 0.9;
        return out.copy(this.landFrom).multiplyScalar(1 + (p.rad * 1.75 / this.landFrom.length() - 1) * e).applyAxisAngle(UP, a).add(p.g.position);
      };
      at(o, this.ship.position);
      if (o > 0.15) { tq.setFromRotationMatrix(tm.lookAt(at(o + 0.08, tv), this.ship.position, UP)); this.ship.quaternion.slerp(tq, 1 - Math.exp(-dt * 5)); }
    }
    if (!this.hold) {
      const a = t * 0.5, R = 9.5;
      const tgt = tv.set(Math.cos(a) * R, Math.sin(a * 0.7) * 1.5 + 1, Math.sin(a) * R);
      const next = tv2.set(Math.cos(a + 0.1) * R, Math.sin((a + 0.1) * 0.7) * 1.5 + 1, Math.sin(a + 0.1) * R);
      this.ship.position.lerp(tgt, 1 - Math.exp(-dt * 2));
      this.ship.lookAt(next);
    }
    const goal = tv.set(0, 0, 0), look = tv2.set(0, 0, 0);
    if (this.hold) {
      const p = this.proxies[this.hold.i]!;
      goal.copy(p.g.position).addScaledVector(this.hold.dir, this.hold.dist);
      look.copy(p.g.position);
    } else {
      const s = SHOTS[this.shot], f = (this.shot === 'beams' || this.shot === 'overview' ? (landscape ? 1 : 1.55) * (this.shot === 'overview' ? this.zoom : 1) : landscape ? 1 : 1.35);
      if (this.shot === 'overview') this.yaw += dt * 0.02 * this.speed;
      goal.set(s[0], s[1], s[2]).multiplyScalar(f);
      if (this.shot === 'overview') {
        const r = Math.hypot(goal.x, goal.z), el = Math.atan2(goal.y, r) + this.pitch, d = goal.length();
        goal.set(Math.sin(this.yaw) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(this.yaw) * Math.cos(el) * d);
      }
    }
    const k = 1 - Math.exp(-dt * 2.2);
    this.cam.position.lerp(goal, k);
    this.look.lerp(look, k);
    this.cam.up.lerp(UP, k).normalize();
    this.cam.lookAt(this.look);
  }

  private updateFlight(dt: number): void {
    const f = this.flight!, p = this.proxies[f.target]!, h = this.hold!;
    f.t = Math.min(f.T, f.t + dt);
    const s = f.t / f.T, e = s * s * s * (s * (s * 6 - 15) + 10);
    p.g.rotation.y = this.turn.from + (this.turn.to - this.turn.from) * sm(Math.min(1, s * 1.15));
    const arrive = tv.copy(p.g.position).addScaledVector(h.dir, h.dist * 0.55).add(tv3.set(0, p.rad * 0.4, 0));
    const at = (u: number, out: V3) => {
      // quadratic bezier from → ctrl → arrive
      const a = out.copy(f.from).multiplyScalar((1 - u) * (1 - u));
      return a.addScaledVector(f.ctrl, 2 * u * (1 - u)).addScaledVector(arrive, u * u);
    };
    const pos = at(e, new V3()), ahead = at(Math.min(1, e + 0.03), new V3());
    this.ship.position.copy(pos);
    if (ahead.distanceToSquared(pos) > 1e-6) {
      const m = tm.lookAt(ahead, pos, UP);
      tq.setFromRotationMatrix(m);
      this.ship.quaternion.slerp(tq, 1 - Math.exp(-dt * 6));
    }
    // chase cam, blending into the world's opening frame at the end
    const fwd = tv3.set(0, 0, 1).applyQuaternion(this.ship.quaternion);
    const goal = tv2.copy(pos).addScaledVector(fwd, -5.2).add(new V3(0, 1.7, 0));
    const look = new V3().copy(pos).addScaledVector(fwd, 4);
    const w = sm(THREE.MathUtils.clamp((s - 0.55) / 0.45, 0, 1));
    const endPos = new V3().copy(p.g.position).addScaledVector(h.dir, h.dist);
    goal.lerp(endPos, w);
    look.lerp(p.g.position, w);
    const k = s >= 1 ? 1 : 1 - Math.exp(-dt * (2.5 + s * 6));
    this.cam.position.lerp(goal, k);
    this.look.lerp(look, k);
    this.cam.up.lerp(UP, k).normalize();
    this.cam.lookAt(this.look);
    if (s >= 1) { this.flight = null; this.landT = 0; this.landFrom.copy(this.ship.position).sub(p.g.position); f.onArrive(); }
  }

  dispose(): void { this.k.dispose(); }
}

function haloTex(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 10; i++) gr.addColorStop(i / 10, `rgba(255,255,255,${(0.75 * (1 - i / 10) ** 3).toFixed(4)})`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const tv = new V3(), tv2 = new V3(), tv3 = new V3(), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), UP = new V3(0, 1, 0), CENTRE = new V3();
