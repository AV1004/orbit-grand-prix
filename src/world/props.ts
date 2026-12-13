/**
 * Vegetation and rocks: one InstancedMesh per kind (6 draw calls for
 * ~2000 objects). Placements come from layout.ts, which the physics uses for
 * the tree and boulder colliders too.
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
import { mulberry32 } from '../utils/noise.ts';
import type { Quality } from '../utils/quality.ts';
import { MeshBuilder, T } from './geo.ts';
import { getLayout, type Placement } from './layout.ts';

const I = new Matrix4();

function pineGeometry(snowy: boolean): BufferGeometry {
  const b = new MeshBuilder();
  b.add(new CylinderGeometry(0.13, 0.18, 1.0, 5), '#7a5236', I, T(0, 0.45));
  const greens = snowy ? ['#3c7550', '#447d57', '#eef3f8'] : ['#3d7a48', '#47884f', '#529457'];
  b.add(new ConeGeometry(1.05, 1.6, 7), greens[0]!, I, T(0, 1.45));
  b.add(new ConeGeometry(0.82, 1.35, 7), greens[1]!, I, T(0, 2.2, 0, 0, 0.4));
  b.add(new ConeGeometry(0.56, 1.15, 7), greens[2]!, I, T(0, 2.9, 0, 0, 0.9));
  if (snowy) b.add(new ConeGeometry(0.86, 0.35, 7), '#f3f6fa', I, T(0, 2.0, 0, 0, 0.4)); // snow on the lower tier
  return b.build();
}

function palmGeometry(): BufferGeometry {
  const b = new MeshBuilder();
  // Curved trunk: stacked, tapering segments that lean further as they rise.
  let x = 0, y = 0, lean = 0;
  for (let i = 0; i < 6; i++) {
    const h = 0.75;
    lean += 0.07;
    const r = 0.2 - i * 0.017;
    b.add(new CylinderGeometry(r * 0.9, r, h, 6), i % 2 ? '#a17b53' : '#8f6a46', I, T(x, y + h / 2, 0, 0, 0, -lean));
    x += Math.sin(lean) * h;
    y += Math.cos(lean) * h;
  }
  // Fronds: flattened, drooping cones around the crown.
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    const frond = new ConeGeometry(0.32, 2.4, 4);
    frond.translate(0, 1.2, 0); // pivot at the base
    frond.scale(1, 1, 0.3);
    b.add(frond, k % 2 ? '#4fae5a' : '#3f9a4c', I, T(x, y, 0, 0, a, 0).multiply(T(0, 0, 0, 1.25 + (k % 3) * 0.12, 0, 0)));
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    b.add(new IcosahedronGeometry(0.13, 0), '#6b4a2b', I, T(x + Math.cos(a) * 0.18, y - 0.15, Math.sin(a) * 0.18));
  }
  return b.build();
}

function rockGeometry(): BufferGeometry {
  const g = new IcosahedronGeometry(0.8, 0);
  const pos = g.getAttribute('position');
  const rand = mulberry32(5);
  // Same jitter for vertices at the same location, so the rock stays closed.
  const seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let f = seen.get(k);
    if (f === undefined) seen.set(k, (f = 0.75 + rand() * 0.45));
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f * 0.7, pos.getZ(i) * f);
  }
  const b = new MeshBuilder();
  b.add(g, '#ffffff', I);
  return b.build();
}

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

export function createProps(quality: Quality): Group {
  const layout = getLayout();
  const group = new Group();
  group.name = 'props';
  const mat = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });

  const pines = layout.pines.filter((p) => p.variant < 0.5);
  const snowy = layout.pines.filter((p) => p.variant >= 0.5);
  group.add(instanced(pineGeometry(false), mat, pines, { shadow: true, name: 'pines' }));
  group.add(instanced(pineGeometry(true), mat, snowy, { shadow: true, name: 'pines-snowy' }));
  group.add(instanced(palmGeometry(), mat, layout.palms, { shadow: true, name: 'palms' }));

  // Rocks: big ones always (they're obstacles), small ones by quality.
  const rockColors = [new Color('#a09486'), new Color('#8e8a94'), new Color('#b3a795')];
  const rocks = layout.rocks.filter((r, i) => r.scale > 0.75 || (i * 0.618) % 1 < quality.pebbleDensity);
  group.add(instanced(rockGeometry(), mat, rocks, {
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
