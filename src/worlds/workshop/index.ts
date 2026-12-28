/**
 * Workshop Archipelago: floating islands joined by rope bridges, one per
 * project. Every sign is tappable, with Live and GitHub plates under it.
 */
import * as THREE from 'three';
import { projects, type Project } from '../../content/portfolio.ts';
import { animPerson } from '../../characters/rig.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { V3, clamp, mat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { P, walkerP, type PP } from '../../engine/walkers.ts';
import { dog, me, neighbour, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

interface Isle { x: number; y: number; z: number; r: number }
const by = (id: string): Project => projects.find((p) => p.id === id)!;
const spoken = (p: Project) => `${p.title}: ${p.description} Built with ${p.tech.join(', ')}.`;

/** A project's sign: title and tagline, with a plate for each link it has. */
function projectSign(k: Kit, p: Project, w: number): THREE.Group {
  const g = k.G();
  const h = w * 0.3, plates = [p.live && ['Live', p.live], p.github && ['GitHub', p.github]].filter((x): x is [string, string] => !!x);
  const s = k.sign([p.title, p.tagline], w, h, { size: 62, pw: 700, post: 0.62 }, g);
  if (plates.length) k.tappable(s, `${p.title}: ${p.live ? 'open the live site' : 'open the code'}`, p.live ?? p.github);
  plates.forEach(([label, href], i) => {
    const pl = k.sign(label, w * 0.42, 0.2, { size: 74, pw: 300, bg: label === 'GitHub' ? '#2b3236' : '#2b8a7e', fg: '#ffffff', frame: 0x4a5257 }, g);
    pl.position.set(plates.length > 1 ? (i - 0.5) * w * 0.48 : 0, 0.36, 0.02);
    k.tappable(pl, `${p.title}: ${label}`, href);
  });
  return g;
}

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(21);
  const { B, Cy, Sp, G, rnd, pick, sign, tree, dyn, nocol } = k;
  const W = k.pathWorld(8);
  const helio = by('heliosphere'), ecom = by('ecomsphere'), schema = by('designschema'), cherry = by('cherry-fields');
  const small = projects.filter((p) => p.kind === 'personal' && !p.featured);
  const I = {
    hub: { x: 0, y: 0, z: 0, r: 2.1 }, helio: { x: -5.4, y: 1.3, z: -1.6, r: 2.1 }, ecom: { x: -2.4, y: 2.5, z: -6.4, r: 2.1 },
    schema: { x: 4, y: 1.8, z: -5.8, r: 2.1 }, cherry: { x: 6.2, y: 0.5, z: 1, r: 2.3 }, market: { x: 1.4, y: -1.1, z: 6, r: 2.7 },
  } satisfies Record<string, Isle>;
  const v = (s: Isle) => new V3(s.x, s.y, s.z);
  for (const s of Object.values(I)) {
    const g = k.floatRock(s.r, 2 + s.r, pick([0x8a7f74, 0x7d7468, 0x968a7c]), 0x7fb069); g.position.set(s.x, s.y, s.z); W.g.add(g); nocol(g);
    const path = new THREE.Mesh(new THREE.CircleGeometry(s.r * 0.62, 24), mat(0xd8d3c3)); path.receiveShadow = true; path.rotation.x = -Math.PI / 2; path.position.set(s.x, s.y + 0.012, s.z); W.g.add(path);
  }
  await breathe();
  // rope bridges
  const bridge = (a: Isle, b: Isle): PP[] => {
    const A = v(a), Z = v(b), d = Z.clone().sub(A); d.y = 0;
    const dir = d.normalize(), p0 = A.clone().addScaledVector(dir, a.r * 0.92), p1 = Z.clone().addScaledVector(dir, -b.r * 0.92);
    const N = Math.max(8, Math.round(p0.distanceTo(p1) / 0.26)), pts: V3[] = [];
    for (let i = 0; i <= N; i++) { const t = i / N, p = p0.clone().lerp(p1, t); p.y -= Math.sin(t * Math.PI) * 0.35; pts.push(p); }
    for (let i = 0; i < N; i++) { const g = G(); B(0.6, 0.04, 0.22, i % 3 ? 0x9a7a5a : 0x8a6a4a, 0, -0.04, 0, g); g.position.copy(pts[i]!).add(pts[i + 1]!).multiplyScalar(0.5); g.lookAt(pts[i + 1]!); W.g.add(g); }
    for (const o of [-0.32, 0.32]) {
      const side = new V3(-dir.z, 0, dir.x).multiplyScalar(o), rail = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(side).add(new V3(0, 0.32, 0))));
      k.mesh(new THREE.TubeGeometry(rail, N, 0.014, 5), 0xc9a36a, W.g);
      for (let i = 0; i <= N; i += 3) { const g = G(); B(0.035, 0.34, 0.035, 0x5a4030, 0, -0.02, 0, g); g.position.copy(pts[i]!).add(side); W.g.add(g); if (i % 6 === 0) Sp(0.04, LAMPM, 0, 0.36, 0, g, 1); }
    }
    for (const p of [p0, p1]) { const g = G(); B(0.07, 0.42, 0.07, 0x6b4a2f, -0.4, 0, 0, g); B(0.07, 0.42, 0.07, 0x6b4a2f, 0.4, 0, 0, g); g.position.copy(p); g.lookAt(p.clone().add(dir)); W.g.add(g); }
    return pts.map((p) => P(p.x, p.y, p.z));
  };
  const R = { helio: bridge(I.hub, I.helio), ecom: bridge(I.helio, I.ecom), schema: bridge(I.ecom, I.schema), cherry: bridge(I.schema, I.cherry), market: bridge(I.cherry, I.market) };
  bridge(I.market, I.hub);
  const onI = (s: Isle, dx = 0, dz = 0) => P(s.x + dx, s.y, s.z + dz);
  /** Put a group on an island, set back from where little-me arrives, facing him. */
  const stage = (g: THREE.Object3D, s: Isle, from: Isle, back = 0.55) => {
    const d = v(from).sub(v(s)); d.y = 0; d.normalize();
    g.position.set(s.x - d.x * back, s.y, s.z - d.z * back);
    g.rotation.y = Math.atan2(d.x, d.z);
    W.g.add(g);
  };
  const greens = (s: Isle, busy: Isle[], n = 5) => {
    for (let i = 0; i < 14 && n; i++) {
      const a = i * 0.45 + 0.2, dir = new V3(Math.cos(a), 0, Math.sin(a));
      if (busy.some((b) => { const d = v(b).sub(v(s)); d.y = 0; return d.normalize().dot(dir) > 0.45; })) continue;
      const t = nocol(tree(rnd() < 0.8 ? 'neem' : 'pine', 0.45 + rnd() * 0.25)); t.position.set(s.x + dir.x * s.r * 0.88, s.y, s.z + dir.z * s.r * 0.88); W.g.add(t); n--;
    }
  };
  greens(I.hub, [I.helio, I.market]); greens(I.helio, [I.hub, I.ecom]); greens(I.ecom, [I.helio, I.schema]); greens(I.schema, [I.ecom, I.cherry]);

  await breathe();
  // hub: signpost
  {
    const g = nocol(G());
    Cy(0.04, 0.05, 1.5, 0x6b4a2f, 0, 0, 0, g, 6);
    ([[helio.title, I.helio], [ecom.title, I.ecom], [schema.title, I.schema], [cherry.title, I.cherry], ['Market', I.market]] as [string, Isle][]).forEach(([n, to], i) => {
      const s = sign(n, 0.82, 0.17, { size: 66, pw: 460, fg: '#3b4a4f' }, g), a = Math.atan2(-(to.z - 0.3), to.x - 0.3);
      s.position.set(Math.cos(a) * 0.3, 1.28 - i * 0.21, -Math.sin(a) * 0.3); s.rotation.y = Math.cos(a) < 0 ? a + Math.PI : a;
    });
    g.position.set(0.3, 0, 0.3); W.g.add(g);
    const d = dog(k); d.position.set(-0.8, 0, 0.9); d.rotation.y = 0.8; W.g.add(d);
  }
  await breathe();
  // Heliosphere: an observatory with a mini star system over its dome
  const mini: { o: THREE.Mesh; r: number; a: number; s: number }[] = [];
  {
    const g = G();
    Cy(0.8, 0.85, 0.8, 0xe9edf2, 0, 0, 0, g, 20); k.mesh(new THREE.SphereGeometry(0.8, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x8fb0c4, g).position.y = 0.8;
    B(0.24, 0.62, 0.08, 0x2f3d48, 0, 0.9, 0.62, g).rotation.x = -0.55; B(0.26, 0.42, 0.04, 0x7d5a3c, 0, 0, 0.84, g);
    for (const a of [-0.8, 0.8]) { const w = B(0.18, 0.2, 0.04, LAMPM, Math.sin(a) * 0.83, 0.34, Math.cos(a) * 0.83, g); w.rotation.y = a; }
    const sys = dyn(G(g)); sys.position.y = 2.15; Sp(0.18, LAMPM, 0, 0, 0, sys, 2);
    [0.38, 0.58, 0.8].forEach((r, i) => { const o = k.To(r, 0.008, LAMPM, sys, 4, 48); o.rotation.x = Math.PI / 2; mini.push({ o: Sp(0.06 + i * 0.015, [0xd99a92, 0x4f9c95, 0xdcaa3e][i]!, r, 0, 0, sys, 1), r, a: i * 2, s: 1.2 - i * 0.3 }); });
    const sg = projectSign(k, helio, 1.35); sg.position.set(-0.95, 0, 1.15); sg.rotation.y = 0.35; g.add(sg);
    stage(g, I.helio, I.hub);
    k.surprise(k.spot(g, 1.7, 0.7, 1.7, 0, 2.15, 0), 'Spin the little star system', 3, (p) => { whirl = Math.sin(p * Math.PI); sys.scale.setScalar(1 + whirl * 0.35); }, { glint: [0.2, 0.25, 0.5] });
  }
  await breathe();
  // EcomSphere: a shop with floating products
  let whirl = 0, juggle = 0;
  const prods: { o: THREE.Mesh; y: number }[] = [];
  {
    const g = k.building({ w: 1.6, d: 1, floors: 1, col: 0xe8b4b8, shop: [ecom.title], big: true, fg: '#c4564a' });
    [[-0.45, 0xdcaa3e], [0, 0x4f9c95], [0.45, 0x8a5a8a]].forEach(([x, c], i) => { Cy(0.09, 0.12, 0.2, 0xf2efe6, x, 0.66, 0, g, 8); const y = i === 1 ? 1.12 : 1.06, o = i === 1 ? Sp(0.13, c!, x, y, 0, g, 1) : B(0.2, 0.2, 0.2, c!, x, y, 0, g); dyn(o); prods.push({ o, y }); });
    const pop = k.burst(g, { cols: [0xdcaa3e, 0x4f9c95, 0xc4564a, 0xfff6d8], up: 0.9, wide: 0.9, size: 0.035 }); pop.o.position.set(0, 1.1, 0);
    k.surprise(k.spot(g, 1.3, 0.55, 0.5, 0, 1.08, 0), 'Juggle the products', 2.2, (p) => { juggle = p; pop(p); }, { glint: [0.45, 0.2, 0.25] });
    const sg = projectSign(k, ecom, 1.35); sg.position.set(-0.95, 0, 1.05); sg.rotation.y = 0.35; g.add(sg);
    stage(g, I.ecom, I.helio);
  }
  await breathe();
  // DesignSchema: blueprint office and a drawing board
  {
    const g = k.building({ w: 1.3, d: 1, floors: 2, col: 0x8fb0c4 });
    const tex = k.canvasTex(420, 285, (c) => {
      c.strokeStyle = '#cfe8ff'; c.lineWidth = 3; c.fillStyle = '#2b65aa';
      for (const [x, y, bw, bh] of [[30, 40, 120, 90], [260, 30, 130, 80], [150, 170, 130, 90]] as const) { c.fillRect(x, y, bw, bh); c.strokeRect(x, y, bw, bh); c.beginPath(); c.moveTo(x, y + 26); c.lineTo(x + bw, y + 26); for (let r = 44; r < bh; r += 18) { c.moveTo(x + 12, y + r); c.lineTo(x + bw * 0.6, y + r); } c.stroke(); }
      c.setLineDash([8, 6]); c.beginPath(); c.moveTo(150, 85); c.lineTo(260, 70); c.moveTo(90, 130); c.lineTo(180, 170); c.moveTo(325, 110); c.lineTo(250, 170); c.stroke();
    }, '#1d4f8f');
    const st = G(g); st.position.set(0.95, 0, 0.75); st.rotation.y = -0.4;
    for (const x of [-0.4, 0.4]) B(0.04, 0.9, 0.04, 0x7d5a3c, x, 0, 0, st);
    B(1.14, 0.79, 0.03, 0x7d5a3c, 0, 0.42, 0.01, st);
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.75), new THREE.MeshBasicMaterial({ map: tex })); bp.position.set(0, 0.815, 0.035); st.add(bp);
    const sg = projectSign(k, schema, 1.35); sg.position.set(-0.8, 0, 1.1); sg.rotation.y = 0.3; g.add(sg);
    stage(g, I.schema, I.ecom);
  }
  await breathe();
  // Cherry Fields Explorer: a blossom grove with an explorer strolling round it
  const explorer = neighbour(k, { top: 0xd99a92, s: 0.38 });
  {
    const g = G();
    for (const [x, z, s] of [[-1, -0.7, 1], [-0.3, -1.2, 1.15], [0.6, -1, 0.9], [1.2, -0.4, 1.1], [-1.4, 0.1, 0.8], [1.4, 0.5, 0.85]] as const) { const t = nocol(tree('blossom', s)); t.position.set(x, 0, z); g.add(t); }
    for (let i = 0; i < 22; i++) { const pt = Sp(0.04, 0xf7cadb, (rnd() - 0.5) * 2.8, 0.02, (rnd() - 0.5) * 2.4, g, 0); pt.scale.y = 0.3; }
    explorer.userData.dyn = true; g.add(explorer);
    const sg = projectSign(k, cherry, 1.35); sg.position.set(-0.85, 0, 0.75); sg.rotation.y = 0.35; g.add(sg);
    const petal = new THREE.CircleGeometry(1, 5), fall = k.burst(g, { cols: [0xf7cadb, 0xffe3ec, 0xeba4c0], n: 60, geo: petal, up: 0.45, fall: 4.6, wide: 1.7, from: 0.8, size: 0.05 }); fall.o.position.set(0.1, 1.25, -0.45);
    k.surprise(k.spot(g, 1.9, 0.9, 0.8, 0.4, 1.15, -0.8), 'Shake the cherry trees', 3.4, fall, { glint: [0.2, 0.45, 0.75], size: 1.2 });
    stage(g, I.cherry, I.schema, 0.35);
  }
  await breathe();
  // Market island: a stall for every smaller project
  {
    const m = I.market, free: number[] = [];
    const taken = [I.cherry, I.hub].map((b) => Math.atan2(b.z - m.z, b.x - m.x));
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; if (taken.every((t) => Math.abs(((a - t + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 0.3)) free.push(a); }
    small.forEach((p, i) => {
      const a = free[Math.round((i / small.length) * (free.length - 1))]!, st = G(), c = [0x8fb0c4, 0xdcaa3e, 0x8a5a8a, 0x4f9c95, 0xc4564a][i % 5]!;
      B(0.82, 0.42, 0.34, 0xe3cfa5, 0, 0, 0, st); B(0.86, 0.04, 0.38, 0x7d5a3c, 0, 0.42, 0, st);
      for (const x of [-0.37, 0.37]) B(0.035, 0.72, 0.035, 0x7d5a3c, x, 0.42, -0.13, st);
      for (let j = 0; j < 5; j++) { const aw = B(0.19, 0.04, 0.5, j % 2 ? 0xf2efe6 : c, (j - 2) * 0.19, 1.13, 0, st); aw.rotation.x = 0.2; }
      for (let j = 0; j < 3; j++) Sp(0.05, pick([0xc4564a, 0xdcaa3e, 0x4f9c95]), -0.22 + j * 0.22, 0.5, 0, st, 1);
      const sg = sign([p.title, p.tagline], 0.84, 0.25, { size: 62, pw: 460, fg: '#3b4a4f' }, st); sg.position.set(0, 0.74, 0.2);
      k.tappable(st, `${p.title}: ${p.tagline}`, p.live ?? p.github);
      st.position.set(m.x + Math.cos(a) * 2.15, m.y, m.z + Math.sin(a) * 2.15); st.rotation.y = -a - Math.PI / 2; nocol(st); W.g.add(st);
    });
    const l = nocol(G()); Cy(0.03, 0.04, 1.6, 0x3d4549, 0, 0, 0, l, 6); Sp(0.1, LAMPM, 0, 1.65, 0, l, 1); k.glow(l, 1.2, 0, 0.03, 0); k.pointLight(l, 1.4, 4, 0xffc977, 0, 1.5, 0); l.position.set(m.x, m.y, m.z); W.g.add(l);
  }
  for (const [s, dx, dz] of [[I.hub, -0.9, -0.9], [I.helio, 1.2, -0.9], [I.ecom, 1.35, 0.7], [I.schema, 1.2, 0.9], [I.cherry, -0.6, 1.7]] as const) { const l = k.lampPost(true); l.position.set(s.x + dx, s.y, s.z + dz); W.g.add(l); }

  npcP(k, W, [onI(I.hub, -0.7, 0.4), onI(I.hub, 0.7, -0.6)], { look: { top: 0xdcaa3e } });
  npcP(k, W, [onI(I.market, 0.6, -0.5), onI(I.market, -0.7, 0.5), onI(I.market, 0.7, 0.7)], { look: { top: 0x7a8fb8, elder: true } });
  npcP(k, W, [onI(I.market, -0.9, -0.5), onI(I.market, 0.2, 1)], { look: { top: 0x4f9c95, kid: true } });
  const hero = walkerP(k.walkers, W, me(k), 1.25);
  k.onUpdate((dt, t) => {
    for (const p of mini) { p.a += dt * p.s * (1 + whirl * 7); p.o.position.set(Math.cos(p.a) * p.r, 0, Math.sin(p.a) * p.r); }
    prods.forEach((p, i) => { const j = clamp(juggle * 1.6 - i * 0.2, 0, 1); p.o.rotation.y = t + i + j * 12.6; p.o.position.y = p.y + Math.sin(t * 2 + i) * 0.05 + Math.sin(j * Math.PI) * 0.55; });
    animPerson(explorer, dt, true, 0.6);
    const a = t * 0.75;
    explorer.position.set(0.3 + Math.cos(a) * 0.42, 0, -0.15 - Math.sin(a) * 0.42); explorer.rotation.y = a + Math.PI;
  });
  const toward = (s: Isle, t: Isle, d: number) => { const dir = v(t).sub(v(s)); dir.y = 0; dir.normalize(); return onI(s, dir.x * d, dir.z * d); };
  /** From where he stood on `from`, round its rim past the exhibit, over the bridge to `to`. */
  const visit = (from: Isle, to: Isle, route: PP[], prev: Isle | null, d = 1.25) => () => {
    const rim: PP[] = [];
    if (prev) {
      const ang = (o: Isle) => Math.atan2(o.z - from.z, o.x - from.x), a0 = ang(prev), da = ((ang(to) - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      for (let i = 1; i <= 8; i++) rim.push(onI(from, Math.cos(a0 + (da * i) / 8) * from.r * 0.9, Math.sin(a0 + (da * i) / 8) * from.r * 0.9));
    }
    hero.place(prev ? toward(from, prev, 1.25) : onI(from), prev ? null : v(to));
    hero.go([...rim, ...route, toward(to, from, d)], () => { hero.face = v(to); });
  };
  const phases: Phase[] = [
    { space: true, at: [30, 20], dist: 3, sr: `Workshop Archipelago: floating islands joined by rope bridges. Every island is a project: ${[helio, ecom, schema, cherry].map((p) => p.title).join(', ')}, and a market of ${small.length} smaller ones.`, on: () => hero.place(onI(I.hub), v(I.helio)) },
    { who: hero, cam: { tall: 1.7, up: 1.05, lookUp: 0.75, aim: -0.45 }, sr: spoken(helio), on: visit(I.hub, I.helio, R.helio, null) },
    { who: hero, cam: { tall: 1.7, up: 1.05, lookUp: 0.75, aim: -0.45 }, sr: spoken(ecom), on: visit(I.helio, I.ecom, R.ecom, I.hub) },
    { who: hero, cam: { tall: 1.7, up: 1.05, lookUp: 0.75, aim: -0.45 }, sr: spoken(schema), on: visit(I.ecom, I.schema, R.schema, I.helio) },
    { who: hero, cam: { tall: 1.7, up: 1.05, lookUp: 0.75, aim: -0.45 }, sr: spoken(cherry), on: visit(I.schema, I.cherry, R.cherry, I.ecom) },
    { who: hero, cam: { up: 0.95, back: 1.9 }, sr: `The market: ${small.map((p) => `${p.title}, ${p.tagline.toLowerCase()}`).join('; ')}.`, on: visit(I.cherry, I.market, R.market, I.schema, 0.9) },
  ];
  return { main: W, phases };
}
