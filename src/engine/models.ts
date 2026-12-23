/**
 * Blender-made props (.glb, meshopt-compressed): pol houses and the chai
 * tapri. Loaded once, cloned per use, re-skinned with cel materials:
 * material names starting "glow" become lit windows, "bulb" lamp bulbs.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LAMPM, WINM } from './core.ts';
import { mat } from './kit.ts';

export type ModelName = 'house_a' | 'house_b' | 'house_c' | 'house_d' | 'tapri';
const CACHE = new Map<ModelName, Promise<THREE.Object3D>>();

function toonify(root: THREE.Object3D): void {
  root.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    me.castShadow = me.receiveShadow = true;
    me.geometry.userData.shared = true;
    // the files are quantized (int16 / int8); baking needs real floats
    for (const a of ['position', 'normal'] as const) {
      const q = me.geometry.getAttribute(a);
      const f = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) { f[i * 3] = q.getX(i); f[i * 3 + 1] = q.getY(i); f[i * 3 + 2] = q.getZ(i); }
      me.geometry.setAttribute(a, new THREE.BufferAttribute(f, 3));
    }
    const m = me.material as THREE.MeshStandardMaterial;
    const n = m?.name || '';
    if (n.startsWith('glow')) me.material = WINM;
    else if (n.startsWith('bulb')) me.material = LAMPM;
    else me.material = mat(m.color.getHex());
  });
}

export function loadModel(base: string, name: ModelName): Promise<THREE.Object3D> {
  let p = CACHE.get(name);
  if (!p) {
    p = new Promise((res, rej) => {
      const ld = new GLTFLoader();
      ld.setMeshoptDecoder(MeshoptDecoder);
      ld.load(`${base}models/${name}.glb`, (g) => { toonify(g.scene); res(g.scene); }, undefined, rej);
    });
    CACHE.set(name, p);
  }
  return p;
}

export async function loadModels(base: string, names: ModelName[]): Promise<Record<ModelName, THREE.Object3D>> {
  const out = {} as Record<ModelName, THREE.Object3D>;
  await Promise.all(names.map(async (n) => { out[n] = await loadModel(base, n); }));
  return out;
}
