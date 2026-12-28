/**
 * Shared cast and props for the worlds: little-me, neighbours (the same
 * model with other hoodie colours, heights and paces), kids, elders and
 * animals (cow, dog, pigeons).
 */
import * as THREE from 'three';
import { animeBoy, holdItem, hueFor } from '../characters/anime.ts';
import { rigOf } from '../characters/rig.ts';
import type { Kit, PathWorld, SphereWorld } from '../engine/kit.ts';
import { walker, walkerP, type LL, type PP, type PWalker, type SWalker } from '../engine/walkers.ts';

export interface Look {
  /** hoodie colour for a neighbour (hue-shifted from the red hoodie) */
  top?: number;
  /** character scale: 0.5 adult, ~0.4 kid */
  s?: number;
  kid?: boolean;
  elder?: boolean;
}

/** Little-me: the model as-is. */
export const me = (k: Kit, s = 0.5) => {
  const g = animeBoy(k, { scale: s });
  // at night a soft pool of light goes with him
  const pool = k.glow(g, 1.1, 0, 0.04, 0, 0xffc98a).material as THREE.MeshBasicMaterial;
  pool.map = k.canvasTex(64, 64, (c) => {
    const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#8a8a8a'); r.addColorStop(1, '#000');
    c.fillStyle = r; c.fillRect(0, 0, 64, 64);
  }, '#000');
  return g;
};

/** A neighbour. */
export function neighbour(k: Kit, look: Look = {}): THREE.Group {
  const s = look.s ?? (look.kid ? 0.4 : 0.5);
  const hue = look.top != null ? hueFor(look.top) : [200, 110, 45, 280, 160, 30][(k.rnd() * 6) | 0]!;
  return animeBoy(k, { hue, sat: look.elder ? 0.55 : 0.9 + k.rnd() * 0.3, scale: s, tall: look.kid ? 1 : 0.94 + k.rnd() * 0.12, pace: look.kid ? 1.25 : look.elder ? 0.7 : 0.9 + k.rnd() * 0.2 });
}

export function npc(k: Kit, W: SphereWorld, route: LL[], o: { look?: Look; speed?: number } = {}): SWalker {
  const p = neighbour(k, o.look);
  const sp = o.speed ?? (o.look?.elder ? 0.45 : o.look?.kid ? 1.2 : 0.7 + k.rnd() * 0.4);
  const w = walker(k.walkers, W, p, sp * (p.scale.x / 0.5), { loop: route });
  w.place(route[0]!);
  return w;
}
export function npcP(k: Kit, W: PathWorld, route: PP[], o: { look?: Look; speed?: number } = {}): PWalker {
  const p = neighbour(k, o.look);
  const sp = o.speed ?? (o.look?.elder ? 0.45 : o.look?.kid ? 1.2 : 0.7 + k.rnd() * 0.4);
  const w = walkerP(k.walkers, W, p, sp * (p.scale.x / 0.5), { loop: route });
  w.place(route[0]!);
  return w;
}
export const standing = (k: Kit, W: SphereWorld, pt: LL, face: THREE.Vector3, look: Look = {}, cup = false) => {
  const p = neighbour(k, look);
  const w = walker(k.walkers, W, p, 0.8);
  w.place(pt, face);
  if (cup) { rigOf(p).cup = true; holdItem(k, p, clayCup(k), 'hand', new THREE.Vector3(0, 0.03, 0.05)); }
  return w;
};

// ---------- props held by characters ----------
export const clayCup = (k: Kit) => { const c = k.mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.09, 8), 0xb0705a); c.castShadow = false; return c; };
export const scroll = (k: Kit) => { const c = k.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), 0xf2efe6); c.rotation.z = Math.PI / 2; return c; };
export const gradCap = (k: Kit) => {
  const g = k.G(), c = 0x3a4566;
  k.B(0.42, 0.025, 0.42, c, 0, 0.1, 0, g).rotation.y = Math.PI / 4;
  k.Cy(0.15, 0.16, 0.1, c, 0, 0, 0, g, 12);
  k.B(0.02, 0.15, 0.02, 0xdcaa3e, 0.2, -0.03, 0.08, g);
  return g;
};

// ---------- animals ----------
export const cow = (k: Kit) => {
  const c = k.G(), { B } = k;
  B(0.5, 0.26, 0.22, 0xf2efe6, 0, 0.26, 0, c); B(0.16, 0.16, 0.16, 0xf2efe6, 0.32, 0.38, 0, c);
  for (const [x, z] of [[-0.18, -0.07], [0.18, -0.07], [-0.18, 0.07], [0.18, 0.07]] as const) B(0.05, 0.26, 0.05, 0xe0dace, x, 0, z, c);
  B(0.04, 0.08, 0.04, 0x6a5a4a, 0.36, 0.56, 0.05, c); B(0.04, 0.08, 0.04, 0x6a5a4a, 0.36, 0.56, -0.05, c); B(0.07, 0.07, 0.07, 0x3a3a3a, -0.2, 0.42, 0.1, c);
  B(0.05, 0.04, 0.12, 0xd99a92, 0.42, 0.33, 0, c);
  return c;
};
export const dog = (k: Kit, col = 0xc9a36a) => {
  const d = k.G(), { B } = k;
  B(0.26, 0.08, 0.11, col, 0, 0.06, 0, d); B(0.1, 0.09, 0.09, col, 0.16, 0.1, 0, d);
  for (const [x, z] of [[-0.09, -0.04], [0.09, -0.04], [-0.09, 0.04], [0.09, 0.04]] as const) B(0.03, 0.07, 0.03, col, x, 0, z, d);
  B(0.03, 0.05, 0.03, 0x6a4a2a, 0.17, 0.18, 0.03, d); B(0.03, 0.05, 0.03, 0x6a4a2a, 0.17, 0.18, -0.03, d);
  const tail = B(0.1, 0.02, 0.02, col, -0.17, 0.12, 0, d); tail.rotation.z = 0.6;
  return d;
};
export const pigeon = (k: Kit) => { const g = k.G(); k.Sp(0.04, 0x9aa3ad, 0, 0.04, 0, g, 1); k.Sp(0.022, 0x7d8a94, 0.035, 0.07, 0, g, 1); return g; };

// ---------- street props ----------
export const scooter = (k: Kit, c: number) => {
  const g = k.G(), { B, Cy } = k;
  B(0.38, 0.09, 0.11, c, 0, 0.09, 0, g); B(0.13, 0.2, 0.11, c, 0.15, 0.09, 0, g); B(0.035, 0.26, 0.035, 0x2b2f33, 0.2, 0.18, 0, g); B(0.18, 0.04, 0.12, 0x222222, -0.07, 0.2, 0, g);
  for (const x of [-0.14, 0.16]) { const w = Cy(0.065, 0.065, 0.04, 0x1a1a1a, x, 0, 0, g, 10); w.rotation.x = Math.PI / 2; w.position.y = 0.065; }
  return g;
};
export const autoRickshaw = (k: Kit) => {
  const a = k.G(), { B, Cy } = k;
  B(0.5, 0.2, 0.32, 0x2e6b4f, 0, 0.08, 0, a); B(0.46, 0.24, 0.3, 0xdcaa3e, -0.02, 0.28, 0, a); B(0.5, 0.03, 0.34, 0x222222, 0, 0.53, 0, a); B(0.03, 0.16, 0.26, 0x8fb0c4, 0.22, 0.33, 0, a);
  for (const [x, z] of [[0.2, 0], [-0.18, 0.14], [-0.18, -0.14]] as const) { const w = Cy(0.07, 0.07, 0.05, 0x1a1a1a, x, 0, z, a, 10); w.rotation.x = Math.PI / 2; w.position.y = 0.07; }
  return a;
};
export const bench = (k: Kit) => {
  const g = k.G(), { B } = k;
  B(0.6, 0.05, 0.18, 0x7d5a3c, 0, 0.2, 0, g); B(0.04, 0.2, 0.15, 0x5a4030, -0.25, 0, 0, g); B(0.04, 0.2, 0.15, 0x5a4030, 0.25, 0, 0, g);
  return g;
};
