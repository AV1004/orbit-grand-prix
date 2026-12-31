/**
 * Origin: a tiny planet of old Ahmedabad (the pol lanes, the chai tapri, the
 * chabutro plaza, the Sabarmati riverfront) with the Academy moon circling
 * it. The about-me facts are shop boards; university is a moon base.
 */
import * as THREE from 'three';
import { contact, education, profile, signposts } from '../../content/portfolio.ts';
import { holdItem } from '../../characters/anime.ts';
import { rigOf } from '../../characters/rig.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM, WINM } from '../../engine/core.ts';
import { D2R, V3, angDeg, clamp, fbm, lerp, lonD, toonMat, unit, type Kit } from '../../engine/kit.ts';
import { loadModels, type ModelName } from '../../engine/models.ts';
import { BUILDING } from '../../engine/palette.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { ll, walker } from '../../engine/walkers.ts';
import { autoRickshaw, bench, clayCup, cow, dog, gradCap, me, npc, pigeon, scooter, scroll, standing } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

const SHOPS = [['ચા', 'Chai'], ['પાન', 'Paan'], ['દૂધ', 'Milk'], ['કરિયાણું', 'Grocery'], ['ફરસાણ', 'Farsan'], ['દવાખાનું', 'Clinic'], ['સાયકલ', 'Cycles']];
const RR = 12, U = 1 / (RR * D2R);
const RIV = 72, PLZ = unit(26, 34);
const lane = (lon: number) => 1.6 * Math.sin(lon * D2R * 5);
const side = (lat: number) => 34 + 1.4 * Math.sin(lat * D2R * 9);
const ring2 = (lon: number) => -24 + 2 * Math.sin(lon * D2R * 3), ring3 = (lon: number) => 30 + 2 * Math.sin(lon * D2R * 4 + 1), ring4 = (lon: number) => -46 + 2 * Math.sin(lon * D2R * 2);
const near = (a: number, b: number, w: number) => Math.abs(a - b) < w;

export default async function build(k: Kit): Promise<WorldDef> {
  const MODELS = await loadModels(k.base, ['house_a', 'house_b', 'house_c', 'house_d', 'tapri']);
  k.setSeed(7);
  const { B, Cy, Co, Sp, G, rnd, pick, sign, dyn, wire, plant, tree } = k;
  const W = k.world(RR, (v, lat, lon) => {
    const r = lonD(lon, RIV);
    if (r < 4.5) return r < 2.6 ? 0x3f8f9a : 0x5aa3a8;
    if (r < 6.5) return 0xb9b7aa;
    const onLane = (near(lat, lane(lon), 3.6) && lon > -66 && lon < 46) || (near(lon, side(lat), 3) && lat > 0 && lat < 22) || near(lat, ring2(lon), 2.2) || (near(lat, ring3(lon), 2.2) && !(lon > 20 && lon < 50)) || near(lat, ring4(lon), 2.2) || (Math.abs(lat - 26) < 2.2 && lon > 36 && lon < 68);
    if (onLane) return 0xd8d3c3;
    if (angDeg(v, PLZ) < 5.5) return 0xe0dccd;
    const n = fbm(v.x * 3, v.y * 3, v.z * 3);
    return n > 0.58 ? 0x7fb069 : n > 0.5 ? 0x8fbb73 : n > 0.42 ? 0xc9bc9a : 0xbfb79c;
  });

  await breathe();
  // ---- buildings ----
  const kinds: ModelName[] = ['house_a', 'house_b', 'house_c', 'house_d'];
  const lineLane = (latFn: (lon: number) => number, lon0: number, lon1: number, opt: { gap?: number; skip?: (lon: number, sd: number) => boolean; pol?: boolean } = {}) => {
    let lon = lon0;
    while (lon < lon1) {
      const w = 0.75 + rnd() * 0.5, d = 0.75 + rnd() * 0.35, stepDeg = ((Math.max(w, opt.pol ? 1.02 : 0) + 0.06) * U) / Math.cos(latFn(lon) * D2R);
      lon += stepDeg / 2;
      for (const sd of [1, -1]) {
        if (opt.skip?.(lon, sd)) continue;
        if (rnd() < (opt.gap ?? 0.08)) { if (rnd() < 0.6) W.put(tree('neem', 0.8 + rnd() * 0.4), latFn(lon) + sd * 1.3 * U, lon); continue; }
        let b: THREE.Group;
        if (opt.pol && rnd() < 0.55) { b = G(); b.add(MODELS[pick(kinds)].clone(true)); }
        else b = k.building({ w, d, floors: Math.min(3, 1 + ((rnd() * 3.2) | 0)), col: pick(BUILDING), two: rnd() < 0.3 ? pick(BUILDING) : 0, shop: rnd() < 0.3 ? pick(SHOPS) : null, plants: (rnd() * 3) | 0 });
        const off = (0.82 + d / 2 + rnd() * 0.08) * U;
        W.put(b, latFn(lon) + sd * off, lon, { face: [latFn(lon), lon], yaw: (rnd() - 0.5) * 8 });
      }
      lon += stepDeg / 2;
    }
  };
  await breathe();
  // Valay's house, then the about-me facts as shop boards
  const HOME = -50;
  const special: [number, THREE.Group][] = [
    [HOME, k.building({ w: 1, d: 0.9, floors: 2, col: 0x6a9fc8, two: 0x7fb0d4, name: ['વલય', profile.name.split(' ')[0]!], plants: 3 })],
    [-36, k.building({ w: 1.05, d: 0.9, floors: 2, col: 0xe7e1cf, shop: [signposts[1]!.value], big: true, fg: '#c4564a' })],
    [-22, k.building({ w: 1.05, d: 0.9, floors: 3, col: 0xa9cdb8, shop: [signposts[0]!.value, 'અમદાવાદ'], big: true })],
    [-8, k.building({ w: 1.05, d: 0.95, floors: 2, col: 0xd99a92, shop: [`${signposts[2]!.value} in production`], big: true, fg: '#1d3a5a' })],
  ];
  for (const [lon, b] of special) W.put(b, lane(lon) + 1.29 * U, lon, { face: [lane(lon), lon] });
  lineLane(lane, -64, 44, { pol: true, skip: (lon, sd) => (sd > 0 && special.some(([x]) => Math.abs(lon - x) < 6)) || (lon > 26 && sd > 0 && lon < 40) });
  for (let lat = 5; lat < 20; lat += 5.2) for (const sd of [1, -1]) {
    const b = k.building({ w: 0.9, d: 0.85, floors: 2 + ((rnd() * 2) | 0), plants: 2, shop: rnd() < 0.3 ? pick(SHOPS) : null });
    W.put(b, lat, side(lat) + (sd * 1.3 * U) / Math.cos(lat * D2R), { face: [lat, side(lat)] });
  }
  lineLane(ring2, -180, 180, { gap: 0.18 });
  lineLane(ring3, -180, 180, { gap: 0.2, skip: (lon) => lon > 14 && lon < 84 });
  lineLane(ring4, -180, 180, { gap: 0.25 });
  await breathe();
  // pol gate
  {
    const g = G();
    B(0.32, 1.6, 0.42, 0xd8b98a, -0.7, 0, 0, g); B(0.32, 1.6, 0.42, 0xd8b98a, 0.7, 0, 0, g); B(1.75, 0.3, 0.48, 0xcfa978, 0, 1.6, 0, g);
    for (let i = -1; i <= 1; i++) { Cy(0.1, 0.12, 0.12, 0xe6c99b, i * 0.55, 1.9, 0, g, 8); Sp(0.1, 0xe6c99b, i * 0.55, 2.1, 0, g, 1); }
    const s = sign(['પોળ', 'Pol'], 0.6, 0.24, { size: 70, fg: '#7d3a2a', pw: 320 }, g);
    s.position.set(0, 1.63, 0.25);
    k.nocol(g);
    W.put(g, lane(-66), -66, { face: [lane(-56), -56] });
  }
  await breathe();
  // poles, wires, lamps, laundry
  const poles: THREE.Vector3[] = [];
  for (let lon = -60; lon <= 40; lon += 9) {
    const la = lane(lon) - 3.3, g = k.nocol(G());
    Cy(0.03, 0.04, 1.85, 0x6b6560, 0, 0, 0, g, 6); B(0.42, 0.03, 0.03, 0x6b6560, 0, 1.72, 0, g);
    if (lon % 18 === 0) B(0.18, 0.22, 0.14, 0x5a6266, 0, 1.25, 0.06, g);
    W.put(g, la, lon, { face: [la, lon + 8] });
    poles.push(W.surf(la, lon, 1.8));
  }
  for (let i = 0; i < poles.length - 1; i++) { wire(W, poles[i]!, poles[i + 1]!, 0.1); wire(W, poles[i]!.clone().setLength(RR + 1.72), poles[i + 1]!.clone().setLength(RR + 1.72), 0.14); }
  for (let lon = -56; lon <= 36; lon += 12) wire(W, W.surf(lane(lon) - 3.3, lon, 1.78), W.surf(lane(lon + 4) + 5.6, lon + 4, 1.3), 0.08);
  for (let lon = -58; lon <= 40; lon += 16) k.lamp(W, lane(lon) + 3.1, lon, [lane(lon), lon], Math.abs(lon + 50) < 9 || Math.abs(lon + 10) < 9);
  for (let lon = -54; lon <= 30; lon += 14) {
    const a = W.surf(lane(lon) + 5.8, lon, 2.35), b = W.surf(lane(lon) - 5.8, lon + 2, 2.3);
    wire(W, a, b, 0.14, 0xcfcfcf);
    for (let i = 1; i < 6; i++) {
      const p = a.clone().lerp(b, i / 6);
      p.addScaledVector(p.clone().normalize(), -0.14 * 4 * (i / 6) * (1 - i / 6) - 0.09);
      const c = B(0.12, 0.16, 0.008, pick([0xc4564a, 0x4f9c95, 0xdcaa3e, 0xf2efe6, 0x8a5a8a]));
      c.position.copy(p);
      W.orient(c, p.clone().normalize(), unit(0, lon + 20));
      W.g.add(c);
    }
  }
  await breathe();
  // string lights over the first stretch
  for (let lon = -47; lon <= -5; lon += 14) {
    const a = W.surf(lane(lon) + 5, lon, 1.75), b = W.surf(lane(lon) - 5, lon + 3, 1.7);
    wire(W, a, b, 0.18, 0x3a3a3a);
    for (let i = 1; i < 9; i++) { const t = i / 9, p = a.clone().lerp(b, t); p.addScaledVector(p.clone().normalize(), -0.18 * 4 * t * (1 - t) - 0.03); const s = Sp(0.028, LAMPM, 0, 0, 0, W.g, 1); s.position.copy(p); }
  }
  await breathe();
  // street life
  for (let lon = -58; lon <= 36; lon += 7) if (rnd() < 0.55) W.put(scooter(k, pick([0xc4564a, 0x4f7fc4, 0xf2efe6, 0xdcaa3e, 0x2b2f33])), lane(lon) + (rnd() < 0.5 ? 1 : -1) * 2.9, lon, { yaw: (rnd() - 0.5) * 40 + 90 });
  for (let lon = -60; lon <= 36; lon += 5) if (rnd() < 0.5) {
    const g = G(), kk = rnd();
    if (kk < 0.4) for (let i = 0; i < 3; i++) { const pl = plant(pick([0x4f9a55, 0x6db36a]), 0.7 + rnd() * 0.5); pl.position.set(i * 0.17, 0, (i % 2) * 0.1); g.add(pl); }
    else if (kk < 0.7) { B(0.4, 0.04, 0.3, 0x8a6a4a, 0, 0, 0, g); B(0.4, 0.04, 0.3, 0x8a6a4a, 0, 0.06, 0, g); B(0.18, 0.16, 0.18, 0xc9bc9a, 0.05, 0.1, 0, g); }
    else { B(0.22, 0.2, 0.22, 0x8a6a4a, 0, 0, 0, g); B(0.18, 0.16, 0.18, 0x9a7a5a, 0.12, 0.2, 0.02, g); }
    W.put(g, lane(lon) + (rnd() < 0.5 ? 3.1 : -3.1), lon, { yaw: rnd() * 90 });
  }
  W.put(cow(k), lane(-28) - 1.9, -28, { yaw: 70 });
  W.put(dog(k), lane(-41) - 1.8, -41, { yaw: 30 });
  { const g = G(); B(0.75, 0.05, 0.4, 0xc9a36a, 0, 0.24, 0, g); for (const [x, z] of [[-0.34, -0.17], [0.34, -0.17], [-0.34, 0.17], [0.34, 0.17]] as const) B(0.04, 0.24, 0.04, 0x7d5a3c, x, 0, z, g); W.put(g, lane(-15) - 2.4, -15, { yaw: 80 }); }
  await breathe();
  // the chai tapri
  const tg = G();
  tg.add(MODELS.tapri.clone(true));
  // tap the stall and the kettle fills all five glasses
  {
    const pot = dyn(tg.getObjectByName('kettle')!), p0 = pot.position.clone(), r0 = pot.rotation.z;
    const flow = dyn(Cy(0.008, 0.012, 1, 0xb9733c, 0, 0, -0.12, tg, 6)); flow.visible = false;
    const ease = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
    k.surprise(k.spot(tg, 0.95, 0.62, 0.5, 0, 0.8, 0), 'Pour the chai', 5, (p) => {
      const out = ease(p / 0.14) * (1 - ease((p - 0.86) / 0.14)), x = -0.115 + ease((p - 0.18) / 0.62) * 0.36, tilt = ease((p - 0.12) / 0.06) * (1 - ease((p - 0.8) / 0.05));
      pot.position.set(lerp(p0.x, x, out), p0.y + out * 0.2, lerp(p0.z, -0.12, out));
      pot.rotation.z = r0 - tilt * 0.62;
      flow.visible = tilt > 0.9;
      flow.position.set(x + 0.135, 0.735, -0.12);
      flow.scale.y = 0.2;
    }, { glint: [0.42, -0.02, 0.2], size: 0.8 });
  }
  { const s = sign(['ચા', 'Chai'], 0.5, 0.24, { size: 80, fg: '#c4564a', pw: 300 }, tg); s.position.set(0, 0.96, 0.34); }
  for (let i = 0; i < 6; i++) Sp(0.025, LAMPM, -0.45 + i * 0.18, 1.14 - Math.sin((i / 5) * Math.PI) * 0.06, 0.32, tg, 1);
  k.glow(tg, 0.45, 0, 0.03, 0.4);
  const steam = k.smoke(dyn(G(tg)), -0.2, 0.8, 0, 0xffffff, 0.8);
  k.pointLight(dyn(G(tg)), 1.3, 3.5, 0xffc977, 0, 1.05, 0.5);
  W.put(tg, lane(42) + 0.2, 42, { face: [lane(32), 32] });
  W.put(autoRickshaw(k), lane(36) - 2.6, 36, { yaw: 100 });
  await breathe();
  // chabutro plaza
  const birds: THREE.Object3D[] = [];
  let flock = 0;
  {
    const g = G();
    Cy(0.42, 0.48, 0.14, 0xe7dfcf, 0, 0, 0, g, 10); Cy(0.08, 0.11, 1.45, 0xf0e8d8, 0, 0.14, 0, g, 10); B(0.42, 0.28, 0.42, 0xf0e8d8, 0, 1.59, 0, g); Co(0.38, 0.32, 0xc4564a, 0, 1.87, 0, g, 4);
    for (const [x, z, r] of [[0, 0.215, 0], [0, -0.215, 0], [0.215, 0, 1], [-0.215, 0, 1]] as const) { const h = B(0.12, 0.14, 0.02, WINM, x, 1.66, z, g); h.rotation.y = (r * Math.PI) / 2; }
    const bg = dyn(G(g));
    for (let i = 0; i < 7; i++) { const b = Sp(0.04, 0x9aa3ad, 0, 0, 0, bg, 1); b.userData.a = i; birds.push(b); }
    W.put(g, 26, 34);
    k.surprise(k.spot(g, 0.9, 1.4, 0.9, 0, 1.6, 0), 'Let the pigeons fly', 3.2, (p) => { flock = Math.sin(p * Math.PI); }, { glint: [0.3, 0.75, 0.2] });
  }
  W.put(tree('neem', 1.2), 29.6, 30); W.put(tree('neem', 1), 22.4, 38.5);
  k.lamp(W, 23.5, 30.5, [26, 34], true);
  W.put(bench(k), 23, 31, { face: [26, 34] }); W.put(bench(k), 29, 37, { face: [26, 34] });
  for (let i = 0; i < 10; i++) W.put(pigeon(k), 25 + Math.sin(i) * 2.4, 34 + Math.cos(i * 1.7) * 3, { yaw: i * 77 });
  await breathe();
  // Sabarmati riverfront
  for (let lat = 6; lat <= 46; lat += 1.5) { const g = G(); B(0.04, 0.28, 0.3, 0xe9e4d8, 0, 0, 0, g); B(0.03, 0.03, 0.3, 0xbfb6a2, 0, 0.28, 0, g); if (Math.abs(lat - 26) > 1.6) W.put(g, lat, RIV - 6.4, { face: [lat, RIV] }); }
  for (let lat = 10; lat <= 42; lat += 8) k.lamp(W, lat + (lat === 26 ? 2.4 : 0), RIV - 7.4, [lat, RIV], lat === 26);
  for (let lon = RIV - 5.4; lon <= RIV + 5.4; lon += 1.1) {
    const g = G();
    B(0.24, 0.06, 0.6, 0xd8cfbd, 0, 0.34, 0, g); B(0.24, 0.1, 0.03, 0xbfb6a2, 0, 0.4, 0.29, g); B(0.24, 0.1, 0.03, 0xbfb6a2, 0, 0.4, -0.29, g);
    W.put(g, 26, lon, { yaw: 0 });
  }
  for (const lon of [RIV - 3, RIV, RIV + 3]) { const g = G(); Cy(0.07, 0.1, 0.36, 0xcfc6b2, 0, 0, 0, g, 8); W.put(g, 26, lon); }
  { const boat = G(); B(0.7, 0.1, 0.24, 0x7d5a3c, 0, 0, 0, boat); B(0.5, 0.03, 0.18, 0xdcaa3e, 0, 0.1, 0, boat); W.put(boat, 34, RIV, { yaw: 80 }); const b2 = boat.clone(true); W.put(b2, 17, RIV - 1, { yaw: 60 }); }
  for (let i = 0; i < 70; i++) {
    const la = -62 + rnd() * 124, lo = -180 + rnd() * 360, c = new THREE.Color(W.colorFn(unit(la, lo), la, lo));
    if (c.g > c.r * 1.1) W.put(rnd() < 0.8 ? tree('neem', 0.7 + rnd() * 0.5) : plant(0x4f9a55, 1.4), la, lo, { yaw: rnd() * 360 });
  }
  await breathe();
  // kites
  const kites: { g: THREE.Group; km: THREE.Mesh; line: THREE.Line; p0: THREE.Vector3; i: number; dive: number }[] = [];
  const shape = new THREE.Shape(); shape.moveTo(0, 0.22); shape.lineTo(0.16, 0); shape.lineTo(0, -0.22); shape.lineTo(-0.16, 0); shape.closePath();
  for (let i = 0; i < 12; i++) {
    const lat = -8 + i * 5, lon = i < 7 ? -56 + i * 14 : RIV - 8 + (i % 3) * 7, h = 3 + (i % 4) * 0.6;
    const km = new THREE.Mesh(new THREE.ShapeGeometry(shape), toonMat({ color: pick([0xc4564a, 0xdcaa3e, 0x4f9c95, 0x8a5a8a, 0xf2efe6]), side: THREE.DoubleSide }));
    const g = dyn(G()); g.add(km); W.put(g, lat + 4, lon + 3, { h });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([W.surf(lat, lon, 1.4), g.position.clone()]), new THREE.LineBasicMaterial({ color: 0xe9e4d4 }));
    line.frustumCulled = false;
    W.g.add(line); k.nopass(line);
    const q = { g, km, line, p0: g.position.clone(), i, dive: 0 };
    kites.push(q);
    k.surprise(g, 'Make a kite dive', 2.6, (p) => { q.dive = p; }, { pad: 0.35, glint: i % 3 ? undefined : [0.2, 0.2, 0.02] });
  }
  W.grass(1800);
  k.clouds(W, 7, 4.5);

  await breathe();
  // ---- people of the pol ----
  const L = (lon: number, o = 0, w = 0) => ll(lane(lon) + o, lon, w);
  npc(k, W, [L(-60, 0.5), L(-20, 0.6), L(10, 0.4), L(-20, -0.4)], { look: { top: 0x8a5a8a } });
  npc(k, W, [L(20, -0.9), L(-40, -0.9), L(-55, -0.3), L(-10, -0.8)], { look: { top: 0x9aa3ad, elder: true } });
  npc(k, W, [L(-30, 0.8), L(30, 0.8)], { look: { top: 0xdcaa3e } });
  npc(k, W, [ll(24, 31), ll(28, 37), ll(24, 37), ll(28, 31)], { look: { top: 0x4f9c95, kid: true, s: 0.38 } });
  npc(k, W, [ll(28, 32), ll(23, 36), ll(27, 38)], { look: { top: 0x5a9a5a, kid: true, s: 0.36 } });
  npc(k, W, [ll(12, RIV - 8.4), ll(40, RIV - 8.4)], { look: { top: 0x4f7fc4 } });
  standing(k, W, L(44.2, 1.9), unit(lane(42), 42), { top: 0x7a8fb8, elder: true }, true);
  standing(k, W, L(41, -2), unit(lane(42), 42.5), { top: 0x5a9a5a });

  await breathe();
  // ---- little me ----
  const hero = walker(k.walkers, W, me(k), 1.1), cup = clayCup(k);
  cup.visible = false;
  holdItem(k, hero.p, cup, 'hand', new V3(0, 0.03, 0.05));

  await breathe();
  // ---- the Academy moon ----
  const pivot = G(k.scene);
  pivot.rotation.z = 0.25;
  const CR = ([[20, 10, 9], [-15, 40, 7], [35, -60, 6], [-30, -20, 8], [5, 120, 10], [-40, 160, 7], [50, 80, 5], [0, -120, 8]] as const).map(([a, b, r]) => [unit(a, b), r] as const);
  const MOON = k.world(4.2, (v) => {
    for (const [c, r] of CR) { const d = angDeg(v, c); if (d < r * 0.7) return 0x8d8f99; if (d < r) return 0xb7b9c2; }
    return fbm(v.x * 5, v.y * 5, v.z * 5) > 0.55 ? 0xa8aab4 : 0x9c9ea8;
  }, pivot, 4);
  MOON.noSky = true;
  MOON.g.position.set(30, 8, 0);
  const DOME = 0xe9edf2, TEAL = 0x4f9c95;
  const half = (r: number, s = 16) => new THREE.SphereGeometry(r, s, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  {
    const g = G();
    k.mesh(half(0.9), DOME, g); B(1.9, 0.08, 1.9, 0xcfd3da, 0, 0, 0, g);
    const glass = k.mesh(half(0.6), toonMat({ color: 0x8fd0d4, transparent: true, opacity: 0.75 }), g); glass.position.set(0, 0.9, 0); glass.scale.y = 0.6;
    Cy(0.92, 0.92, 0.08, TEAL, 0, 0, 0, g, 24);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B(0.12, 0.16, 0.02, WINM, Math.sin(a) * 0.86, 0.25, Math.cos(a) * 0.86, g).rotation.y = a; }
    const s = sign(['GTU · Moon Campus', `B.E. Computer Engineering · ${education[0]!.year}`], 1.4, 0.34, { size: 56, pw: 620, post: 0.5 }, g);
    s.position.set(0, 0, 1.15);
    MOON.put(g, 22, 0, { face: [0, 0] });
  }
  for (const [a, b, r] of [[18, -28, 0.45], [30, 26, 0.5], [6, 30, 0.38]] as const) { const g = G(); k.mesh(half(r, 14), DOME, g); Cy(r + 0.02, r + 0.02, 0.06, TEAL, 0, 0, 0, g, 20); B(0.14, 0.12, 0.02, WINM, 0, 0.12, r - 0.02, g); MOON.put(g, a, b, { face: [22, 0] }); }
  for (const [a, b, c, d] of [[22, 0, 18, -28], [22, 0, 30, 26], [22, 0, 6, 30]] as const) for (let i = 1; i < 8; i++) {
    const u = unit(a, b).lerp(unit(c, d), i / 8).normalize(), g = G(), tb = Cy(0.1, 0.1, 0.34, 0xcfd3da, 0, 0.1, 0, g, 10);
    tb.rotation.x = Math.PI / 2; tb.position.y = 0.12;
    MOON.g.add(g); MOON.orient(g, u, unit(c, d)); g.position.copy(u).multiplyScalar(MOON.r);
  }
  { const g = G(); Cy(0.55, 0.55, 0.04, 0x6f727c, 0, 0, 0, g, 20); B(0.36, 0.02, 0.06, 0xf2efe6, 0, 0.04, 0, g); B(0.06, 0.02, 0.36, 0xf2efe6, -0.15, 0.04, 0, g); B(0.06, 0.02, 0.36, 0xf2efe6, 0.15, 0.04, 0, g); MOON.put(g, -4, -10); }
  { const g = G(); Cy(0.03, 0.03, 0.8, 0x9aa0aa, 0, 0, 0, g, 6); const dsh = k.mesh(new THREE.SphereGeometry(0.28, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.35), toonMat({ color: DOME, side: THREE.DoubleSide }), g); dsh.position.y = 0.9; dsh.rotation.x = Math.PI * 0.8; MOON.put(g, 40, -10); }
  for (const [a, b] of [[0, 48], [-6, 52]] as const) { const g = G(); B(0.04, 0.2, 0.04, 0x9aa0aa, 0, 0, 0, g); const p = B(0.55, 0.03, 0.32, 0x2f4a6a, 0, 0.2, 0, g); p.rotation.x = -0.4; MOON.put(g, a, b, { face: [a, b + 20] }); }
  const flag = dyn(G());
  Cy(0.015, 0.015, 0.75, 0xdddddd, 0, 0, 0, flag, 6);
  const cloth = B(0.3, 0.18, 0.01, 0xc4564a, 0.15, 0.55, 0, flag);
  MOON.put(flag, 5, 15, { face: [0, 4] });
  {
    const g = G();
    B(0.26, 0.38, 0.2, 0x3f6fb8, 0, 0, 0, g); B(0.2, 0.03, 0.02, 0x1d2a3a, 0, 0.28, 0.1, g);
    const s = sign('Résumé', 0.36, 0.12, { size: 80, fg: '#1d3a5a', pw: 260, post: 0.2 }, g); s.position.set(0, 0.4, 0);
    MOON.put(g, 10, -14, { face: [0, -14] });
    k.tappable(g, 'Résumé (PDF)', contact.resume);
  }
  const grad = walker(k.walkers, MOON, me(k, 0.26), 0.38);
  holdItem(k, grad.p, gradCap(k), 'head', new V3(0, 0.2, 0));
  holdItem(k, grad.p, scroll(k), 'handL', new V3(0, 0.03, 0.05));

  let moonSpin = true;
  k.onUpdate((dt, t) => {
    if (moonSpin) pivot.rotation.y += dt * 0.035;
    steam(dt);
    for (const b of birds) { const a = t * 1.3 + (b.userData.a as number); const r = 0.42 + flock * 1.1; b.position.set(Math.cos(a) * r, 2.15 + Math.sin(a * 2) * 0.08 + flock * (0.7 + Math.sin(a * 3) * 0.35), Math.sin(a) * r); b.scale.set(1 + flock, flock > 0.05 ? 0.5 + Math.abs(Math.sin(t * 14 + a)) * 1.2 : 1, 1 + flock); }
    for (const q of kites) {
      q.g.position.copy(q.p0).add(new V3(Math.sin(t * 0.9 + q.i) * 0.12, Math.cos(t * 1.1 + q.i) * 0.08, Math.sin(t * 0.7 + q.i * 2) * 0.1));
      // a dive: down along its string, once round, and back up
      if (q.dive) q.g.position.multiplyScalar(1 - Math.sin(q.dive * Math.PI) ** 2 * 0.16);
      q.km.rotation.z = Math.sin(t * 1.3 + q.i) * 0.35 + q.dive * Math.PI * 4;
      const a = q.line.geometry.attributes.position!;
      a.setXYZ(1, q.g.position.x, q.g.position.y, q.g.position.z);
      a.needsUpdate = true;
    }
    cloth.rotation.y = Math.sin(t * 3) * 0.25;
  });
  const reset = () => { rigOf(hero.p).cup = false; cup.visible = false; moonSpin = true; };
  const front = lane(HOME) + 1.6;
  const edu = education[0]!;
  const phases: Phase[] = [
    { space: true, at: [30, -15], dist: 3.1, sr: `Origin: a tiny planet of old Ahmedabad. ${profile.name}, ${profile.role}, ${profile.location}.`, on: () => { reset(); hero.place(ll(front, HOME + 0.6), unit(front + 3, HOME + 0.6)); } },
    { who: hero, cam: { yaw: -62, back: 1.6, up: 0.6, side: 0 }, sr: `Valay's front door in a winding pol lane. ${profile.bio[0]}`, on: () => { reset(); hero.place(ll(front, HOME + 0.6), unit(front + 3, HOME + 0.6)); } },
    { who: hero, sr: `Shop boards along the lane: ${signposts.map((s) => `${s.label}: ${s.value}`).join('. ')}. ${profile.bio[1]}`, on: () => { reset(); hero.place(ll(front, HOME + 0.6), unit(front + 3, HOME + 0.6)); hero.go([L(-46, 0.4), L(-36, 1.4, 1.4), L(-22, 1.4, 1.4), L(-8, 1.4, 1.4), L(20, 0.2)]); } },
    { who: hero, cam: { yaw: -40 }, sr: `Chai at the tapri on the corner. ${profile.bio[2]}`, on: () => { reset(); hero.place(L(20, 0.2)); hero.go([L(39, 0.1)], () => { hero.face = W.surf(lane(42), 42).normalize(); rigOf(hero.p).cup = true; cup.visible = true; }); } },
    { who: hero, sr: 'Up the side lane to the plaza: the chabutro bird tower, pigeons, and kids running around.', on: () => { reset(); hero.place(L(39, 0.1)); hero.go([L(34, 1), ll(5, side(5)), ll(22, side(22))], () => { hero.face = unit(26, 34); }); } },
    { who: hero, cam: { yaw: 25 }, sr: 'The Sabarmati riverfront: railings, lamps, the bridge and kites over the water.', on: () => { reset(); hero.place(ll(22, side(22))); hero.go([ll(26, 39), ll(26, RIV - 8)], () => { hero.face = unit(26, RIV); }); } },
    { space: true, W: MOON, at: [24, -4], dist: 3.2, sr: `The Academy moon. ${edu.degree}, ${edu.college}, ${edu.institution}, ${edu.year}. CGPA ${edu.cgpa}.`, on: () => { reset(); moonSpin = false; grad.place(ll(8.6, 0), unit(0, 0)); } },
    {
      who: grad, cam: { yaw: 150, back: 1.9, up: 0.75 }, sr: 'He walks out of the Moon Campus in his graduation cap, past the résumé locker, and plants his flag.',
      on: () => { reset(); moonSpin = false; rigOf(grad.p).wave = false; grad.place(ll(8.6, 0), unit(7, -9)); grad.go([ll(7, -9, 1.2, 0, unit(10, -14)), ll(3, 8)], () => { grad.face = unit(5, 20); rigOf(grad.p).wave = true; }); },
    },
  ];
  return { main: W, phases, bake: [W, MOON] };
}
