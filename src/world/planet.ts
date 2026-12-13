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
  Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createNoise3D, smoothstep } from '../utils/noise.ts';
import { LAUNCH_DIR, LAUNCH_RADIUS, PLAZA } from './places.ts';
import {
  angleBetween, BASIN_RADIUS, BEACH_HEIGHT, heightAt, ISLAND_DIR, mountainMask, normalAt, SEA_LEVEL,
} from './terrain.ts';
import { lateralOffsetUV, PLANET_RADIUS, TRACK_HALF_WIDTH, uvFromDir } from './track.ts';

const PALETTE = {
  seabedShallow: new Color('#e6d3a0'),
  seabedDeep: new Color('#b9a77c'),
  wetSand: new Color('#dcc58f'),
  sand: new Color('#f3e0ab'),
  grassDark: new Color('#7fb65a'),
  grassLight: new Color('#9ccb69'),
  grassWarm: new Color('#b5cf6c'),
  alpine: new Color('#6f9f58'),
  shoulder: new Color('#8bb862'),
  paving: new Color('#cfc8ba'),
  rockWarm: new Color('#a08e7f'),
  rockCool: new Color('#8d8a97'),
  rockDark: new Color('#757079'),
  snow: new Color('#f6f8fc'),
  snowShade: new Color('#dfe6f2'),
};

const tint = createNoise3D(3);
const warmth = createNoise3D(11);
const _n = new Vector3();
const _hsl = { h: 0, s: 0, l: 0 };

/** Cheap per-face hash in [−1, 1] for a tiny lightness jitter (the low-poly "facet" look). */
const jitter = (d: Vector3): number => {
  const x = Math.sin(d.x * 1271.3 + d.y * 3117.7 + d.z * 7451.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/**
 * Colour for one face. Biome boundaries use LOW-frequency noise and a
 * smoothed slope (normal sampled over ~1.5 units, not the face's own normal),
 * so regions are clean shapes instead of per-triangle speckle.
 */
function faceColor(d: Vector3, h: number, out: Color): Color {
  const { u, v } = uvFromDir(d);
  const s = lateralOffsetUV(u, v);
  const slope = 1 - normalAt(d, _n, 1.5).dot(d); // 0 flat … ~0.3 steep
  const ai = angleBetween(d, ISLAND_DIR);
  const n = tint(d.x * 1.6, d.y * 1.6, d.z * 1.6);

  // Paved plaza around the pit lane / grandstands, and the launch pad.
  const au = Math.abs(u);
  if (au < PLAZA.uHalf && ((s < -TRACK_HALF_WIDTH - 1.5 && s > PLAZA.sMin + 3) || (s > TRACK_HALF_WIDTH + 2 && s > 0 && s < PLAZA.sMax - 2))) {
    out.copy(PALETTE.paving);
  } else if (angleBetween(d, LAUNCH_DIR) < LAUNCH_RADIUS * 0.9) {
    out.copy(PALETTE.paving).multiplyScalar(0.92);
  } else if (ai < BASIN_RADIUS * 1.02 && h < BEACH_HEIGHT + 0.5) {
    // Lagoon floor, wet sand at the waterline, dry beach above it.
    if (h < SEA_LEVEL - 0.15) out.copy(PALETTE.seabedShallow).lerp(PALETTE.seabedDeep, smoothstep(0.2, 3, SEA_LEVEL - h));
    else if (h < SEA_LEVEL + 0.2) out.copy(PALETTE.wetSand);
    else out.copy(PALETTE.sand);
  } else if (Math.abs(s) < TRACK_HALF_WIDTH + 3) {
    out.copy(PALETTE.shoulder);
  } else {
    const mm = mountainMask(d);
    const snowLine = 12.5 + 1.8 * n;
    const rock = out.copy(PALETTE.rockWarm).lerp(PALETTE.rockCool, smoothstep(4, 13, h));
    if (mm > 0 && h > snowLine) {
      // Snow cap; steep faces show rock, which draws the ridgelines.
      if (slope > 0.2) out.copy(PALETTE.rockCool).lerp(PALETTE.rockDark, smoothstep(0.2, 0.4, slope));
      else out.copy(PALETTE.snow).lerp(PALETTE.snowShade, smoothstep(0.02, 0.2, slope));
    } else if (mm > 0 && h > snowLine - 1.5 && slope < 0.06) {
      out.copy(PALETTE.snowShade); // snow lingering on the flatter ledges
    } else if (mm > 0.05 && h > 2.5 && slope > 0.12) {
      rock.lerp(PALETTE.rockDark, smoothstep(0.2, 0.4, slope) * 0.6);
    } else {
      // Meadow: two close greens blended by broad noise, warm patches on top.
      out.copy(PALETTE.grassDark).lerp(PALETTE.grassLight, smoothstep(-0.6, 0.6, n));
      out.lerp(PALETTE.grassWarm, 0.45 * smoothstep(0.2, 0.8, warmth(d.x * 3, d.y * 3, d.z * 3)));
      if (mm > 0.05) out.lerp(PALETTE.alpine, smoothstep(1.5, 6, h) * mm);
    }
  }
  // ±3% lightness per face so the facets read without becoming noise.
  out.getHSL(_hsl);
  return out.setHSL(_hsl.h, _hsl.s, Math.min(1, _hsl.l * (1 + 0.03 * jitter(d))));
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
  const centroid = new Vector3();
  const color = new Color();
  for (let i = 0; i < fpos.count; i += 3) {
    a.fromBufferAttribute(fpos, i);
    b.fromBufferAttribute(fpos, i + 1);
    c.fromBufferAttribute(fpos, i + 2);
    centroid.copy(a).add(b).add(c).divideScalar(3);
    const r = centroid.length();
    centroid.divideScalar(r);
    faceColor(centroid, r - PLANET_RADIUS, color);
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

