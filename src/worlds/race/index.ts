/**
 * Ring World: a hover-racer (an original design, no team or livery) laps the
 * inside of a giant ring forever; one phase rides along behind it. The hub
 * holds the pit boards, a snooker lounge, a pool table and a bowling lane.
 * Drivers are plain text only.
 */
import * as THREE from 'three';
import { sports } from '../../content/portfolio.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { D2R, V3, clamp, mat, toonMat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { P, walkerP, type Walker } from '../../engine/walkers.ts';
import { me, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(41);
  const { B, Cy, Co, Sp, To, G, rnd, pick, sign, dyn } = k;
  const RR = 8.2, BW = 2.6, W = k.pathWorld(8.5);
  const NEON = k.neon(0x4fe3ff), NEON2 = k.neon(0xff5fd2), RED = k.neon(0xff3a3a);
  await breathe();
  // the ring
  const hull = k.mesh(new THREE.CylinderGeometry(RR + 0.35, RR + 0.35, BW + 0.4, 96, 1, true), toonMat({ color: 0x5a6570, side: THREE.DoubleSide }), W.g); hull.rotation.x = Math.PI / 2;
  const track = k.mesh(new THREE.CylinderGeometry(RR, RR, BW, 128, 1, true), toonMat({ color: 0x3d434c, side: THREE.BackSide }), W.g); track.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    To(RR + 0.15, 0.28, 0x8a95a0, W.g, 8, 128).position.z = s * (BW / 2 + 0.15);
    To(RR - 0.02, 0.03, NEON, W.g, 4, 160).position.z = s * (BW / 2 - 0.25);
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; Sp(0.06, LAMPM, Math.cos(a) * (RR + 0.42), Math.sin(a) * (RR + 0.42), s * (BW / 2 + 0.2), W.g, 0); }
  }
  const onRing = (a: number, z = 0, h = 0) => new V3(Math.cos(a) * (RR - h), Math.sin(a) * (RR - h), z);
  const inN = (a: number) => new V3(-Math.cos(a), -Math.sin(a), 0), along = (a: number) => new V3(-Math.sin(a), Math.cos(a), 0), AX = new V3(0, 0, 1);
  for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; for (const s of [-1, 1]) { const g = G(); B(0.42, 0.02, 0.16, i % 2 ? 0xc4564a : 0xf2efe6, 0, 0, 0, g); W.atN(g, onRing(a, s * (BW / 2 - 0.42)), inN(a), AX); } if (i % 4 === 0) { const g = G(); B(0.06, 0.012, 0.3, 0xf2efe6, 0, 0, 0, g); W.atN(g, onRing(a, 0.1), inN(a), along(a)); } }
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) { const g = G(); B(0.2, 0.02, 0.16, (i + j) % 2 ? 0x1d2226 : 0xf2efe6, 0, 0, 0, g); W.atN(g, onRing(-1.35 + j * 0.02, -0.9 + i * 0.2), inN(-1.35), along(-1.35)); }
  { const a = -1.3, g = G(); for (const s of [-1, 1]) B(0.12, 1.6, 0.12, 0x2b333d, s * 1.15, 0, 0, g); B(2.5, 0.3, 0.2, 0x2b333d, 0, 1.6, 0, g); for (let i = 0; i < 5; i++) Sp(0.06, RED, -0.6 + i * 0.3, 1.75, -0.12, g, 1); W.atN(g, onRing(a), inN(a), along(a)); }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.08 + i * Math.PI * 0.2, g = G();
    for (let r = 0; r < 3; r++) { B(2.2, 0.25 + r * 0.25, 0.3, 0xb7bfb3, 0, 0, -r * 0.3, g); for (let j = 0; j < 9; j++) if (rnd() < 0.85) { const c = pick([0xc4564a, 0x4f7fc4, 0xdcaa3e, 0xf2efe6, 0x4f9c95]); B(0.09, 0.12, 0.08, c, -0.95 + j * 0.24, 0.25 + r * 0.25, -r * 0.3, g); Sp(0.045, 0x3a2a20, -0.95 + j * 0.24, 0.42 + r * 0.25, -r * 0.3, g, 0); } }
    W.atN(g, onRing(a, BW / 2 + 0.55), inN(a), new V3(0, 0, -1));
  }
  await breathe();
  // hub
  const HUB = 3.1;
  Cy(HUB, HUB, 0.35, 0xc9cdbf, 0, -0.35, 0, W.g, 40); Cy(HUB + 0.06, HUB + 0.06, 0.1, 0x8fb0c4, 0, -0.45, 0, W.g, 40);
  { const hb = Co(HUB * 0.9, 1.6, 0x6b7480, 0, 0, 0, W.g, 12); hb.rotation.x = Math.PI; hb.position.y = -0.35 - 0.8; }
  for (const s of [-1, 1]) { const sp = Cy(0.22, 0.22, RR - HUB, 0x6b7480, 0, 0, 0, W.g, 8); sp.rotation.z = Math.PI / 2; sp.position.set(s * (HUB + (RR - HUB) / 2), -0.2, 0); }
  { const p = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.75, 48), mat(0xd8d3c3)); p.receiveShadow = true; p.rotation.x = -Math.PI / 2; p.position.y = 0.012; W.g.add(p); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; B(0.04, 0.22, 0.04, 0x4a5257, Math.cos(a) * 3.02, 0, Math.sin(a) * 3.02, W.g); }
  { const r = To(3.02, 0.015, NEON, W.g, 4, 80); r.rotation.x = Math.PI / 2; r.position.y = 0.23; }
  for (const a of [25, 145, 232, 294]) { const g = k.nocol(G()); Cy(0.02, 0.03, 1.2, 0x3d4549, 0, 0, 0, g, 6); B(0.1, 0.06, 0.1, LAMPM, 0, 1.2, 0, g); k.glow(g, 0.6, 0, 0.03, 0); k.pointLight(g, 1.2, 3.2, 0xffdca0, 0, 1.1, 0); g.position.set(Math.cos(a * D2R) * 2.75, 0, Math.sin(a * D2R) * 2.75); W.g.add(g); }
  const hp = (r: number, a: number, y = 0) => new V3(Math.cos(a * D2R) * r, y, Math.sin(a * D2R) * r);
  const hubPut = (o: THREE.Object3D, r: number, a: number, face: 'in' | 'out' = 'in') => { o.position.copy(hp(r, a)); o.rotation.y = (face === 'in' ? 270 - a : 90 - a) * D2R; W.g.add(o); return o; };
  await breathe();
  // pit garage and driver boards
  { const g = G(); B(2, 0.8, 0.7, 0xe7e1cf, 0, 0, 0, g); for (let i = 0; i < 3; i++) { B(0.56, 0.6, 0.03, 0x2b333d, -0.64 + i * 0.64, 0, 0.36, g); for (let j = 1; j < 4; j++) B(0.56, 0.015, 0.035, 0x4a5257, -0.64 + i * 0.64, j * 0.15, 0.36, g); } B(2.1, 0.1, 0.85, 0x4f7fc4, 0, 0.8, 0, g); const s = sign('Pit Lane', 0.9, 0.24, { size: 70, fg: '#ffffff', bg: '#3f6fb8', pw: 420 }, g); s.position.set(0, 0.92, 0.3); for (const x of [-0.85, 0.85]) for (let j = 0; j < 3; j++) { const t = To(0.09, 0.045, 0x1d2226, g, 6, 14); t.rotation.x = Math.PI / 2; t.position.set(x, 0.05 + j * 0.09, 0.5); } hubPut(g, 2.55, 90); }
  sports.f1.drivers.forEach((d, i) => { const s = sign([d.name, `${d.number}`], 0.8, 0.34, { size: 62, fg: '#1d3a5a', sub: '#c4564a', pw: 460, post: 0.35 }, null); hubPut(s, 1.95, 63 + i * 27); });
  await breathe();
  // snooker lounge
  let cueBall: THREE.Mesh;
  {
    const g = G();
    B(1.7, 0.08, 1.2, 0xd8c7a8, 0, 0, 0, g); B(1.7, 1, 0.06, 0x7d5a3c, 0, 0.08, -0.57, g); B(0.06, 1, 1.2, 0x7d5a3c, -0.82, 0.08, 0, g); B(0.06, 1, 1.2, 0x7d5a3c, 0.82, 0.08, 0, g);
    const t = G(g); t.position.y = 0.08;
    B(1.2, 0.08, 0.62, 0x6b3f26, 0, 0.3, 0, t); B(1.1, 0.02, 0.54, 0x2e8b57, 0, 0.38, 0, t);
    for (const [x, z] of [[-0.52, -0.25], [0.52, -0.25], [-0.52, 0.25], [0.52, 0.25]] as const) B(0.06, 0.3, 0.06, 0x4a2a18, x, 0, z, t);
    for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++) Sp(0.022, 0xc0262c, 0.22 + r * 0.04, 0.42, (c - r / 2) * 0.046, t, 1);
    for (const [x, z, c] of [[-0.3, 0, 0x7a4a2a], [-0.3, 0.09, 0x2e8b57], [-0.3, -0.09, 0xdcaa3e], [0, 0, 0x3f6fb8], [0.17, 0, 0xf2a0b8], [0.47, 0, 0x1d1d1d]] as const) Sp(0.022, c, x, 0.42, z, t, 1);
    cueBall = dyn(Sp(0.022, 0xffffff, -0.4, 0.42, 0.04, t, 1));
    B(0.8, 0.05, 0.2, 0x2e6b4f, 0, 0.9, 0, t); B(0.74, 0.02, 0.16, LAMPM, 0, 0.88, 0, t); k.pointLight(dyn(G(t)), 0.9, 2, 0xffe2a6, 0, 0.8, 0.3);
    for (const x of [-0.2, 0.2]) B(0.02, 0.9, 0.02, 0x9a6a3a, x, 0.1, -0.52, g).rotation.z = 0.08;
    const s = sign([sports.others[0]!.name], 0.9, 0.24, { size: 72, fg: '#ffffff', bg: '#1d3b2a', pw: 420 }, g); s.position.set(0, 1.14, 0.2);
    hubPut(g, 2.3, 200);
  }
  await breathe();
  /** clocks of the bowling lane and the pool table: 0 starts them over */
  let bT = 0, pT = 0;
  // pool table
  const pool: { o: THREE.Mesh; home: V3; dir: V3 }[] = [];
  let poolCue: THREE.Mesh;
  {
    const g = G();
    B(1, 0.08, 0.56, 0x3a2a1e, 0, 0.3, 0, g); B(0.92, 0.02, 0.48, 0x1f6fb2, 0, 0.38, 0, g);
    for (const [x, z] of [[-0.43, -0.23], [0.43, -0.23], [-0.43, 0.23], [0.43, 0.23]] as const) { B(0.06, 0.3, 0.06, 0x2a1d14, x, 0, z, g); Cy(0.035, 0.035, 0.012, 0x111111, x, 0.395, z * 0.98, g, 10); }
    for (let i = 0; i < 10; i++) { const r = i < 1 ? 0 : i < 3 ? 1 : i < 6 ? 2 : 3, c = i - (r * (r + 1)) / 2; pool.push({ o: dyn(Sp(0.022, [0xdcaa3e, 0x3f6fb8, 0xc4564a, 0x8a5a8a, 0x2e8b57, 0x111111][i % 6]!, 0, 0.42, 0, g, 1)), home: new V3(0.1 + r * 0.04, 0.42, (c - r / 2) * 0.046), dir: new V3(rnd() * 0.9 - 0.45, 0, (rnd() - 0.5) * 0.9) }); }
    poolCue = dyn(Sp(0.022, 0xffffff, -0.3, 0.42, 0, g, 1));
    k.surprise(k.spot(g, 1.1, 0.35, 0.7, 0, 0.45, 0), 'Break the rack', 3, () => undefined, { start: () => { pT = 0.5; }, glint: [0.42, 0.12, 0.2] });
    const s = sign([sports.others[1]!.name], 0.5, 0.18, { size: 80, fg: '#ffffff', bg: '#1f3b5a', pw: 260, post: 0.55 }, g); s.position.set(0, 0, -0.42);
    hubPut(g, 2.2, 262);
  }
  await breathe();
  // bowling lane
  const pins: THREE.Group[] = [];
  let bowl: THREE.Mesh;
  {
    const g = G();
    B(0.44, 0.04, 2, 0xd9b380, 0, 0, 0, g); for (const s of [-1, 1]) B(0.06, 0.08, 2, 0x5a4030, s * 0.25, 0, 0, g); B(0.62, 0.5, 0.06, 0x3a1d4a, 0, 0, -1.02, g);
    for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) { const p = dyn(G(g)); Cy(0.018, 0.028, 0.12, 0xffffff, 0, 0, 0, p, 8); Sp(0.022, 0xffffff, 0, 0.14, 0, p, 1); B(0.042, 0.012, 0.042, 0xc4564a, 0, 0.1, 0, p); p.position.set((c - r / 2) * 0.09, 0.04, -0.66 - r * 0.08); pins.push(p); }
    bowl = dyn(Sp(0.06, 0x3f3f9b, 0, 0.1, 0.9, g, 2));
    const strike = k.burst(g, { cols: [0xffffff, 0xc4564a, 0xdcaa3e, 0x4fe3ff], n: 20, up: 0.8, wide: 0.6, size: 0.03 }); strike.o.position.set(0, 0.15, -0.78);
    k.surprise(k.spot(g, 0.6, 0.35, 2.2, 0, 0.18, 0), 'Bowl a strike', 3.6, (p) => strike(clamp((p - 0.46) / 0.5, 0, 1) % 1), { start: () => { bT = 0; }, glint: [0.2, 0.2, -0.6] });
    const s = sign([sports.others[2]!.name], 0.8, 0.22, { size: 72, fg: '#ffffff', bg: '#3a1d4a', pw: 400 }, g); s.position.set(0, 0.5, -0.98);
    hubPut(g, 2, 326);
  }
  await breathe();
  // the hover-racer
  const car = dyn(G());
  {
    const body = k.mesh(new THREE.ConeGeometry(0.24, 1.2, 6), 0xf2efe6, car); body.rotation.x = Math.PI / 2; body.scale.set(1.4, 1, 0.45); body.position.y = 0.18;
    for (const x of [-0.3, 0.3]) { B(0.12, 0.08, 0.75, 0x4f9c95, x, 0.1, -0.05, car); B(0.03, 0.02, 0.75, NEON, x, 0.07, -0.05, car); B(0.2, 0.03, 0.1, 0x4f9c95, x * 0.75, 0.13, 0.42, car); }
    Sp(0.12, 0x2f3d48, 0, 0.27, 0.02, car, 1).scale.set(0.8, 0.7, 1.4);
    B(0.04, 0.16, 0.04, 0x2b333d, -0.2, 0.2, -0.5, car); B(0.04, 0.16, 0.04, 0x2b333d, 0.2, 0.2, -0.5, car); B(0.75, 0.05, 0.16, 0xdcaa3e, 0, 0.36, -0.52, car); B(0.18, 0.1, 0.06, NEON2, 0, 0.13, -0.62, car);
    k.glow(car, 0.5, 0, 0.01, 0, 0x4fe3ff);
  }
  W.g.add(car);
  const TN = 60, tp = new Float32Array(TN * 6), tg = new THREE.BufferGeometry(), idx: number[] = [];
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
  for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  tg.setIndex(idx);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x4fe3ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  trail.frustumCulled = false; dyn(trail); W.g.add(trail); k.nopass(trail);
  const hist: number[] = [], carWalker = { p: car, W } as unknown as Walker, basis = new THREE.Matrix4();
  let ca = 0, boost = 0;
  k.surprise(car, 'Boost the hover-racer', 3.4, (p) => { boost = Math.sin(Math.min(1, p * 1.05) * Math.PI); }, { pad: 0.5, glint: [0, 0.5, -0.5] });

  const HP = (r: number, a: number) => { const p = hp(r, a); return P(p.x, p.y, p.z); };
  const walk = (r: number, a0: number, a1: number) => { const n = Math.max(1, Math.round(Math.abs(a1 - a0) / 15)); return Array.from({ length: n }, (_, i) => HP(r, a0 + ((a1 - a0) * (i + 1)) / n)); };
  npcP(k, W, [...walk(1.6, 130, 180), ...walk(1.6, 180, 130)], { look: { top: 0x4f7fc4 } });
  npcP(k, W, [...walk(1.55, 380, 300), ...walk(1.55, 300, 380)], { look: { top: 0xdcaa3e } });
  const hero = walkerP(k.walkers, W, me(k), 1.1);
  k.onUpdate((dt, t) => {
    ca = (ca + dt * 0.8 * (1 + boost * 1.1)) % (Math.PI * 2);
    const n = inN(ca), f = along(ca);
    car.position.copy(onRing(ca, -0.45, 0.1 + Math.sin(t * 6) * 0.02));
    car.quaternion.setFromRotationMatrix(basis.makeBasis(new V3().crossVectors(n, f), n, f));
    hist.unshift(ca); hist.length = Math.min(hist.length, TN);
    for (let i = 0; i < TN; i++) { const a = hist[Math.min(hist.length - 1, i)]! - 0.075, w = 0.16 * (1 + boost * 0.9) * (1 - i / TN), q = onRing(a, -0.45, 0.2); tp.set([q.x, q.y, q.z - w, q.x, q.y, q.z + w], i * 6); }
    tg.attributes.position!.needsUpdate = true;
    cueBall.position.x = -0.4 + Math.abs(Math.sin(t * 0.8)) * 0.55;
    pT = (pT + dt) % 6;
    const kk = Math.max(0, pT - 1), ease = 1 - Math.exp(-kk * 1.6);
    for (const b of pool) { b.o.position.copy(b.home).addScaledVector(b.dir, ease * 0.75); b.o.position.x = clamp(b.o.position.x, -0.42, 0.42); b.o.position.z = clamp(b.o.position.z, -0.2, 0.2); }
    poolCue.position.x = pT < 1 ? -0.3 + pT * 0.38 : 0.08 - ease * 0.12;
    bT = (bT + dt) % 5;
    bowl.position.z = 0.9 - Math.min(1, bT / 2) * 1.8; bowl.rotation.x = -bT * 9; bowl.visible = bT < 2.3;
    const hk = clamp((bT - 1.75) * 3, 0, 1);
    pins.forEach((p, i) => { p.rotation.x = -hk * (1.2 + (i % 3) * 0.15); p.rotation.z = hk * (i % 2 ? 0.5 : -0.5); });
  });
  const go = (r0: number, a0: number, r1: number, a1: number, f: V3) => () => { hero.place(HP(r0, a0)); hero.go(walk(r1, a0, a1), () => { hero.face = f; }); };
  const phases: Phase[] = [
    { space: true, at: [20, -60], dist: 2.6, sr: `Ring World: a hover-racer laps the inside of a giant ring. ${sports.f1.line}`, on: () => hero.place(HP(1, 20), hp(1, 35)) },
    { who: carWalker, cam: { back: 1.25, up: 0.5, ahead: 1.6, lookUp: 0.22, side: 0, tall: 1.2 }, sr: 'Riding along behind the hover-racer, up the wall and over the top.' },
    { who: hero, cam: { up: 0.85, back: 1.6, tall: 1.9 }, sr: `The pit lane boards, favourite drivers: ${sports.f1.drivers.map((d) => `${d.name}, number ${d.number}`).join('; ')}.`, on: go(1, 20, 0.95, 90, hp(2, 90)) },
    { who: hero, sr: `${sports.others[0]!.name}: ${sports.others[0]!.line}`, on: go(0.95, 90, 1.15, 200, hp(2.4, 200)) },
    { who: hero, cam: { up: 0.95, back: 1.5 }, sr: `${sports.others[1]!.name}: ${sports.others[1]!.line}`, on: go(1.15, 200, 1.3, 262, hp(2.4, 262)) },
    { who: hero, cam: { up: 0.95, back: 1.5 }, sr: `${sports.others[2]!.name}: ${sports.others[2]!.line}`, on: go(1.3, 262, 0.75, 326, hp(3, 326)) },
  ];
  return { main: W, phases };
}
