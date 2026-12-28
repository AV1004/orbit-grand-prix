/**
 * Tech Cube: a circuit-board city on the six faces of a cube. Every skill in
 * portfolio.ts is a building with its name on it. Gravity turns with
 * little-me as he walks over the edges; data trains run along them.
 */
import * as THREE from 'three';
import { skills } from '../../content/portfolio.ts';
import type { Phase } from '../../engine/camera.ts';
import { V3, toonMat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { P, walkerP } from '../../engine/walkers.ts';
import { me, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

type Face = 'top' | 'front' | 'right' | 'back' | 'left' | 'bottom';
const H = 4;
const FACES: Record<Face, [V3, V3, V3]> = {
  top: [new V3(0, 1, 0), new V3(1, 0, 0), new V3(0, 0, 1)], front: [new V3(0, 0, 1), new V3(1, 0, 0), new V3(0, -1, 0)], right: [new V3(1, 0, 0), new V3(0, 0, -1), new V3(0, -1, 0)],
  back: [new V3(0, 0, -1), new V3(-1, 0, 0), new V3(0, -1, 0)], left: [new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, -1, 0)], bottom: [new V3(0, -1, 0), new V3(1, 0, 0), new V3(0, 0, -1)],
};
/** Which skill groups live on which face. */
const DISTRICT: Record<Face, string[]> = {
  top: ['Frontend', '3D on the web'], front: ['Backend'], right: ['Data & messaging', 'Healthcare'], back: ['Cloud & DevOps'], left: ['Payments & fintech', 'Messaging & maps'], bottom: ['AI'],
};
/** Building colours, matched to what people associate with each technology. */
const COL: Record<string, number> = {
  React: 0x61dafb, 'Next.js': 0x2b2f33, TypeScript: 0x3178c6, JavaScript: 0xe8d44d, 'Redux Toolkit': 0x764abc, 'TanStack Query': 0xff6b5a, 'React Router': 0xd0544a, 'Tailwind CSS': 0x38bdf8, MUI: 0x2f7fd6, 'shadcn/ui': 0x4a4f57, 'AG Grid': 0xd98a3a, Recharts: 0x4fb3a5,
  'Three.js': 0xdfe3e8, 'React Three Fiber': 0x8a7fd0, NestJS: 0xe0234e, Express: 0x6b7480, GraphQL: 0xd0409a, gRPC: 0x3f7f8a, 'Socket.IO': 0x3a3f45, Python: 0x3776ab, FastAPI: 0x009688, Microservices: 0xdcaa3e, REST: 0x8fb0c4,
  PostgreSQL: 0x336791, MongoDB: 0x47a248, Redis: 0xdc382d, Prisma: 0x3d4a5e, Sequelize: 0x52b0e7, Mongoose: 0x8a3a3a, RabbitMQ: 0xff7a22, Docker: 0x2496ed, Stripe: 0x635bff, QuickBooks: 0x2ca01c, WhatsApp: 0x25b566, Twilio: 0xe23a4a,
};
const AWS = new Set(['AWS EC2', 'Lambda', 'S3', 'SQS', 'SES', 'EventBridge', 'CloudWatch', 'IAM']);
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(31);
  const { B, Cy, Co, Sp, G, rnd, pick, sign, dyn } = k;
  const W = k.pathWorld(6.5);
  const NEON = k.neon(0x4fe3ff), NEON2 = k.neon(0xff5fd2);
  B(2 * H, 2 * H, 2 * H, 0x3a4552, 0, -H, 0, W.g);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    Cy(0.18, 0.18, 2 * H, 0x2b333d, a * H, -H, b * H, W.g, 10);
    const x = Cy(0.18, 0.18, 2 * H, 0x2b333d, 0, 0, 0, W.g, 10); x.rotation.z = Math.PI / 2; x.position.set(0, a * H, b * H);
    const z = Cy(0.18, 0.18, 2 * H, 0x2b333d, 0, 0, 0, W.g, 10); z.rotation.x = Math.PI / 2; z.position.set(a * H, b * H, 0);
  }
  const put = (f: Face, o: THREE.Object3D, a: number, b: number, fwd?: V3) => { const [n, u, v] = FACES[f]; return W.atN(o, n.clone().multiplyScalar(H).addScaledVector(u, a).addScaledVector(v, b), n, fwd ?? v.clone().negate()); };
  await breathe();
  // circuit traces, and the walkway across each face
  for (const f of Object.keys(FACES) as Face[]) {
    for (let i = 0; i < 26; i++) {
      const len = 0.8 + rnd() * 2, horiz = rnd() < 0.5, lim = 3.8 - len / 2, a = (rnd() - 0.5) * 2 * (horiz ? lim : 3.7), b = (rnd() - 0.5) * 2 * (horiz ? 3.7 : lim), g = G(), c = rnd() < 0.75 ? NEON : NEON2;
      B(horiz ? len : 0.05, 0.015, horiz ? 0.05 : len, c, 0, 0, 0, g); Cy(0.08, 0.08, 0.025, 0x9aa6b2, horiz ? len / 2 : 0, 0, horiz ? 0 : len / 2, g, 8); put(f, g, a, b);
    }
    const col = f === 'top' || f === 'front' || f === 'left', row = f !== 'top';
    const g = G();
    if (col) { const z = f === 'front' ? -2 : f === 'left' ? 2 : 0, l = f === 'top' ? 8 : 4; B(1.1, 0.022, l, 0x55606d, 0, 0, z, g); for (const x of [-0.55, 0.55]) B(0.03, 0.03, l, NEON, x, 0, z, g); }
    if (row) { const w = f === 'front' ? 4.55 : 8, x = f === 'front' ? 1.72 : 0; B(w, 0.024, 1.1, 0x55606d, x, 0, 0, g); for (const z of [-0.55, 0.55]) B(w, 0.032, 0.03, NEON, x, 0, z, g); }
    const [n, u, v] = FACES[f];
    W.atN(g, n.clone().multiplyScalar(H), n, v); if (new V3().crossVectors(n, v).dot(u) < 0) g.scale.x = -1;
  }

  // tap a landmark: it jumps to life and throws a few sparks in its own colour
  const spark = k.burst(W.g, { cols: [0x4fe3ff, 0xffffff], n: 18, up: 1.1, wide: 0.8, size: 0.04 });
  const alive = (g: THREE.Object3D, o: THREE.Object3D, name: string, col: number, y: number, size: [number, number, number]) => {
    k.surprise(k.spot(g, ...size, 0, y, 0), name, 1.8, (p) => { o.userData.kick = Math.sin(p * Math.PI); spark(p); }, { start: () => { spark.place(g, 0, y, 0); spark.paint([col, 0xffffff, 0x4fe3ff]); }, glint: [size[0] * 0.4, size[1] * 0.4, size[2] * 0.5], size: 1.2 });
  };
  const spin: THREE.Group[] = [], clouds: { g: THREE.Group; p0: V3; n: V3; i: number }[] = [], msgs: { o: THREE.Mesh; k: number }[] = [], steams: ((dt: number) => void)[] = [];
  const plate = (g: THREE.Object3D, name: string, col: number, z: number, y = 0.12, w = 1.25) => { const s = sign(name, w, 0.27, { size: 64, bg: '#111821', fg: new THREE.Color(col).getHSL({ h: 0, s: 0, l: 0 }).l < 0.42 ? css(new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.6).getHex()) : css(col), pw: 460, frame: 0x1d242c }, g); s.position.set(0, y, z); return s; };
  /** One building per skill; a few get their own silhouette. */
  const make = (name: string, i: number, f: Face): THREE.Group => {
    const col = COL[name] ?? (AWS.has(name) ? 0xff9900 : pick([0x7a8fb8, 0x4f9c95, 0xdcaa3e, 0xd99a92, 0x8a7fd0])), g = G(), h = 0.9 + ((i * 0.37) % 1) * 1.1;
    switch (name) {
      case 'React': case 'React Three Fiber': {
        const t = k.tower2(col, 1.7, { w: 0.75, d: 0.75 }); g.add(t);
        const at = dyn(G(g)); at.position.y = 2.15; Sp(0.07, col, 0, 0, 0, at, 1);
        for (let j = 0; j < 3; j++) { const r = k.To(0.3, 0.018, NEON, at, 4, 32); r.scale.y = 0.35; r.rotation.z = (j * Math.PI) / 3; }
        spin.push(at); alive(g, at, `Spin the ${name} atom`, col, 2.15, [0.9, 0.9, 0.8]); break;
      }
      case 'Three.js': { for (let j = 0; j < 3; j++) { const c = k.mesh(new THREE.TetrahedronGeometry(0.42 - j * 0.08), col, g); c.position.y = 0.35 + j * 0.45; c.rotation.set(0.6, j, 0.6); } break; }
      case 'Node.js': for (const x of [-0.3, 0.35]) { Cy(0.24, 0.36, 0.9, 0x5fa04e, x, 0, -0.1, g, 14); Cy(0.28, 0.24, 0.22, 0x5fa04e, x, 0.9, -0.1, g, 14); steams.push(k.smoke(dyn(G(g)), x, 1.15, -0.1, 0xeef3f0, 1.1)); } break;
      case 'PostgreSQL': for (let j = 0; j < 4; j++) Cy(0.42, 0.42, 0.34, j % 2 ? 0x4a7fa8 : col, 0, j * 0.36, 0, g, 20); break;
      case 'MongoDB': Cy(0.34, 0.4, 1.3, col, 0, 0, 0, g, 8); Co(0.38, 0.8, 0x5cb85c, 0, 1.3, 0, g, 8); break;
      case 'Redis': for (let j = 0; j < 4; j++) B(0.72 - j * 0.12, 0.24, 0.72 - j * 0.12, j % 2 ? 0xb82e25 : col, 0, j * 0.25, 0, g).rotation.y = j * 0.2; break;
      case 'Prisma': { const p = k.mesh(new THREE.CylinderGeometry(0, 0.52, 1.5, 3), 0x5a6b85, g); p.position.y = 0.75; break; }
      case 'RabbitMQ': {
        B(1.3, 0.25, 0.44, 0x3a3f4a, 0, 0, 0, g); B(1.3, 0.03, 0.36, 0x1d1d1d, 0, 0.25, 0, g);
        for (let j = 0; j < 4; j++) msgs.push({ o: dyn(B(0.15, 0.15, 0.15, col, 0, 0.28, 0, g)), k: j / 4 });
        B(0.3, 0.9, 0.46, col, -0.75, 0, 0, g); B(0.3, 0.9, 0.46, col, 0.75, 0, 0, g); break;
      }
      case 'Docker': B(1.2, 0.3, 0.55, 0x1d63ed, 0, 0, 0, g); for (let j = 0; j < 6; j++) B(0.3, 0.22, 0.28, [0x2496ed, 0x0db7ed, 0x4aa8ff][j % 3]!, -0.36 + (j % 3) * 0.34, 0.3 + Math.floor(j / 3) * 0.23, 0, g); break;
      case 'Vercel': { const p = k.mesh(new THREE.ConeGeometry(0.62, 1.1, 3), 0x23272b, g); p.position.y = 0.55; B(0.3, 0.02, 0.3, NEON, 0, 1.12, 0, g); break; }
      case 'Gemini': Cy(0.14, 0.5, 3, 0xdfe5ec, 0, 0, 0, g, 10); Cy(0.42, 0.42, 0.16, 0xbfc8d2, 0, 0.9, 0, g, 10); Cy(0.34, 0.34, 0.16, 0xbfc8d2, 0, 1.8, 0, g, 10); { const o = dyn(G(g)); o.position.y = 3.35; Sp(0.36, NEON, 0, 0, 0, o, 2); o.userData.orb = true; spin.push(o); alive(g, o, `Light up ${name}`, 0x9ff0ff, 3.35, [1, 1, 1]); } break;
      default:
        if (AWS.has(name)) {
          const c = dyn(G()); for (const [x, y, r] of [[0, 0, 0.34], [0.3, 0.02, 0.24], [-0.3, 0.02, 0.24], [0.1, 0.18, 0.24]] as const) Sp(r, 0xf4f1e8, x, y, 0, c, 1);
          B(0.62, 0.2, 0.5, 0x3a3f4a, 0, 0, 0, g); Cy(0.03, 0.03, 0.8, 0xff9900, 0, 0.2, 0, g, 6); Cy(0.12, 0.12, 0.05, NEON, 0, 0.2, 0, g, 12);
          c.position.y = 1.35; g.add(c); alive(g, c, `Lift the ${name} cloud`, 0xff9900, 1.4, [1.1, 0.7, 0.8]); clouds.push({ g: c, p0: c.position.clone(), n: new V3(0, 1, 0), i });
        } else g.add(k.tower2(col, h, { w: 0.72, d: 0.72, ant: i % 3 === 0 }));
    }
    plate(g, name, AWS.has(name) ? 0xff9900 : col, name === 'RabbitMQ' ? 0.26 : 0.44, 0.1, f === 'right' && name.length > 18 ? 1.5 : 1.25);
    return g;
  };
  await breathe();
  // slots: rows either side of the walkway, facing it and turned toward whoever arrives
  const ROW = { near: 1.15, far: 2.85 };
  for (const f of Object.keys(FACES) as Face[]) {
    const names = [...new Set(DISTRICT[f].flatMap((g) => skills.find((s) => s.group === g)?.items ?? []))];
    const [n, u, v] = FACES[f], slots: [number, number, V3][] = [];
    if (f === 'top') for (const b of [-0.6, 1, 2.6, -2.2]) for (const a of [-1.35, 1.35, -3, 3]) slots.push([a, b, v.clone().multiplyScalar(-1).addScaledVector(u, -Math.sign(a) * 0.75)]);
    else {
      const cols = f === 'front' ? [1.1, 2.75, -1.1, -2.75] : f === 'left' ? [-1.1, -2.75, 1.1, 2.75] : f === 'bottom' ? [0.4, 1.9, -1.2, -2.8] : [0, -1.6, 1.6, -3.1, 3.1];
      for (const r of [ROW.near, ROW.far]) for (const a of cols) for (const s of [-1, 1]) slots.push([a, s * r, v.clone().multiplyScalar(-s).addScaledVector(u, -0.55)]);
      if (f === 'front' || f === 'left') slots.sort((p, q) => Number(Math.abs(p[0]) < 0.9) - Number(Math.abs(q[0]) < 0.9));
    }
    names.forEach((name, i) => { const s = slots[i]; if (!s) return; put(f, k.nocol(make(name, i + n.x * 3 + n.y * 5 + 8, f)), s[0], s[1], s[2]); });
  }
  await breathe();
  // data trains along the edges
  const E = (a: [number, number, number], b: [number, number, number]) => [new V3(...a).multiplyScalar(H + 0.18), new V3(...b).multiplyScalar(H + 0.18)] as const;
  const EDGES = [E([-1, 1, 1], [1, 1, 1]), E([1, 1, 1], [1, -1, 1]), E([1, -1, 1], [-1, -1, 1]), E([-1, -1, 1], [-1, 1, 1]), E([1, 1, -1], [1, 1, 1]), E([-1, 1, -1], [1, 1, -1]), E([-1, -1, -1], [-1, -1, 1]), E([1, -1, -1], [-1, -1, -1])];
  const trains: { g: THREE.Group; e: number; k: number }[] = [];
  for (let i = 0; i < 8; i++) { const g = dyn(G()); for (let j = 0; j < 4; j++) B(0.16, 0.16, 0.22, j ? 0x55606d : NEON, 0, -0.08, -j * 0.26, g); W.g.add(g); trains.push({ g, e: i, k: rnd() }); }
  await breathe();
  // slow satellites give the sky some life
  const sats = [0, 1, 2].map((i) => { const g = dyn(G()); B(0.2, 0.2, 0.3, 0xdfe5ec, 0, -0.1, 0, g); B(0.9, 0.02, 0.22, toonMat({ color: 0x3f6fb8 }), 0, 0, 0, g); W.g.add(g); return { g, a: i * 2.1, t: i * 0.7 }; });

  await breathe();
  // the walk: top → front → right → back → left → bottom, normals easing over each edge
  const N = { top: FACES.top[0], front: FACES.front[0], right: FACES.right[0], back: FACES.back[0], left: FACES.left[0], bottom: FACES.bottom[0] };
  const R = {
    front: [P(0, H, H - 0.25), P(0, H + 0.18, H + 0.18, { n: new V3(0, 1, 1) }), P(0, H - 0.25, H, { n: N.front }), P(0, 0, H, { n: N.front }), P(1.2, 0, H, { n: N.front })],
    right: [P(H - 0.25, 0, H, { n: N.front }), P(H + 0.18, 0, H + 0.18, { n: new V3(1, 0, 1) }), P(H, 0, H - 0.25, { n: N.right }), P(H, 0, 0.9, { n: N.right })],
    back: [P(H, 0, -H + 0.25, { n: N.right }), P(H + 0.18, 0, -H - 0.18, { n: new V3(1, 0, -1) }), P(H - 0.25, 0, -H, { n: N.back }), P(0.9, 0, -H, { n: N.back })],
    left: [P(-H + 0.25, 0, -H, { n: N.back }), P(-H - 0.18, 0, -H - 0.18, { n: new V3(-1, 0, -1) }), P(-H, 0, -H + 0.25, { n: N.left }), P(-H, 0, 0, { n: N.left })],
    bottom: [P(-H, -H + 0.25, 0, { n: N.left }), P(-H - 0.18, -H - 0.18, 0, { n: new V3(-1, -1, 0) }), P(-H + 0.25, -H, 0, { n: N.bottom }), P(-1.6, -H, 0, { n: N.bottom })],
  };
  const hero = walkerP(k.walkers, W, me(k), 1.35);
  npcP(k, W, [P(-0.3, H, -3), P(-0.3, H, 3.4)], { look: { top: 0x7a8fb8 } });
  npcP(k, W, [P(3.4, -0.3, H, { n: N.front }), P(0.4, -0.3, H, { n: N.front })], { look: { top: 0xdcaa3e } });
  npcP(k, W, [P(H, -0.3, 3, { n: N.right }), P(H, -0.3, -3, { n: N.right })], { look: { top: 0x5a9a5a } });
  k.onUpdate((dt, t) => {
    for (const a of spin) { const kick = (a.userData.kick as number | undefined) ?? 0; if (a.userData.orb) a.scale.setScalar(1 + Math.sin(t * 2.5) * 0.12 + kick * 0.7); else { a.userData.turn = ((a.userData.turn as number | undefined) ?? 0) + dt * (1 + kick * 12); a.rotation.y = a.userData.turn as number; a.scale.setScalar(1 + kick * 0.4); } }
    for (const f of steams) f(dt);
    for (const c of clouds) c.g.position.copy(c.p0).addScaledVector(c.n, Math.sin(t * 0.8 + c.i) * 0.08 + ((c.g.userData.kick as number | undefined) ?? 0) * 0.45);
    for (const m of msgs) { m.k = (m.k + dt * 0.18) % 1; m.o.position.x = -0.6 + m.k * 1.2; }
    for (const q of trains) { q.k += dt * 0.12; if (q.k > 1) { q.k = 0; q.e = (q.e + 1) % EDGES.length; } const [a, b] = EDGES[q.e]!; q.g.position.copy(a).lerp(b, q.k); q.g.lookAt(W.g.localToWorld(b.clone())); }
    for (const s of sats) { s.a += dt * 0.12; s.g.position.set(Math.cos(s.a) * 9, Math.sin(s.a * 1.3 + s.t) * 5, Math.sin(s.a) * 9); s.g.rotation.y = -s.a; }
  });
  const say = (f: Face) => DISTRICT[f].map((g) => `${g}: ${skills.find((s) => s.group === g)!.items.join(', ')}`).join('. ');
  const last = <T>(a: T[]) => a[a.length - 1]!;
  const phases: Phase[] = [
    { space: true, at: [30, 35], dist: 3, sr: 'Tech Cube: a circuit-board city. Every face is a district and every skill is a building.', on: () => hero.place(P(0, H, -3.6), new V3(0, H, 0)) },
    { who: hero, cam: { up: 1, back: 1.9 }, sr: say('top'), on: () => { hero.place(P(0, H, -3.6), new V3(0, H, 0)); hero.go([P(0, H, 1.4)]); } },
    { who: hero, cam: { yaw: -12, up: 1, back: 1.9 }, sr: say('front'), on: () => { hero.place(P(0, H, 1.4), new V3(0, H, 4)); hero.go(R.front); } },
    { who: hero, cam: { up: 1, back: 1.9 }, sr: say('right'), on: () => { hero.place(last(R.front)); hero.go(R.right); } },
    { who: hero, cam: { up: 1, back: 1.9 }, sr: say('back'), on: () => { hero.place(last(R.right)); hero.go(R.back); } },
    { who: hero, cam: { up: 1, back: 1.9 }, sr: say('left'), on: () => { hero.place(last(R.back)); hero.go(R.left); } },
    { who: hero, cam: { up: 1.1, back: 2.1, lookUp: 1.1 }, sr: say('bottom'), on: () => { hero.place(last(R.left)); hero.go(R.bottom); } },
  ];
  return { main: W, phases };
}
