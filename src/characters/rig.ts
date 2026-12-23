/**
 * Procedural animation for every character. Walkers call `animPerson` each
 * frame; it poses a set of proxy joints (plain Object3Ds). The anime model
 * maps those proxies onto its real bones after the walkers run (see anime.ts).
 *
 * Poses: walk (legs, knees, arm swing, bob), idle (breathing, head turn),
 * wave, typing, holding a cup, sitting. Every pose eases into the next, so
 * nothing snaps when he stops, sets off or picks up his chai.
 */
import * as THREE from 'three';

export interface Rig {
  legL: THREE.Object3D; legR: THREE.Object3D;
  shinL: THREE.Object3D; shinR: THREE.Object3D;
  armL: THREE.Object3D; armR: THREE.Object3D;
  foreL: THREE.Object3D; foreR: THREE.Object3D;
  head: THREE.Object3D; body: THREE.Object3D;
  t: number;
  /** walk cadence multiplier (kids faster, elders slower) */
  pace: number;
  wave: boolean; type: boolean; cup: boolean; sit: boolean;
  /** how far into each pose he is, 0..1 (-1 = not posed yet) */
  k: { walk: number; wave: number; type: number; cup: number; sit: number };
}

export function newRig(): Rig {
  const o = () => new THREE.Object3D();
  return {
    legL: o(), legR: o(), shinL: o(), shinR: o(), armL: o(), armR: o(), foreL: o(), foreR: o(), head: o(), body: o(),
    t: Math.random() * 9, pace: 1, wave: false, type: false, cup: false, sit: false,
    k: { walk: -1, wave: 0, type: 0, cup: 0, sit: 0 },
  };
}

export const rigOf = (p: THREE.Object3D) => p.userData.rig as Rig;

/** `rate` quickens the step when he hurries. */
export function animPerson(p: THREE.Object3D, dt: number, moving: boolean, rate = 1): void {
  const u = p.userData.rig as Rig | undefined;
  if (!u) return;
  const K = u.k, first = K.walk < 0, e = first ? 1 : 1 - Math.exp(-dt * 11), e2 = first ? 1 : 1 - Math.exp(-dt * 7);
  if (first) K.walk = 0;
  const still = moving ? 0 : 1;
  K.walk += ((moving ? 1 : 0) - K.walk) * e;
  K.wave += ((u.wave ? 1 : 0) - K.wave) * e2;
  K.cup += ((u.cup ? still : 0) - K.cup) * e2;
  K.type += ((u.type ? still : 0) - K.type) * e2;
  K.sit += ((u.sit ? still : 0) - K.sit) * e2;
  const w = K.walk;
  u.t += dt * lerp(2.2, 10 * u.pace * rate, w);
  const s = Math.sin(u.t), a = s * 0.6 * w;
  u.legL.rotation.x = a;
  u.legR.rotation.x = -a;
  u.shinL.rotation.x = Math.max(0, Math.sin(u.t + 1.6)) * 0.75 * w;
  u.shinR.rotation.x = Math.max(0, Math.sin(u.t + 1.6 + Math.PI)) * 0.75 * w;
  u.armL.rotation.set(-a * 0.75, 0, 0);
  u.armR.rotation.set(a * 0.75, 0, 0);
  u.foreL.rotation.x = lerp(0.12, 0.25 + Math.max(0, -s) * 0.25, w);
  u.foreR.rotation.x = lerp(0.12, 0.25 + Math.max(0, s) * 0.25, w);
  u.body.rotation.x = 0.05 * w;
  // s² rather than |s|: the step has no hard landing
  u.body.position.y = lerp(Math.sin(u.t * 1.3) * 0.008, s * s * 0.03, w);
  u.head.rotation.set(0, Math.sin(u.t * 0.4) * 0.25 * (1 - w), 0);
  const { armL, armR, foreL, foreR, head } = u;
  const mix = (o: THREE.Object3D, x: number, y: number, z: number, k: number) => { o.rotation.set(lerp(o.rotation.x, x, k), lerp(o.rotation.y, y, k), lerp(o.rotation.z, z, k)); };
  if (K.wave > 0.001) { mix(armR, -0.3, 0, 2.5 + Math.sin(u.t * 3) * 0.3, K.wave); mix(foreR, 0.6, 0, 0, K.wave); }
  if (K.cup > 0.001) { const sip = Math.max(0, Math.sin(u.t * 0.7)); mix(armR, -0.55 + sip * 0.25, 0, 0, K.cup); mix(foreR, 1.9 - sip * 0.6, 0, 0, K.cup); }
  if (K.type > 0.001) {
    mix(armL, -0.45 + Math.sin(u.t * 6) * 0.05, 0, 0, K.type); mix(armR, -0.45 + Math.cos(u.t * 6) * 0.05, 0, 0, K.type);
    mix(foreL, 1.2 + Math.sin(u.t * 9) * 0.1, 0, 0, K.type); mix(foreR, 1.2 + Math.cos(u.t * 9) * 0.1, 0, 0, K.type);
    mix(head, 0.15, 0, 0, K.type);
  }
  if (K.sit > 0.001) {
    for (const l of [u.legL, u.legR]) l.rotation.x = lerp(l.rotation.x, -1.5, K.sit);
    for (const l of [u.shinL, u.shinR]) l.rotation.x = lerp(l.rotation.x, 1.5, K.sit);
    u.body.position.y = lerp(u.body.position.y, -0.2, K.sit);
  }
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
