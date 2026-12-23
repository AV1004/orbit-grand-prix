/**
 * Procedural animation for every character. Walkers call `animPerson` each
 * frame; it poses a set of proxy joints (plain Object3Ds). The anime model
 * maps those proxies onto its real bones after the walkers run (see anime.ts).
 *
 * Poses: walk (legs, knees, arm swing, bob), idle (breathing, head turn),
 * wave, typing, holding a cup, low-gravity bounce, sitting.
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
}

export function newRig(): Rig {
  const o = () => new THREE.Object3D();
  return {
    legL: o(), legR: o(), shinL: o(), shinR: o(), armL: o(), armR: o(), foreL: o(), foreR: o(), head: o(), body: o(),
    t: Math.random() * 9, pace: 1, wave: false, type: false, cup: false, sit: false,
  };
}

export const rigOf = (p: THREE.Object3D) => p.userData.rig as Rig;

export function animPerson(p: THREE.Object3D, dt: number, moving: boolean, bounce = 0): void {
  const u = p.userData.rig as Rig | undefined;
  if (!u) return;
  u.t += dt * (moving ? 10 * u.pace : 2.2);
  const s = Math.sin(u.t), a = moving ? s * 0.6 : 0;
  u.legL.rotation.x = a;
  u.legR.rotation.x = -a;
  u.shinL.rotation.x = moving ? Math.max(0, Math.sin(u.t + 1.6)) * 0.75 : 0;
  u.shinR.rotation.x = moving ? Math.max(0, Math.sin(u.t + 1.6 + Math.PI)) * 0.75 : 0;
  u.armL.rotation.set(-a * 0.75, 0, 0);
  u.armR.rotation.set(a * 0.75, 0, 0);
  u.foreL.rotation.x = moving ? 0.25 + Math.max(0, -s) * 0.25 : 0.12;
  u.foreR.rotation.x = moving ? 0.25 + Math.max(0, s) * 0.25 : 0.12;
  u.body.rotation.x = moving ? 0.05 : 0;
  u.body.position.y = (moving ? Math.abs(s) * 0.035 : Math.sin(u.t * 1.3) * 0.008) + bounce * Math.abs(Math.sin(u.t * 0.5)) * 0.4;
  u.head.rotation.set(0, moving ? 0 : Math.sin(u.t * 0.4) * 0.25, 0);
  if (u.wave) { u.armR.rotation.set(-0.3, 0, 2.5 + Math.sin(u.t * 3) * 0.3); u.foreR.rotation.x = 0.6; }
  if (u.cup && !moving) { u.armR.rotation.x = -0.55 + Math.max(0, Math.sin(u.t * 0.7)) * 0.25; u.foreR.rotation.x = 1.9 - Math.max(0, Math.sin(u.t * 0.7)) * 0.6; }
  if (u.type && !moving) {
    u.armL.rotation.x = -0.45 + Math.sin(u.t * 6) * 0.05; u.armR.rotation.x = -0.45 + Math.cos(u.t * 6) * 0.05;
    u.foreL.rotation.x = 1.2 + Math.sin(u.t * 9) * 0.1; u.foreR.rotation.x = 1.2 + Math.cos(u.t * 9) * 0.1;
    u.head.rotation.set(0.15, 0, 0);
  }
  if (u.sit && !moving) {
    u.legL.rotation.x = u.legR.rotation.x = -1.5;
    u.shinL.rotation.x = u.shinR.rotation.x = 1.5;
    u.body.position.y = -0.2;
  }
}
