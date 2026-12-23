/**
 * Test street (?world=street): the little-me reference scene. He walks the
 * pol lane past Blender-made houses, stops at the chai tapri, and turns to
 * face the camera. Neighbours share the model in other hoodie colours.
 */
import * as THREE from 'three';
import type { Phase } from '../../engine/camera.ts';
import type { Kit } from '../../engine/kit.ts';
import { loadModels, type ModelName } from '../../engine/models.ts';
import { P, walkerP } from '../../engine/walkers.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { me, npcP } from '../common.ts';

export default async function build(k: Kit): Promise<WorldDef> {
  const MODELS = await loadModels(k.base, ['house_a', 'house_b', 'house_c', 'house_d', 'tapri']);
  k.setSeed(91);
  const { B, Cy, Co, G } = k;
  const W = k.pathWorld(7);
  Cy(6, 6, 0.4, 0xbfb79c, 0, -0.4, 0, W.g, 40);
  { const c = Co(5.6, 4, 0x8a7f74, 0, 0, 0, W.g, 10); c.rotation.x = Math.PI; c.position.y = -0.4 - 2; }
  B(11, 0.01, 1.6, 0xd8d3c3, 0, 0, 0, W.g);
  const kinds: ModelName[] = ['house_a', 'house_b', 'house_c', 'house_d'];
  const place = (n: ModelName, x: number, z: number, yaw: number) => { const g = G(); g.add(MODELS[n].clone(true)); W.at(g, x, 0, z, yaw); return g; };
  for (let i = 0; i < 9; i++) { const x = -4.6 + i * 1.08; place(kinds[i % 4]!, x, -1.35, 0); if (i !== 5 && i !== 6) place(kinds[(i + 2) % 4]!, x + 0.2, 1.35, 180); }
  const tg = G(); tg.add(MODELS.tapri.clone(true)); W.at(tg, 1.95, 0, 1.15, 180);
  const steam = k.smoke(k.dyn(G(tg)), -0.2, 0.8, 0, 0xffffff, 0.8);
  k.glow(tg, 0.8, 0, 0.02, 0.4);
  for (const [x, z] of [[-5.3, 0], [5.3, 0.2], [2.2, -3.2], [-3, 3]] as const) W.at(k.tree('neem', 0.9), x, 0, z);
  for (let x = -4; x <= 4; x += 4) W.at(k.lampPost(x === 0), x, 0, 0.75, 90);
  for (let i = 0; i < 5; i++) k.wire(W, new THREE.Vector3(-4.5 + i * 2.2, 1.85, -0.9), new THREE.Vector3(-4.3 + i * 2.2, 1.75, 0.95), 0.12, 0xcfcfcf);
  const hero = walkerP(k.walkers, W, me(k), 1.1);
  npcP(k, W, [P(-4, 0, 0.35), P(3.5, 0, 0.35)], { look: { top: 0x4f7fc4 }, speed: 0.8 });
  npcP(k, W, [P(3.6, 0, -0.3), P(-3.8, 0, -0.3)], { look: { top: 0x5a9a5a }, speed: 0.9 });
  npcP(k, W, [P(3.4, 0, -0.05), P(-4.2, 0, -0.05)], { look: { top: 0xdcaa3e }, speed: 0.85 });
  k.onUpdate((dt) => steam(dt));
  const phases: Phase[] = [
    { space: true, at: [25, -30], dist: 3.2, sr: 'Little-me test street.', on: () => hero.place(P(-4.4, 0, -0.1), new THREE.Vector3(4, 0, -0.1)) },
    { who: hero, sr: 'He walks down the lane.', on: () => { hero.place(P(-4.4, 0, -0.1)); hero.go([P(1.2, 0, 0.1)]); } },
    { who: hero, cam: { yaw: -35 }, sr: 'He stops at the chai tapri.', on: () => { hero.place(P(-1, 0, 0.1)); hero.go([P(1.95, 0, 0.45)], () => { hero.face = new THREE.Vector3(1.95, 0, 1.2); }); } },
    { who: hero, cam: { yaw: 180, back: 0.85, up: 0.3, lookUp: 0.42, ahead: 0.35, side: 0 }, sr: 'Face to face.', on: () => hero.place(P(-0.6, 0, 0.05), new THREE.Vector3(-3, 0, 0.05)) },
    { who: hero, cam: { yaw: 90, back: 0.95, up: 0.3, lookUp: 0.42, ahead: 0.35, side: 0 }, sr: 'Side view.', on: () => hero.place(P(-0.6, 0, 0.05), new THREE.Vector3(-3, 0, 0.05)) },
    { who: hero, cam: { yaw: 0, back: 0.95, up: 0.3, lookUp: 0.42, ahead: 0.35, side: 0 }, sr: 'Back view.', on: () => hero.place(P(-0.6, 0, 0.05), new THREE.Vector3(-3, 0, 0.05)) },
  ];
  return { main: W, phases };
}
