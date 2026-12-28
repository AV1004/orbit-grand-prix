/**
 * Thali Planet: a steel thali the size of a town. Each katori is a food
 * district, rotis and rice sit on the rim, a spoon orbits like a moon, and
 * the favourite (the Waffles house) stands on a giant waffle in the middle.
 */
import * as THREE from 'three';
import { favourites } from '../../content/portfolio.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { D2R, V3, mat, toonMat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { P, walkerP } from '../../engine/walkers.ts';
import { me, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(61);
  const { B, Cy, Sp, To, G, sign, dyn } = k;
  const W = k.pathWorld(8.5), STEEL = 0xc9ccd4, RIM = 0xdfe2e8;
  const cone = (r: number, h: number, s: number, c: number, p: THREE.Object3D) => k.mesh(new THREE.ConeGeometry(r, h, s), c, p);
  Cy(8, 7.5, 0.35, STEEL, 0, -0.35, 0, W.g, 64);
  { const r = To(8, 0.22, RIM, W.g, 8, 96); r.rotation.x = Math.PI / 2; r.position.y = 0.05; const b = Cy(5, 3.5, 0.5, 0xa9adb8, 0, -0.85, 0, W.g, 40); b.castShadow = false; }
  { const t = new THREE.Mesh(new THREE.RingGeometry(3, 4.15, 64), mat(0xeef0f3)); t.receiveShadow = true; t.rotation.x = -Math.PI / 2; t.position.y = 0.012; W.g.add(t); }
  const xz = (r: number, a: number) => [Math.cos(a * D2R) * r, Math.sin(a * D2R) * r] as const;
  const at = (o: THREE.Object3D, r: number, a: number, face: 'in' | 'out' = 'in') => { const [x, z] = xz(r, a); return W.at(o, x, 0, z, face === 'in' ? 270 - a : 90 - a); };
  const RP = (r: number, a: number) => { const [x, z] = xz(r, a); return P(x, 0, z); }, F = (r: number, a: number) => { const [x, z] = xz(r, a); return new V3(x, 0, z); };
  const steams: ((dt: number) => void)[] = [];
  const wallM = toonMat({ color: RIM, side: THREE.DoubleSide });
  const crumbs = k.burst(W.g, { cols: [0xffffff], n: 26, up: 1.2, wide: 1.1, size: 0.055 });
  /** One katori; `x,z` in `make` are local with +z toward the walkway. */
  const katori = (i: number, fill: number, guj: string | null, make: (t: THREE.Group) => void) => {
    const g = k.nocol(G()), a = i * 45, wall = k.mesh(new THREE.CylinderGeometry(1.25, 1.02, 0.5, 32, 1, true), wallM, g); wall.position.y = 0.25;
    const lip = To(1.25, 0.05, RIM, g, 6, 40); lip.rotation.x = Math.PI / 2; lip.position.y = 0.5;
    Cy(1.17, 1.12, 0.3, fill, 0, 0.06, 0, g, 32);
    const t = G(g); t.position.y = 0.36; make(t); at(g, 5.6, a);
    k.surprise(k.spot(g, 1.2, 0.6, 1.2, 0, 0.75, 0), `Taste: ${favourites.foodDistricts[i]!}`, 1.8, crumbs, { start: () => { crumbs.place(g, 0, 0.7, 0); crumbs.paint([fill, 0xfff6e6, 0xdcaa3e]); }, glint: [0.55, 0.35, 0.4], size: 1.3 });
    const s = sign([favourites.foodDistricts[i]!, ...(guj ? [guj] : [])], 1.15, 0.3, { size: 66, fg: '#c4564a', pw: 600, post: 0.22 }, null); at(s, 4.25, a); 
  };
  katori(0, 0xf2c230, 'ગુજરાતી થાળી', (t) => {
    for (let i = 0; i < 5; i++) Cy(0.4, 0.4, 0.03, i % 2 ? 0xe3b97a : 0xd9a968, -0.4, i * 0.035, 0.05, t, 18); for (let i = 0; i < 4; i++) Cy(0.05, 0.05, 0.004, 0x9a6a3a, -0.4 + Math.cos(i * 2) * 0.2, 0.172, 0.05 + Math.sin(i * 2) * 0.2, t, 8);
    const r = Sp(0.36, 0xf7f5ef, 0.42, 0.02, -0.15, t, 2); r.scale.y = 0.7;
    Cy(0.2, 0.15, 0.16, RIM, 0.35, 0, 0.55, t, 16); Cy(0.18, 0.18, 0.02, 0xe08a2a, 0.35, 0.14, 0.55, t, 16); Cy(0.2, 0.15, 0.16, RIM, -0.1, 0, -0.7, t, 16); Cy(0.18, 0.18, 0.02, 0x6fa83a, -0.1, 0.14, -0.7, t, 16);
    steams.push(k.smoke(dyn(G(t)), 0.35, 0.2, 0.55, 0xffffff, 0.9));
  });
  katori(1, 0xe9c25a, 'ફરસાણ', (t) => {
    for (let i = 0; i < 9; i++) { const x = -0.32 + (i % 3) * 0.3, z = -0.32 + Math.floor(i / 3) * 0.3; B(0.25, 0.2, 0.25, 0xf6d24a, x, 0, z, t); Sp(0.03, 0x2e8b57, x + 0.05, 0.21, z, t, 0); Sp(0.02, 0x3a2a1a, x - 0.05, 0.21, z + 0.04, t, 0); }
    for (let i = 0; i < 3; i++) { const j = To(0.14, 0.035, 0xe08a2a, t, 6, 18); j.rotation.x = Math.PI / 2 - 0.2; j.position.set(0.72, 0.05 + i * 0.06, 0.2 - i * 0.05); }
  });
  katori(2, 0xd99a3d, 'સમોસા', (t) => {
    for (const [x, z, r, h, y] of [[0, -0.15, 0.55, 0.8, 0.4], [0.6, 0.3, 0.32, 0.46, 1.2], [-0.62, -0.35, 0.36, 0.5, 2.2]] as const) { const s = cone(r, h, 3, y === 0.4 ? 0xd99a3d : 0xe0a84a, t); s.position.set(x, h / 2, z); s.rotation.y = y; }
    Cy(0.2, 0.16, 0.14, RIM, -0.5, 0, 0.5, t, 14); Cy(0.18, 0.18, 0.02, 0x4f9a55, -0.5, 0.125, 0.5, t, 14); Cy(0.16, 0.13, 0.12, RIM, -0.08, 0, 0.68, t, 14); Cy(0.14, 0.14, 0.02, 0x8a3a1a, -0.08, 0.105, 0.68, t, 14);
    steams.push(k.smoke(dyn(G(t)), 0, 0.85, -0.15, 0xffffff, 0.8));
  });
  katori(3, 0xc98a4a, 'પિઝા', (t) => {
    const p = G(t); p.rotation.x = 0.4; p.position.set(0, 0.36, -0.05);
    k.mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.09, 28, 1, false, 0, Math.PI * 1.75), 0xd9933b, p); const ch = k.mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.03, 28, 1, false, 0, Math.PI * 1.75), 0xf6d66b, p); ch.position.y = 0.05;
    for (let i = 0; i < 9; i++) { const a = 0.3 + i * 0.58, r = 0.32 + (i % 3) * 0.14; Cy(0.085, 0.085, 0.02, 0xb8322d, Math.sin(a) * r, 0.065, Math.cos(a) * r, p, 12); if (i % 2) Sp(0.035, 0x4f9a55, Math.sin(a + 0.3) * 0.55, 0.08, Math.cos(a + 0.3) * 0.55, p, 0); }
  });
  katori(4, 0xe08a4a, null, (t) => {
    for (let i = 0; i < 26; i++) { const n = To(0.14 + (i % 4) * 0.06, 0.03, i % 3 ? 0xf2d27a : 0xf7e0a0, t, 5, 14, Math.PI * 1.5); const a = i * 2.4, r = Math.sqrt(i / 26) * 0.75; n.position.set(Math.cos(a) * r, 0.06 + (1 - r) * 0.25, Math.sin(a) * r); n.rotation.set(Math.PI / 2 + (i % 3 - 1) * 0.35, 0, i); }
    for (let i = 0; i < 5; i++) Sp(0.09, i % 2 ? 0xb8322d : 0x4f9a55, Math.cos(i * 1.3) * 0.4, 0.34, Math.sin(i * 1.3) * 0.4, t, 1);
    for (const x of [-0.07, 0.07]) { const c = B(0.045, 0.045, 1.7, 0x7d5a3c, x, 0.65, -0.1, t); c.rotation.x = 0.7; }
  });
  katori(5, 0x5a3a2a, 'પનીર ટિક્કા', (t) => {
    B(1.3, 0.2, 0.7, 0x2b2b2e, 0, 0, 0, t); B(1.16, 0.02, 0.58, k.neon(0xff6a2a), 0, 0.2, 0, t);
    for (let j = 0; j < 5; j++) { const sk = G(t); sk.position.set(-0.46 + j * 0.23, 0.34, 0); const st = Cy(0.014, 0.014, 1.05, 0xbbbbbb, 0, 0, 0, sk, 5); st.rotation.x = Math.PI / 2; st.position.y = 0; [0xfff6e6, 0xd8553d, 0xf4a259, 0x6fa83a, 0xfff6e6, 0xf4a259].forEach((c, i) => B(0.13, 0.13, 0.1, c, 0, -0.065, -0.32 + i * 0.125, sk)); }
    steams.push(k.smoke(dyn(G(t)), 0, 0.5, 0, 0xcccccc, 1.1));
  });
  katori(6, 0xf6a9c4, 'આઈસ્ક્રીમ', (t) => {
    Cy(0.42, 0.24, 0.5, 0xd9a35a, 0, 0, 0, t, 14); To(0.42, 0.04, 0xc98a3a, t, 6, 24).rotation.x = Math.PI / 2; t.children[t.children.length - 1]!.position.y = 0.5;
    Sp(0.34, 0xf6a9c4, 0, 0.72, 0, t, 2); Sp(0.3, 0xa8e6cf, 0.05, 1.1, 0, t, 2); Sp(0.25, 0x7a4a2b, -0.03, 1.44, 0, t, 2); Sp(0.07, 0xc4564a, 0, 1.72, 0, t, 1); B(0.06, 0.5, 0.03, 0xe0a84a, 0.28, 1.1, 0, t).rotation.z = -0.5;
    for (let i = 0; i < 12; i++) B(0.05, 0.015, 0.015, [0xdcaa3e, 0x4f9c95, 0xc4564a][i % 3]!, Math.cos(i) * 0.26, 0.92 + (i % 3) * 0.06, Math.sin(i) * 0.3, t).rotation.y = i;
  });
  katori(7, 0xf7e1ea, 'કેક', (t) => {
    Cy(0.68, 0.68, 0.3, 0xf6a9c4, 0, 0, 0, t, 24); Cy(0.5, 0.5, 0.28, 0xffffff, 0, 0.3, 0, t, 24); Cy(0.33, 0.33, 0.26, 0xf6a9c4, 0, 0.58, 0, t, 24);
    for (let i = 0; i < 10; i++) { const a = i * 0.628; Sp(0.055, 0xc4564a, Math.cos(a) * 0.58, 0.33, Math.sin(a) * 0.58, t, 0); Sp(0.05, 0xfff6e6, Math.cos(a + 0.3) * 0.42, 0.6, Math.sin(a + 0.3) * 0.42, t, 0); }
    for (let i = 0; i < 3; i++) { const a = i * 2.1; Cy(0.02, 0.02, 0.18, 0xffffff, Math.cos(a) * 0.15, 0.84, Math.sin(a) * 0.15, t, 6); Sp(0.04, LAMPM, Math.cos(a) * 0.15, 1.06, Math.sin(a) * 0.15, t, 1).scale.y = 1.6; }
  });
  await breathe();
  // on the rim: rotis, rice, papad, chaas, pickle
  { const g = G(); for (let i = 0; i < 6; i++) Cy(0.62, 0.62, 0.04, i % 2 ? 0xe3b97a : 0xd9a968, (i % 2) * 0.05, i * 0.045, 0, g, 20); at(g, 6.95, 22.5); }
  { const g = G(), r = Sp(0.9, 0xf7f5ef, 0, 0, 0, g, 3); r.scale.y = 0.55; for (let i = 0; i < 14; i++) B(0.1, 0.03, 0.03, 0xe7dfc8, Math.cos(i * 2.4) * 0.6, 0.3 + (i % 3) * 0.06, Math.sin(i * 2.4) * 0.6, g).rotation.y = i; at(g, 6.95, 112.5); }
  { const g = G(); for (let i = 0; i < 3; i++) { const p = Cy(0.7, 0.7, 0.03, 0xe8c98a, i * 0.1, 0.02 + i * 0.05, i * 0.06, g, 18); p.rotation.z = i * 0.06; } at(g, 6.95, 202.5); }
  { const g = G(); Cy(0.3, 0.24, 0.6, RIM, 0, 0, 0, g, 16); Cy(0.27, 0.27, 0.03, 0xf7f5ef, 0, 0.58, 0, g, 16); Sp(0.05, 0x4f9a55, 0.05, 0.62, 0, g, 0); at(g, 6.95, 292.5); }
  for (const a of [67.5, 157.5, 247.5, 337.5]) { const g = G(); Cy(0.3, 0.24, 0.2, RIM, 0, 0, 0, g, 14); Cy(0.27, 0.27, 0.02, [0xc4564a, 0x6fa83a, 0xe08a2a, 0x8a3a1a][(a / 90) | 0]!, 0, 0.18, 0, g, 14); at(g, 6.9, a); }
  await breathe();
  // the waffle, and the favourite on top of it
  const heart = dyn(G());
  let beat = 0;
  {
    B(3.4, 0.22, 3.4, 0xd99a3d, 0, 0, 0, W.g); for (let i = 0; i < 7; i++) for (const r of [0, 1]) B(r ? 0.14 : 3.4, 0.12, r ? 3.4 : 0.14, 0xe2a94f, r ? -1.63 + i * 0.543 : 0, 0.22, r ? 0 : -1.63 + i * 0.543, W.g);
    for (let i = 0; i < 6; i++) B(0.1, 0.16 + (i % 2) * 0.14, 0.05, 0x7a3a14, -1.4 + i * 0.55, 0.16 - (i % 2) * 0.1, 1.71, W.g);
    B(0.5, 0.2, 0.5, 0xfff1a8, -1, 0.34, -0.9, W.g).rotation.y = 0.3; for (const [x, z] of [[1.2, 1.1], [-1.2, 1], [1.2, -1.1]] as const) { Sp(0.17, 0xc4564a, x, 0.46, z, W.g, 1); cone(0.09, 0.08, 5, 0x4f9a55, W.g).position.set(x, 0.62, z); }
    const h = k.building({ w: 1.5, d: 1.1, floors: 2, col: 0xf2c48a, shop: [favourites.favouriteFood], fg: '#7a3a14', plants: 2 }); W.at(h, 0.1, 0.34, -0.25, 0);
    { const s = sign([favourites.favouriteFood, 'The favourite'], 1.3, 0.44, { size: 78, fg: '#7a3a14', pw: 560, post: 0.12 }, h); s.position.set(0, 1.24, 0.42); }
    const hs = new THREE.Shape(); hs.moveTo(0, -0.3); hs.bezierCurveTo(-0.5, 0.05, -0.3, 0.4, 0, 0.18); hs.bezierCurveTo(0.3, 0.4, 0.5, 0.05, 0, -0.3);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.1, bevelEnabled: false }), k.basic(0xff5f7a)); m.position.z = -0.05; heart.add(m); heart.position.set(0.1, 2.6, -0.25); W.g.add(heart);
    const small = new THREE.ShapeGeometry(hs), love = k.burst(W.g, { cols: [0xff5f7a, 0xffa3b3, 0xffffff], n: 20, geo: small, up: 0.9, wide: 1.2, size: 0.3 }); love.o.position.set(0.1, 2.6, -0.25);
    k.surprise(heart, 'Share the love', 2.4, (p) => { beat = p ? Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) : 0; love(p); }, { pad: 0.4, glint: [0.28, 0.25, 0.1], size: 1.2 });
  }
  for (let a = 22.5; a < 360; a += 45) { const g = k.nocol(G()); Cy(0.025, 0.035, 1.2, 0x3d4549, 0, 0, 0, g, 6); B(0.1, 0.06, 0.1, LAMPM, 0, 1.2, 0, g); k.glow(g, 0.55, 0, 0.03, 0); if (a % 90 === 22.5) k.pointLight(g, 1.3, 4, 0xffc977, 0, 1.1, 0); at(g, 4.6, a); }
  const spoon = dyn(G()); { const b = Sp(0.5, RIM, 0, 0, 0, spoon, 2); b.scale.set(1, 0.35, 1.4); B(0.18, 0.08, 2.2, RIM, 0, 0, 1.6, spoon); } W.g.add(spoon);

  const ring = (r: number, a0: number, a1: number) => { const n = Math.max(1, Math.round(Math.abs(a1 - a0) / 9)); return Array.from({ length: n }, (_, i) => RP(r, a0 + ((a1 - a0) * (i + 1)) / n)); };
  npcP(k, W, ring(3.3, 0, 360), { look: { top: 0x8a5a8a } });
  npcP(k, W, ring(3.95, 300, -60), { look: { top: 0xdcaa3e, elder: true } });
  npcP(k, W, ring(3.4, 90, 450), { look: { top: 0x4f9c95, kid: true } });
  const hero = walkerP(k.walkers, W, me(k), 1.35);
  k.onUpdate((dt, t) => {
    for (const f of steams) f(dt);
    heart.rotation.y = t * 1.2; heart.scale.setScalar(1 + beat * 0.6); heart.position.y = 2.62 + Math.sin(t * 2) * 0.08;
    spoon.position.set(Math.cos(t * 0.15) * 11, 2.5 + Math.sin(t * 0.3), Math.sin(t * 0.15) * 11); spoon.rotation.set(t * 0.3, t * 0.2, 0);
  });
  const visit = (a0: number, mid: number, a1: number) => () => { hero.place(RP(3.55, a0)); const m = ring(3.55, a0, mid); m[m.length - 1] = { ...m[m.length - 1]!, w: 1.8, f: F(5.6, mid) }; hero.go([...m, ...ring(3.55, mid, a1)], () => { hero.face = F(5.6, a1); }); };
  const d = favourites.foodDistricts, cam = { up: 1, lookUp: 0.75, back: 1.7, side: 0.62 };
  const phases: Phase[] = [
    { space: true, at: [44, 20], dist: 2.6, sr: `Thali Planet: a world shaped like a giant steel thali. ${favourites.food.join('. ')}.`, on: () => hero.place(RP(3.55, -30), F(5.6, 0)) },
    { who: hero, cam, sr: `${d[0]} and ${d[1]}.`, on: visit(-30, 0, 45) },
    { who: hero, cam, sr: `${d[2]} and ${d[3]}.`, on: visit(45, 90, 135) },
    { who: hero, cam, sr: `${d[4]} and ${d[5]}.`, on: visit(135, 180, 225) },
    { who: hero, cam, sr: `${d[6]} and ${d[7]}.`, on: visit(225, 270, 315) },
    { who: hero, cam: { up: 0.95, lookUp: 1.15, back: 1.9 }, sr: `And the favourite, on a giant waffle in the middle: ${favourites.favouriteFood}.`, on: () => { hero.place(RP(3.55, 315)); hero.go([...ring(3.4, 315, 435), P(0.4, 0, 2.4), P(0.2, 0.34, 1.65), P(0.1, 0.34, 1.3)], () => { hero.face = new V3(0.1, 0.34, -0.25); }); } },
  ];
  return { main: W, phases };
}
