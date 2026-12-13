/**
 * The Blender-built models (public/models/*.glb, made by
 * tools/blender/build_assets.py) and helpers to place many copies cheaply.
 *
 * Each model has a "solid" part with a baked texture (soft ambient light and
 * contact shadows painted in) and optionally "glow*" parts (bulbs, windows)
 * with an emissive colour. Placing a model N times does NOT add N draw
 * calls: the Batcher merges every copy of a part into one geometry, so the
 * whole circuit costs one draw call per model plus one for all the glows.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LoadingManager,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MODEL_NAMES = [
  'car', 'gantry', 'pitwall', 'screen', 'garage', 'garage-open', 'garage-cap', 'grandstand', 'lamp',
  'pier', 'pier-end', 'shack', 'observatory', 'launchpad', 'pine', 'pine-snowy', 'palm', 'rock', 'satellite',
] as const;
export type ModelName = (typeof MODEL_NAMES)[number];

export interface ModelPart {
  name: string;
  geometry: BufferGeometry; // in model space (node transforms applied)
  material: Material;
  glow: boolean;
  /** Emissive colour for glow parts. */
  color: Color;
}

export class Models {
  private readonly parts = new Map<ModelName, ModelPart[]>();

  constructor(scenes: Map<ModelName, Object3D>) {
    for (const [name, root] of scenes) {
      root.updateMatrixWorld(true);
      const list: ModelPart[] = [];
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const mat = m.material as MeshStandardMaterial;
        const glow = m.name.startsWith('glow') || (o.parent?.name.startsWith('glow') ?? false);
        const geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
        if (!glow) {
          mat.flatShading = false;
          mat.metalness = 0;
          mat.needsUpdate = true;
        }
        const color = glow ? (mat.emissive.getHex() ? mat.emissive.clone() : mat.color.clone()) : mat.color.clone();
        list.push({ name: m.name || o.parent?.name || name, geometry, material: mat, glow, color });
      });
      this.parts.set(name, list);
    }
  }

  get(name: ModelName): ModelPart[] {
    const p = this.parts.get(name);
    if (!p) throw new Error(`model ${name} not loaded`);
    return p;
  }

  /** The (single) solid part of a model, or the part with the given node name. */
  part(name: ModelName, node?: string): ModelPart {
    const list = this.get(name);
    const found = node ? list.find((p) => p.name === node || p.name.startsWith(node)) : list.find((p) => !p.glow);
    if (!found) throw new Error(`model ${name} has no part ${node ?? '(solid)'}`);
    return found;
  }
}

/** Load every model, reporting progress 0..1. */
export async function loadModels(onProgress?: (p: number) => void): Promise<Models> {
  const manager = new LoadingManager();
  const loader = new GLTFLoader(manager);
  const scenes = new Map<ModelName, Object3D>();
  let done = 0;
  await Promise.all(MODEL_NAMES.map(async (name) => {
    const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
    scenes.set(name, gltf.scene);
    onProgress?.(++done / MODEL_NAMES.length);
  }));
  return new Models(scenes);
}

/** Merges placed copies of model parts: one mesh per solid material, one shared glow geometry. */
export class Batcher {
  private readonly solid = new Map<Material, BufferGeometry[]>();
  private readonly glow: BufferGeometry[] = [];
  private readonly models: Models;

  constructor(models: Models) {
    this.models = models;
  }

  add(name: ModelName, matrix: Matrix4, opts: { skip?: string } = {}): void {
    for (const p of this.models.get(name)) {
      if (opts.skip && p.name.startsWith(opts.skip)) continue;
      const g = p.geometry.clone().applyMatrix4(matrix);
      if (p.glow) {
        this.glow.push(colored(g, p.color));
      } else {
        let list = this.solid.get(p.material);
        if (!list) this.solid.set(p.material, (list = []));
        list.push(g);
      }
    }
  }

  /** One shadow-casting mesh per material. */
  buildSolids(): Mesh[] {
    const out: Mesh[] = [];
    for (const [mat, geos] of this.solid) {
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
    return out;
  }

  /** All glow parts as one vertex-coloured geometry (or null if none). */
  buildGlow(): BufferGeometry | null {
    if (!this.glow.length) return null;
    const merged = mergeGeometries(this.glow);
    this.glow.forEach((g) => g.dispose());
    return merged;
  }
}

/** Keep position + normal, add a flat vertex colour (for the merged glow mesh). */
export function colored(geo: BufferGeometry, color: Color): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}
