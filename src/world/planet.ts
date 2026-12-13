/**
 * Planet mesh: a subdivided icosahedron displaced by terrain.heightAt().
 *
 * Low-poly look: every triangle gets ONE flat colour (picked from its
 * centroid's height and slope), and the material uses flatShading. That's
 * why the geometry ends up non-indexed: faces can't share vertices if they
 * don't share colours.
 */
import {
  BufferAttribute,
  Color,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createNoise3D } from '../utils/noise.ts';
import { heightAt, SEA_LEVEL } from './terrain.ts';
import { lateralOffset, PLANET_RADIUS, TRACK_HALF_WIDTH } from './track.ts';

const PALETTE = {
  seabed: new Color('#d9c48e'),
  sand: new Color('#f1dca6'),
  grassA: new Color('#7cbf5a'),
  grassB: new Color('#93cc63'),
  meadow: new Color('#a9d36d'),
  shoulder: new Color('#8fae5d'),
  rock: new Color('#9a8f86'),
  rockDark: new Color('#7d746e'),
  snow: new Color('#f6f7fb'),
};

const tint = createNoise3D(3);

function faceColor(center: Vector3, h: number, slope: number, out: Color): Color {
  const d = center;
  const n = tint(d.x * 6, d.y * 6, d.z * 6);
  if (h < SEA_LEVEL - 0.25) return out.copy(PALETTE.seabed);
  if (h < SEA_LEVEL + 0.55) return out.copy(PALETTE.sand);
  if (Math.abs(lateralOffset(d)) < TRACK_HALF_WIDTH + 3) return out.copy(PALETTE.shoulder);
  // Snow line wobbles with noise; steep faces show rock instead.
  if (h > 13 + n * 2.5) return out.copy(slope > 0.75 ? PALETTE.rock : PALETTE.snow);
  if (slope > 0.55) return out.copy(n > 0 ? PALETTE.rock : PALETTE.rockDark);
  if (h > 7) return out.copy(PALETTE.rock).lerp(PALETTE.grassA, 0.35);
  return out.copy(n > 0.25 ? PALETTE.meadow : n > -0.2 ? PALETTE.grassA : PALETTE.grassB);
}

export function createPlanet(detail = 56): Mesh {
  // 1. Indexed sphere so each shared vertex is displaced once.
  let geo = new IcosahedronGeometry(1, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo) as IcosahedronGeometry;

  const pos = geo.getAttribute('position') as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    v.multiplyScalar(PLANET_RADIUS + heightAt(v));
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  // 2. Split into independent triangles and colour each face.
  const flat = geo.toNonIndexed();
  geo.dispose();
  const fpos = flat.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(fpos.count * 3);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const centroid = new Vector3(), normal = new Vector3(), e1 = new Vector3(), e2 = new Vector3();
  const color = new Color();
  for (let i = 0; i < fpos.count; i += 3) {
    a.fromBufferAttribute(fpos, i);
    b.fromBufferAttribute(fpos, i + 1);
    c.fromBufferAttribute(fpos, i + 2);
    centroid.copy(a).add(b).add(c).divideScalar(3);
    const r = centroid.length();
    centroid.divideScalar(r);
    normal.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    // slope: 0 = flat, 1 = vertical cliff (angle between face normal and "up").
    const slope = 1 - Math.abs(normal.dot(centroid));
    faceColor(centroid, r - PLANET_RADIUS, slope * 2.2, color);
    for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  flat.computeVertexNormals();

  const mesh = new Mesh(
    flat,
    new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }),
  );
  mesh.name = 'planet';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Placeholder sea (Phase 3 replaces it with animated, shallow-aware water). */
export function createSea(): Mesh {
  const mesh = new Mesh(
    new SphereGeometry(PLANET_RADIUS + SEA_LEVEL, 128, 96),
    new MeshStandardMaterial({ color: '#46c7d0', transparent: true, opacity: 0.78, roughness: 0.25, metalness: 0 }),
  );
  mesh.name = 'sea';
  mesh.receiveShadow = true;
  return mesh;
}
