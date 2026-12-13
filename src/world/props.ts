/**
 * Vegetation and rocks: one InstancedMesh per kind (6 draw calls for
 * ~2000 objects). Trees and rocks are Blender models with baked soft light;
 * grass and flowers are tiny code-built tufts. Placements come from
 * layout.ts, which the physics uses for the tree and boulder colliders too.
 */
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Quality } from '../utils/quality.ts';
import { MeshBuilder, T } from './geo.ts';
import type { Models } from './assets.ts';
import { getLayout, type Placement } from './layout.ts';

const I = new Matrix4();

function tuftGeometry(): BufferGeometry {
  const b = new MeshBuilder();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    const blade = new ConeGeometry(0.07, 0.62, 3);
    blade.translate(0, 0.31, 0);
    b.add(blade, '#ffffff', I, T(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35));
  }
  return b.build();
}

function flowerGeometry(): BufferGeometry {
  const b = new MeshBuilder();
  b.add(new CylinderGeometry(0.025, 0.025, 0.5, 3), '#5f9a45', I, T(0, 0.25));
  b.add(new IcosahedronGeometry(0.11, 0), '#ffffff', I, T(0, 0.52));
  return b.build();
}

const _q = new Quaternion();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _s = new Vector3();
const _m = new Matrix4();

/** Instance matrix: stand on `up`, spun by yaw, uniform scale. */
function placementMatrix(p: Placement, out: Matrix4, scaleMul = 1): Matrix4 {
  _y.copy(p.up);
  _x.set(1, 0, 0);
  if (Math.abs(_y.x) > 0.9) _x.set(0, 0, 1);
  _x.addScaledVector(_y, -_x.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  _q.setFromRotationMatrix(_m);
  _q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.yaw));
  const s = p.scale * scaleMul;
  return out.compose(p.pos, _q, _s.set(s, s, s));
}

function instanced(geo: BufferGeometry, mat: MeshStandardMaterial, list: Placement[], opts: {
  shadow?: boolean;
  color?: (p: Placement, out: Color) => Color;
  name: string;
}): InstancedMesh {
  const mesh = new InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.count = list.length;
  const m = new Matrix4();
  const c = new Color();
  list.forEach((p, i) => {
    mesh.setMatrixAt(i, placementMatrix(p, m));
    if (opts.color) mesh.setColorAt(i, opts.color(p, c));
  });
  mesh.castShadow = !!opts.shadow;
  mesh.receiveShadow = true;
  mesh.name = opts.name;
  mesh.computeBoundingSphere();
  return mesh;
}

export function createProps(quality: Quality, models: Models): Group {
  const layout = getLayout();
  const group = new Group();
  group.name = 'props';
  const mat = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  const model = (name: 'pine' | 'pine-snowy' | 'palm' | 'rock') => {
    const p = models.part(name);
    return { geo: p.geometry, mat: p.material as MeshStandardMaterial };
  };
  const pineM = model('pine'), snowyM = model('pine-snowy'), palmM = model('palm'), rockM = model('rock');

  const pines = layout.pines.filter((p) => p.variant < 0.5);
  const snowy = layout.pines.filter((p) => p.variant >= 0.5);
  group.add(instanced(pineM.geo, pineM.mat, pines, { shadow: true, name: 'pines' }));
  group.add(instanced(snowyM.geo, snowyM.mat, snowy, { shadow: true, name: 'pines-snowy' }));
  group.add(instanced(palmM.geo, palmM.mat, layout.palms, { shadow: true, name: 'palms' }));

  // Rocks: big ones always (they're obstacles), small ones by quality.
  const rockColors = [new Color('#a09486'), new Color('#8e8a94'), new Color('#b3a795')];
  const rocks = layout.rocks.filter((r, i) => r.scale > 0.75 || (i * 0.618) % 1 < quality.pebbleDensity);
  group.add(instanced(rockM.geo, rockM.mat, rocks, {
    shadow: true,
    name: 'rocks',
    color: (p, c) => c.copy(rockColors[Math.floor(p.variant * 3)]!).multiplyScalar(0.9 + p.variant * 0.15),
  }));

  if (quality.grassDensity > 0) {
    const keep = layout.tufts.filter((_, i) => (i * 0.618) % 1 < quality.grassDensity);
    const grass = keep.filter((t) => t.variant < 0.86);
    const flowers = keep.filter((t) => t.variant >= 0.86);
    const greens = [new Color('#7fb75a'), new Color('#8cc263'), new Color('#9dcb68')];
    group.add(instanced(tuftGeometry(), mat, grass, {
      name: 'grass',
      color: (p, c) => c.copy(greens[Math.floor(p.variant * 3.4) % 3]!),
    }));
    const petals = [new Color('#ffd45e'), new Color('#ffffff'), new Color('#ff9ab8'), new Color('#ff9a4d')];
    group.add(instanced(flowerGeometry(), mat, flowers, {
      name: 'flowers',
      color: (p, c) => c.copy(petals[Math.floor(((p.variant - 0.86) / 0.14) * 4) % 4]!),
    }));
  }
  return group;
}
