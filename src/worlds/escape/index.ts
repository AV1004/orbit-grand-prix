/**
 * Escape Island: a little ocean world with one island: a lagoon and beach on
 * one side, a snowy peak with a spiral trail on the other, and a campfire
 * at the summit.
 */
import * as THREE from 'three';
import { favourites } from '../../content/portfolio.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM, env } from '../../engine/core.ts';
import { V3, angDeg, fbm, unit, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { ll, walker, type LL } from '../../engine/walkers.ts';
import { holdItem } from '../../characters/anime.ts';
import { rigOf } from '../../characters/rig.ts';
import { clayCup, dog, me, npc } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(71);
  const { B, Cy, Co, Sp, To, G, rnd, pick, sign, tree, plant, dyn } = k;
  const OC = unit(-10, -30), MC = unit(22, 70), MID = unit(6, 20), RR = 10;
  /** degrees out to sea (negative on the island) */
  const coast = (v: V3) => angDeg(v, MID) - 64 - (fbm(v.x * 2.5, v.y * 2.5, v.z * 2.5) - 0.45) * 34;
  const W = k.world(RR, (v) => {
    const o = angDeg(v, OC);
    if (o < 11) return o < 5 ? 0x2f7f9a : o < 8.5 ? 0x3f9aaa : 0x6cc0c0;
    if (o < 20) return 0xe9d6a8;
    const shore = coast(v);
    if (shore > 0) return shore > 11 ? 0x2f7f9a : shore > 5 ? 0x3f9aaa : 0x6cc0c0;
    if (shore > -5) return 0xe9d6a8;
    const m = angDeg(v, MC);
    if (m < 30) return m < 26 ? 0x7a8a6a : 0x6f9a55;
    const n = fbm(v.x * 3, v.y * 3, v.z * 3);
    return n > 0.55 ? 0x5f9e4a : n > 0.45 ? 0x6fae55 : 0x82bd62;
  }, k.scene, 16);
  await breathe();
  // the mountain: a stepped cone sunk into the sphere
  const RB = 4.6, RT = 1.1, HM = 7, SINK = 1.2, TOP = HM - SINK;
  const hAt = (d: number) => (d <= RT ? TOP : Math.max(0, -SINK + (HM * (RB - d)) / (RB - RT) + (d * d) / (2 * RR)));
  { const g = k.nocol(G()); Cy(RT, RB, HM, 0x8a8f99, 0, -SINK, 0, g, 9); const sc = Cy(RT + 0.03, 2.28, 2.3, 0xf2f4f7, 0, TOP - 2.27, 0, g, 9); sc.scale.set(1.02, 1, 1.02); Cy(RB + 0.15, RB + 0.4, 1.3, 0x6f9a55, 0, -SINK, 0, g, 9); W.put(g, 22, 70); }
  const c = MC.clone(), e1 = new V3(0, 1, 0).projectOnPlane(c).normalize(), e2 = new V3().crossVectors(c, e1);
  const onM = (d: number, a: number) => c.clone().multiplyScalar(RR).addScaledVector(e1, Math.cos(a) * d).addScaledVector(e2, Math.sin(a) * d).normalize();
  const place = (o: THREE.Object3D, v: V3, h: number, f: V3 | null = null) => { o.position.copy(v).multiplyScalar(RR + h); W.orient(o, v, f); W.g.add(o); return o; };
  await breathe();
  // the trail: stone slabs cut into the slope
  const trail: LL[] = [], TN = 40;
  for (let i = 0; i <= TN; i++) { const d = 4.9 - i * (4.2 / TN), a = 3.4 + i * 0.27; trail.push({ v: onM(d, a), w: 0, h: hAt(d) + 0.1, f: null }); }
  trail.forEach((p, i) => { const n = trail[i + 1]; if (!n) return; for (let j = 0; j < 2; j++) { const v = p.v.clone().lerp(n.v, j / 2).normalize(), g = k.nocol(G()); B(0.62, 0.16, 0.42, i % 2 ? 0xd9cbb0 : 0xcbbca0, 0, -0.18, 0, g); place(g, v, p.h + ((n.h - p.h) * j) / 2, n.v); if (i % 5 === 0 && !j) { Cy(0.02, 0.025, 0.5, 0x6b4a2f, 0.34, -0.05, 0, g, 5); Sp(0.05, LAMPM, 0.34, 0.48, 0, g, 1); } } });
  for (let i = 0; i < 34; i++) { const d = 2.6 + (i % 5) * 0.5, a = i * 0.83, v = onM(d, a); if (trail.some((p) => p.v.angleTo(v) * RR < 0.6)) continue; place(k.nocol(tree('pine', 0.55 + (i % 3) * 0.15)), v, hAt(d) - 0.12); }
  await breathe();
  // summit camp
  const camp = dyn(G());
  let flare = 0, rock = 0;
  { const tent = k.mesh(new THREE.ConeGeometry(0.42, 0.52, 4), 0xdcaa3e, camp); tent.position.set(-0.45, 0.26, -0.3); tent.rotation.y = 0.78; B(0.18, 0.28, 0.02, 0x5a4030, -0.3, 0, 0.0, camp).rotation.set(-0.5, 0.78, 0); for (let i = 0; i < 5; i++) { const l = B(0.3, 0.05, 0.05, 0x6b4a2f, 0.3, 0, 0.1, camp); l.rotation.y = i * 0.63; } for (let i = 0; i < 7; i++) Sp(0.05, 0x8a8f99, 0.3 + Math.cos(i * 0.9) * 0.2, 0.02, 0.1 + Math.sin(i * 0.9) * 0.2, camp, 0); Cy(0.09, 0.09, 0.34, 0x7d5a3c, 0.72, 0, 0.3, camp, 8).rotation.z = 1.57; }
  const flames = [0, 1, 2].map((i) => { const f = k.mesh(new THREE.ConeGeometry(0.09 - i * 0.02, 0.32 - i * 0.07, 6), k.basic([0xff7a1a, 0xffb020, 0xffe27a][i]!), camp); f.castShadow = false; f.position.set(0.3, 0.16, 0.1); k.nopass(f); return f; });
  k.pointLight(camp, 2, 5, 0xff9a3a, 0.3, 0.5, 0.1); k.glow(camp, 1, 0.3, 0.03, 0.1, 0xff9a3a);
  const smoke = k.smoke(dyn(G(camp)), 0.3, 0.4, 0.1, 0xdddddd, 0.7);
  const sparks = k.burst(camp, { cols: [0xffb020, 0xff7a1a, 0xffe27a], n: 30, up: 1.4, wide: 0.45, fall: 0.6, size: 0.022 }); sparks.o.position.set(0.3, 0.3, 0.1);
  k.surprise(k.spot(camp, 0.7, 0.8, 0.7, 0.3, 0.35, 0.1), 'Stir the campfire', 2.4, (p) => { flare = Math.sin(p * Math.PI); sparks(p); }, { glint: [0.22, 0.3, 0.2] });
  place(camp, c, TOP, unit(0, 70));
  await breathe();
  // beach
  ([[2, -40], [5, -32], [10, -19], [6, -8], [0, -5], [-24, -52], [-30, -36], [-28, -14], [-12, -2]] as const).forEach(([a, b], i) => W.put(k.nocol(tree('palm', 0.75 + (i % 2) * 0.2)), a, b, { yaw: i * 50 }));
  { const g = G(); Cy(0.45, 0.5, 0.55, 0xc9a36a, 0, 0, 0, g, 12); Co(0.75, 0.55, 0xb89350, 0, 0.55, 0, g, 12); B(0.22, 0.36, 0.03, 0x6b4a2f, 0, 0, 0.48, g); for (const x of [-0.26, 0.26]) B(0.1, 0.12, 0.03, LAMPM, x, 0.22, 0.42, g); const s = sign('Beach Hut', 0.6, 0.16, { size: 70, fg: '#7a4a2a', pw: 320 }, g); s.position.set(0, 0.42, 0.52); W.put(g, 7.6, -26, { face: [-10, -30] }); }
  for (const [a, b] of [[3.4, -30.5], [3.2, -26.5]] as const) { const g = G(); B(0.22, 0.03, 0.5, 0xc4564a, 0, 0.15, 0, g).rotation.x = -0.4; B(0.22, 0.03, 0.25, 0xc4564a, 0, 0.12, 0.2, g); W.put(g, a, b, { face: [-10, -30] }); }
  { const g = k.nocol(G()); Cy(0.02, 0.02, 1, 0xf2efe6, 0, 0, 0, g, 6); for (let i = 0; i < 10; i++) { const u = k.mesh(new THREE.ConeGeometry(0.55, 0.22, 3, 1, false, (i / 10) * Math.PI * 2, Math.PI / 5), i % 2 ? 0xf2efe6 : 0xc4564a, g); u.position.y = 1.02; } W.put(g, 3.8, -28.5); }
  { const g = G(); Sp(0.13, 0xf2efe6, 0, 0.13, 0, g, 1); B(0.05, 0.24, 0.24, 0xc4564a, 0, 0.02, 0, g); W.put(g, 1.1, -33.5); W.put(dog(k, 0xe7e1cf), 1.2, -14.5, { yaw: 60 }); const sc = G(); Cy(0.16, 0.22, 0.16, 0xdcc08a, 0, 0, 0, sc, 8); Cy(0.08, 0.12, 0.14, 0xdcc08a, 0, 0.16, 0, sc, 8); B(0.08, 0.05, 0.01, 0xc4564a, 0.04, 0.42, 0, sc); Cy(0.008, 0.008, 0.18, 0x6b4a2f, 0, 0.3, 0, sc, 4); W.put(sc, 0.2, -13); }
  const kayak = dyn(G()); { const y = Sp(0.25, 0xdcaa3e, 0, 0, 0, kayak, 2); y.scale.set(2.4, 0.4, 0.62); Sp(0.13, 0x2f3d48, 0, 0.06, 0, kayak, 1).scale.set(1.4, 0.4, 0.8); B(0.035, 0.035, 0.9, 0x6b4a2f, 0, 0.12, 0, kayak).rotation.x = 0.4; for (const z of [-0.45, 0.45]) B(0.09, 0.03, 0.14, 0xc4564a, 0, 0.12 - z * 0.42, z, kayak); }
  const hull = G(); hull.add(...kayak.children); kayak.add(hull); W.put(kayak, -6, -26, { h: 0.06, face: [-6, -12] });
  { const splash = k.burst(kayak, { cols: [0xffffff, 0xbfe9f2], n: 24, up: 0.5, wide: 0.8, size: 0.035 }); k.surprise(kayak, 'Rock the kayak', 2.2, (p) => { rock = Math.sin(p * Math.PI); splash(p); }, { pad: 0.15, glint: [0.3, 0.3, 0.2] }); }
  { const j = G(); for (let i = 0; i < 9; i++) { B(0.5, 0.04, 0.2, i % 2 ? 0x9a7a5a : 0x8a6a4a, 0, 0.14, i * 0.22, j); if (i % 3 === 0) for (const x of [-0.24, 0.24]) Cy(0.03, 0.03, 0.34, 0x5a4030, x, -0.12, i * 0.22, j, 6); } W.put(j, -0.8, -36, { face: [-10, -33] }); }
  const waves = [0, 1, 2].map((i) => { const m = k.basic(0xffffff, { transparent: true, depthWrite: false }), r = To(1, 0.025, m, null, 4, 64); r.castShadow = false; r.rotation.x = Math.PI / 2; const g = dyn(G()); g.add(r); W.put(g, -10, -30, { h: 0.05 }); k.nopass(r); return { r, m, k: i / 3 }; });
  for (let i = 0; i < 12; i++) { const u = unit(-10 + (rnd() - 0.5) * 24, -30 + (rnd() - 0.5) * 24), a = angDeg(u, OC); if (a < 11 && a > 7 && u.y < -0.15) { const g = G(); Sp(0.3 + rnd() * 0.3, 0x8a8f99, 0, 0.05, 0, g, 0); place(g, u, 0); } }
  for (let i = 0; i < 90; i++) { const la = -60 + rnd() * 120, lo = -180 + rnd() * 360, u = unit(la, lo), a = angDeg(u, OC); if (a < 21 || coast(u) > -6 || angDeg(u, MC) < 31) continue; W.put(rnd() < 0.65 ? k.nocol(tree(pick(['neem', 'pine']), 0.7 + rnd() * 0.4)) : plant(0x4f9a55, 1.5), la, lo, { yaw: rnd() * 360 }); }
  W.grass(1400, (u) => { const a = angDeg(u, OC); return a > 21 && coast(u) < -6 && angDeg(u, MC) > 31; });
  k.clouds(W, 7, 5.6);
  for (const [a, b] of [[5.4, -37], [7, -13]] as const) k.lamp(W, a, b, [-10, -30], true);
  const flies = Array.from({ length: 14 }, () => { const f = dyn(new THREE.Mesh(new THREE.IcosahedronGeometry(0.025, 0), LAMPM)); W.g.add(f); k.nopass(f); return { f, a: rnd() * 6, r: 0.5 + rnd() * 1.1 }; });

  const hero = walker(k.walkers, W, me(k), 1.1), mug = clayCup(k);
  mug.visible = false; holdItem(k, hero.p, mug, 'hand', new V3(0, 0.03, 0.05));
  npc(k, W, [ll(-2, -13), ll(-14, -12)], { look: { top: 0xd98a3a } });
  npc(k, W, [ll(-20, -18), ll(-24, -32), ll(-21, -24)], { look: { top: 0x4f9c95, kid: true } });
  k.onUpdate((dt, t) => {
    for (const w of waves) { w.k = (w.k + dt * 0.12) % 1; w.r.scale.setScalar(0.4 + w.k * 1.3); w.m.opacity = Math.sin(w.k * Math.PI) * 0.6; }
    kayak.rotateX(Math.cos(t * 1.5) * 0.12 * dt);
    hull.rotation.x = Math.sin(t * 9) * 0.35 * rock; hull.position.y = rock * 0.12;
    flames.forEach((f, i) => f.scale.set(1 + flare * 0.5, (1 + Math.sin(t * 12 + i * 2) * 0.25) * (1 + flare * 1.3), 1 + flare * 0.5));
    smoke(dt);
    for (const o of flies) { o.a += dt * 0.6; o.f.position.copy(camp.position).addScaledVector(e1, Math.cos(o.a) * o.r).addScaledVector(e2, Math.sin(o.a * 1.3) * o.r).addScaledVector(c, 0.5 + Math.sin(o.a * 2) * 0.3); o.f.visible = env.tod === 'night'; }
  });
  const cup = (v: boolean) => { mug.visible = v; rigOf(hero.p).cup = v; };
  const loves = favourites.loves;
  const phases: Phase[] = [
    { space: true, at: [18, 14], dist: 3, sr: `Escape Island: a little ocean world. Things I love: ${loves.join(', ')}.`, on: () => { cup(false); hero.place(ll(1.4, -40), unit(1.6, -31)); } },
    { who: hero, cam: { yaw: -30 }, sr: 'The beach: palms, a hut, deck chairs, a kayak in the lagoon and waves rolling in.', on: () => { cup(false); hero.place(ll(1.4, -40)); hero.go([ll(1.6, -31, 1, 0, unit(-10, -28)), ll(1.4, -21.5)], () => { hero.face = unit(-10, -22); }); } },
    { who: hero, cam: { up: 0.95, back: 2 }, sr: 'The trail spirals up through the pines toward the snow line.', on: () => { cup(false); hero.place(trail[4]!); hero.go(trail.slice(5, 28)); } },
    { who: hero, cam: { yaw: 25, up: 0.85, back: 1.8 }, sr: 'The summit: a tent, a crackling campfire, fireflies and a sky full of stars.', on: () => { cup(false); hero.place(trail[27]!); hero.go([...trail.slice(28), { v: onM(0.55, 14.2), w: 0, h: TOP, f: null }], () => { hero.face = c; cup(true); }); } },
  ];
  return { main: W, phases };
}
