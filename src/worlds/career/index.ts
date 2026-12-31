/**
 * Career Spire: a floating terraced tower. Each terrace is one chapter of
 * work, joined by spiral ramps, the newest glowing at the top. Titles, dates
 * and labels come from portfolio.ts.
 */
import * as THREE from 'three';
import { experience, projects, type Experience } from '../../content/portfolio.ts';
import { rigOf } from '../../characters/rig.ts';
import { Board, type BoardOpts } from '../../engine/boards.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { D2R, V3, mat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { P, walkerP, type PP } from '../../engine/walkers.ts';
import { me, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

const job = (s: string): Experience => experience.find((e) => e.company.startsWith(s))!;
const title = (id: string) => projects.find((p) => p.id === id)!.title;
const when = (e: Experience) => `${e.role} · ${e.start} – ${e.end}`;
const spoken = (e: Experience) => `${e.company}. ${when(e)}. ${e.groups.map((g) => `${g.label ? g.label + ': ' : ''}${g.highlights.join(' ')}`).join(' ')}`;

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(11);
  const { B, Cy, Co, Sp, G, rnd, pick, sign, tree, tower2, dyn } = k;
  const trix = job('Trixcape'), free = job('Freelance'), meru = job('Meru'), espark = job('eSparkBiz');
  const W = k.pathWorld(7.5);
  const xz = (r: number, a: number) => [Math.cos(a * D2R) * r, Math.sin(a * D2R) * r] as const;
  const F = (r: number, a: number, y: number) => { const [x, z] = xz(r, a); return new V3(x, y, z); };
  const RP = (r: number, a: number, y: number, o: { w?: number; f?: V3 } = {}): PP => { const [x, z] = xz(r, a); return P(x, y, z, o); };
  const ringPut = (obj: THREE.Object3D, r: number, a: number, y: number, face: 'out' | 'in' = 'out') => { const [x, z] = xz(r, a); return W.at(obj, x, y, z, face === 'out' ? 90 - a : 270 - a); };

  /** what each company's stop has to read */
  const boards: Record<'first' | 'meru' | 'espark', Board[]> = { first: [], meru: [], espark: [] };
  /** a tower's window bands, lighting up from the ground */
  const floors = (w: number, d: number, h: number): BoardOpts['lit'] => (add) => { for (let f = 0; f < Math.floor(h / 0.42) - 1; f++) add(w + 0.03, 0.135, d + 0.03, 0, 0.2775 + f * 0.42, 0); };
  const esparkBoard = (g: THREE.Object3D, i: number, name: string, z: number, lit?: BoardOpts['lit']) => {
    const b = new Board(k, g, name, espark.groups[i]!.board, { y: 0.62, z, below: 0.27, lit });
    boards.espark.push(b);
    k.glint(g, 0.5, 0.66, z + 0.06, () => b.seen);
  };

  await breathe();
  // terraces, core, rock
  const LV = [{ r: 5.3, y: 0, top: 0x7fb069, rim: 0x8a7f74 }, { r: 4.3, y: 3.3, top: 0xc9cdbf, rim: 0x9a9286 }, { r: 3.3, y: 6.6, top: 0xd9dde3, rim: 0xaab0b8 }];
  for (const l of LV) {
    Cy(l.r, l.r, 0.4, l.top, 0, l.y - 0.4, 0, W.g, 40); Cy(l.r + 0.04, l.r + 0.04, 0.12, l.rim, 0, l.y - 0.52, 0, W.g, 40);
    for (let i = 0; i < 36; i++) { const [x, z] = xz(l.r - 0.1, i * 10); B(0.04, 0.22, 0.04, 0x4a5257, x, l.y, z, W.g); }
    const ring = k.To(l.r - 0.1, 0.014, 0x4a5257, W.g, 4, 96); ring.rotation.x = Math.PI / 2; ring.position.y = l.y + 0.22;
    const t = new THREE.Mesh(new THREE.RingGeometry(l.r - 1.25, l.r - 0.55, 64), mat(0xd8d3c3)); t.receiveShadow = true; t.rotation.x = -Math.PI / 2; t.position.y = l.y + 0.012; W.g.add(t);
  }
  Cy(1.1, 1.4, 7, 0xb7bfb3, 0, -0.4, 0, W.g, 16);
  for (let y = 0.4; y < 6.6; y += 0.55) Cy(1.13, 1.13, 0.06, 0x8fb0c4, 0, y, 0, W.g, 16);
  { const c = Co(5.2, 5.5, 0x8a7f74, 0, 0, 0, W.g, 10); c.rotation.x = Math.PI; c.position.y = -0.4 - 2.75; const c2 = Co(3, 3, 0x7a7066, 0, 0, 0, W.g, 8); c2.rotation.x = Math.PI; c2.position.set(0.8, -5.6, 0.5); }
  await breathe();
  // spiral ramps
  const ramp = (r: number, a0: number, a1: number, y0: number, y1: number): PP[] => {
    const pts: PP[] = [], N = 22;
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push(RP(r, a0 + (a1 - a0) * t, y0 + (y1 - y0) * t + 0.08)); }
    for (let i = 0; i < N; i++) {
      const A = pts[i]!.p, Z = pts[i + 1]!.p, mid = A.clone().add(Z).multiplyScalar(0.5), len = A.distanceTo(Z), g = k.nocol(G());
      B(0.9, 0.07, len + 0.05, 0xd8d3c3, 0, -0.07, 0, g); B(0.04, 0.2, len, 0x4a5257, 0.45, 0, 0, g); B(0.04, 0.2, len, 0x4a5257, -0.45, 0, 0, g);
      g.position.copy(mid); g.lookAt(Z); W.g.add(g);
      if (i % 4 === 0) Cy(0.06, 0.06, mid.y - y0 + 0.05, 0x6b6560, mid.x, y0 - 0.05, mid.z, W.g, 6);
      if (i % 5 === 2) { const s = Sp(0.05, LAMPM, 0, 0.24, 0, g, 1); s.position.x = 0.45; }
    }
    return pts;
  };
  const R1 = ramp(LV[0]!.r - 0.6, 150, 330, 0, 3.3), R2 = ramp(LV[1]!.r - 0.6, 330, 150, 3.3, 6.6); // the second one turns back, clear of the shops on the middle terrace

  await breathe();
  // ---- Trixcape, then freelance: the ground terrace ----
  for (const [e, col, a] of [[trix, 0xa9cdb8, 18], [free, 0xe3cfa5, 90]] as const) {
    const g = k.building({ w: 1.4, d: 1.1, floors: 2, col, plants: 3 }); const s = sign([e.company, when(e)], 1.7, 0.44, { size: 58, pw: 760, post: 0.55 }, g); s.position.set(0, 0, 1); ringPut(g, 2.6, a, 0);
    const b = new Board(k, g, e.company, e.groups[0]!.board, { y: 1.02, z: 0.98, below: 0.47, lit: (add) => { for (let i = 0; i < 3; i++) add(0.21, 0.27, 0.03, (i - 1) * (1.4 / 3), 0.78, 0.55); } });
    boards.first.push(b);
    k.glint(g, 0.75, 1.12, 1.05, () => b.seen);
  }
  const prop = (lbl: string, a: number, make: (g: THREE.Group) => void) => { const g = G(); make(g); const s = sign(lbl, 0.9, 0.2, { size: 60, fg: '#3b4a4f', pw: 460, post: 0.35 }, g); s.position.set(0, 0, 0.45); ringPut(g, 3.3, a, 0); };
  prop(title('work-edtech'), 62, (g) => { Cy(0.2, 0.24, 0.36, 0xe9e4d4, 0, 0, 0, g); B(0.42, 0.03, 0.42, 0x1d1d1d, 0, 0.44, 0, g).rotation.y = 0.78; Cy(0.12, 0.13, 0.08, 0x1d1d1d, 0, 0.36, 0, g); B(0.02, 0.16, 0.02, 0xdcaa3e, 0.2, 0.3, 0.05, g); });
  prop(title('work-genai'), 118, (g) => {
    for (const x of [-0.15, 0.15]) B(0.035, 0.8, 0.035, 0x7d5a3c, x, 0, 0, g);
    const tex = k.canvasTex(200, 160, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d99a92'); gr.addColorStop(0.5, '#8a5a8a'); gr.addColorStop(1, '#4f9c95'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff8'; c.beginPath(); c.arc(w * 0.65, h * 0.4, 28, 0, 7); c.fill(); });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), new THREE.MeshBasicMaterial({ map: tex })); art.position.set(0, 0.68, 0.04); g.add(art); B(0.54, 0.44, 0.03, 0x7d5a3c, 0, 0.46, 0.015, g);
  });
  prop('E-commerce', 40, (g) => { B(0.42, 0.26, 0.26, 0xc9ccd4, 0, 0.18, 0, g); for (const [x, z] of [[-0.15, -0.1], [0.15, -0.1], [-0.15, 0.1], [0.15, 0.1]] as const) { const w = Cy(0.045, 0.045, 0.04, 0x222222, x, 0.02, z, g, 8); w.rotation.x = Math.PI / 2; } B(0.14, 0.14, 0.14, 0xdcaa3e, -0.06, 0.44, 0, g); B(0.03, 0.03, 0.28, 0x3d4549, -0.26, 0.5, 0, g); });
  prop('AWS', 140, (g) => { B(0.05, 0.9, 0.05, 0x9aa0aa, 0, 0, 0, g); for (const [x, y, r] of [[0, 0, 0.24], [0.2, 0.04, 0.18], [-0.2, 0.04, 0.18]] as const) Sp(r, 0xf4f1e8, x, 1 + y, 0, g, 1); });
  for (let a = 170; a < 350; a += 26) ringPut(k.building({ w: 0.8 + rnd() * 0.3, d: 0.8, floors: 1 + ((rnd() * 2) | 0), plants: 2 }), 2.7, a, 0);
  for (let a = 0; a < 360; a += 30) if (a > 195 && a < 340) ringPut(tree('neem', 0.7 + rnd() * 0.3), 4.95, a + rnd() * 10, 0);

  await breathe();
  // ---- Meru Technosoft ----
  {
    const g = tower2(0xb7c6d4, 2.4, { w: 1.6, d: 1.1, ant: true }); const s = sign([meru.company, when(meru)], 1.8, 0.44, { size: 56, fg: '#1d3a5a', pw: 780, post: 0.55 }, g); s.position.set(0, 0, 0.9); ringPut(g, 2.2, 30, 3.3);
    boards.meru.push(new Board(k, g, meru.company, meru.groups[0]!.board, { y: 1.02, z: 0.88, below: 0.47, lit: floors(1.6, 1.1, 2.4) }));
    k.glint(g, 0.8, 1.12, 0.96, () => boards.meru[0]!.seen);
  }
  { const g = G(); for (let i = 0; i < 5; i++) Cy(0.11, 0.11, 0.12 + i * 0.07, 0xdcaa3e, (i - 2) * 0.24, 0, 0, g, 12); B(0.4, 0.07, 0.3, 0x7a3a2a, 0.15, 0, 0.35, g); const s = sign(title('work-fintech'), 1, 0.2, { size: 60, pw: 500, post: 0.4 }, g); s.position.set(0, 0, 0.6); ringPut(g, 2.7, 0, 3.3); }
  {
    const g = G();
    (['Auth', 'Audit', 'Messaging', 'Procurement'] as const).forEach((n, i) => {
      const x = i % 2 ? 0.42 : -0.42, z = i < 2 ? -0.3 : 0.3, y = i < 2 ? 0.55 : 0.1;
      B(0.04, y, 0.04, 0x9aa0aa, x, 0, z, g); B(0.26, 0.26, 0.26, [0x8fb0c4, 0xdcaa3e, 0x4f9c95, 0xd99a92][i]!, x, y, z, g);
      const s = sign(n, 0.55, 0.15, { size: 70, pw: 300 }, g); s.position.set(x, y + 0.3, z + 0.14);
    });
    B(0.6, 0.03, 0.03, LAMPM, 0, 0.67, -0.3, g); B(0.6, 0.03, 0.03, LAMPM, 0, 0.22, 0.3, g);
    ringPut(g, 2.7, 62, 3.3);
  }
  for (let a = 100; a < 330; a += 32) { if (a > 140 && a < 200) continue; ringPut(tower2(pick([0xc9cdbf, 0xd5dbe2, 0x9fb3c8]), 0.9 + rnd() * 1.2, { w: 0.7, d: 0.7 }), 2.1, a, 3.3); }
  for (let a = 80; a < 320; a += 40) ringPut(tree('neem', 0.5), 3.95, a, 3.3);

  await breathe();
  // ---- eSparkBiz ----
  const eg = tower2(0xeef2f6, 3.6, { w: 1.5, d: 1.2 });
  const beacon = dyn(G(eg)); beacon.position.y = 3.95; Sp(0.18, LAMPM, 0, 0, 0, beacon, 2);
  k.glow(eg, 0.9, 0, 3.7, 0);
  { const s = sign([espark.company, when(espark)], 1.8, 0.44, { size: 56, fg: '#c4564a', pw: 780, post: 0.55 }, eg); s.position.set(0, 0, 0.95); ringPut(eg, 1.2, 200, 6.6); k.tappable(eg, espark.company, undefined, () => k.actions.board?.(boards.espark[0]!)); }
  const desk = G();
  B(0.6, 0.04, 0.32, 0x7d5a3c, 0, 0.26, 0, desk);
  for (const [x, z] of [[-0.26, -0.12], [0.26, -0.12], [-0.26, 0.12], [0.26, 0.12]] as const) B(0.035, 0.26, 0.035, 0x5a4030, x, 0, z, desk);
  B(0.3, 0.02, 0.2, 0x9aa0ad, 0, 0.3, 0, desk); { const scr = B(0.3, 0.2, 0.02, LAMPM, 0, 0.32, 0.1, desk); scr.rotation.x = 0.25; B(0.32, 0.22, 0.015, 0x9aa0ad, 0, 0.31, 0.12, desk).rotation.x = 0.25; }
  { const m = Cy(0.035, 0.03, 0.06, 0xb0705a, 0.22, 0.3, 0, desk, 8); m.castShadow = true; }
  ringPut(desk, 2.45, 160, 6.6, 'in');
  { const g = G(); B(0.9, 0.7, 0.7, 0xf2efe6, 0, 0, 0, g); B(0.36, 0.1, 0.03, 0xc4564a, 0, 0.42, 0.36, g); B(0.1, 0.36, 0.03, 0xc4564a, 0, 0.29, 0.36, g); const s = sign(title('work-healthcare'), 1.1, 0.2, { size: 60, pw: 520, post: 0.35 }, g); s.position.set(0, 0, 0.6); ringPut(g, 1.75, 250, 6.6); esparkBoard(g, 0, title('work-healthcare'), 0.58, (add) => { for (const x of [-0.3, 0.3]) add(0.16, 0.18, 0.03, x, 0.12, 0.35); }); }
  const taxis: THREE.Group[] = [];
  {
    const g = G(), ring = k.To(0.55, 0.02, LAMPM, g, 4, 40); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03;
    for (let i = 0; i < 2; i++) { const c = dyn(G(g)); B(0.3, 0.12, 0.18, 0xdcaa3e, 0, 0.04, 0, c); B(0.16, 0.1, 0.16, 0x2f3d48, -0.02, 0.16, 0, c); c.userData.a = i * Math.PI; taxis.push(c); }
    const s = sign(title('work-mobility'), 1.1, 0.2, { size: 60, pw: 520, post: 0.35 }, g); s.position.set(0, 0, 0.75); ringPut(g, 1.75, 300, 6.6);
    esparkBoard(g, 1, title('work-mobility'), 0.73);
  }
  await breathe();
  // two more industries at the same company, as small shopfronts
  espark.groups.slice(2).forEach((gr, i) => {
    const g = G(), c = i ? 0xa9cdb8 : 0xd99a92;
    B(0.6, 0.42, 0.45, c, 0, 0, 0, g); const roof = Co(0.5, 0.28, 0x7a3a2a, 0, 0.42, 0, g, 4); roof.rotation.y = Math.PI / 4;
    B(0.14, 0.26, 0.02, 0x5a4030, 0, 0, 0.23, g);
    const s = sign(gr.label!.split(':')[0]!, 0.8, 0.18, { size: 60, pw: 420, post: 0.3 }, g); s.position.set(0, 0, 0.42);
    ringPut(g, 1.9, 345 + i * 38, 6.6);
    esparkBoard(g, i + 2, gr.label!.split(':')[0]!, 0.4, (add) => { for (const x of [-0.19, 0.19]) add(0.12, 0.14, 0.02, x, 0.14, 0.23); });
  });
  for (const [r, y, a, pl] of [[4.75, 0, 48, 0], [4.75, 0, 76, 1], [4.75, 0, 200, 0], [3.7, 3.3, 250, 0], [3.7, 3.3, 45, 1], [2.9, 6.6, 110, 0], [2.95, 6.6, 185, 1]] as const) {
    const g = k.nocol(G());
    Cy(0.02, 0.03, 1.1, 0x3d4549, 0, 0, 0, g, 6); B(0.08, 0.05, 0.08, LAMPM, 0, 1.1, 0, g); k.glow(g, 0.45, 0, 0.03, 0);
    if (pl) k.pointLight(g, 1.2, 3.4, 0xffc977, 0, 1, 0);
    ringPut(g, r, a, y);
  }
  const arc = (r: number, a0: number, a1: number, y: number) => { const n = Math.max(2, Math.round(Math.abs(a1 - a0) / 14)), o: PP[] = []; for (let i = 0; i <= n; i++) o.push(RP(r, a0 + ((a1 - a0) * i) / n, y)); return o; };
  const there = (pts: PP[]) => pts.concat(pts.slice(1, -1).reverse());
  npcP(k, W, there(arc(4.35, 40, 150, 0)), { look: { top: 0x8a5a8a } });
  npcP(k, W, there(arc(4.3, 200, 320, 0)), { look: { top: 0x5a9a5a, elder: true } });
  npcP(k, W, there(arc(3.4, 280, 100, 3.3)), { look: { top: 0x4f7fc4 } });
  npcP(k, W, there(arc(2.45, 300, 220, 6.6)), { look: { top: 0xdcaa3e } });

  const hero = walkerP(k.walkers, W, me(k), 1.2);
  k.onUpdate((dt, t) => {
    beacon.scale.setScalar(1 + Math.sin(t * 3) * 0.2);
    for (const c of taxis) { c.userData.a += dt * 1.1; const a = c.userData.a as number; c.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); c.rotation.y = -a - Math.PI / 2; }
  });
  const type = (v: boolean) => { rigOf(hero.p).type = v; };
  const stop = (p: PP[], w: number, f: V3) => { p[p.length - 1] = { ...p[p.length - 1]!, w, f }; return p; };
  const phases: Phase[] = [
    { space: true, at: [25, 0], dist: 3.1, sr: `Career Spire: three terraces of work: ${trix.company} and ${free.company}, ${meru.company} and ${espark.company}.`, on: () => { type(false); hero.place(RP(4.05, 2, 0), F(4.05, 40, 0)); } },
    { who: hero, cam: { yaw: -30, tall: 1.8 }, boards: boards.first, sr: `${spoken(trix)} ${spoken(free)}`, on: () => { type(false); hero.place(RP(4.05, 2, 0)); hero.go([...stop(arc(4.05, 2, 18, 0).slice(1), 1.4, F(2.6, 18, 0)), ...stop(arc(4.05, 18, 62, 0), 1.2, F(3.3, 62, 0)), ...stop(arc(4.05, 62, 90, 0), 1.2, F(2.6, 90, 0)), ...stop(arc(4.05, 90, 118, 0), 1.2, F(3.3, 118, 0)), ...arc(4.05, 118, 138, 0)]); } },
    { who: hero, sr: 'Up the first spiral ramp.', on: () => { type(false); hero.place(RP(4.05, 138, 0)); hero.go([...R1, RP(3.4, 340, 3.3)]); } },
    { who: hero, cam: { yaw: -25, tall: 1.8 }, boards: boards.meru, sr: spoken(meru), on: () => { type(false); hero.place(RP(3.4, 340, 3.3)); hero.go([...stop(arc(3.5, 350, 390, 3.3), 1.4, F(2.2, 30, 3.3)), ...stop(arc(3.5, 30, 62, 3.3), 1, F(2.6, 62, 3.3))]); } },
    { who: hero, sr: 'Up the second ramp to the top terrace.', on: () => { type(false); hero.place(RP(3.5, 62, 3.3)); hero.go([...arc(3.5, 62, -24, 3.3).slice(1), ...R2, RP(2.6, 512, 6.6)]); } },
    { who: hero, cam: { yaw: -35, tall: 1.8 }, boards: boards.espark, sr: spoken(espark), on: () => { type(false); hero.place(RP(2.6, 512, 6.6)); hero.go([...arc(2.75, 152, 160, 6.6)], () => { hero.face = F(1.5, 160, 6.6); type(true); }); } },
  ];
  return { main: W, phases };
}
