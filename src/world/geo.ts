/**
 * Helpers for building merged, vertex-coloured low-poly geometry: many
 * small primitives become ONE BufferGeometry (one draw call per material).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new Color();
const _q = new Quaternion();
const _e = new Euler();
const _s = new Vector3();
const _p = new Vector3();

/** Local transform: translate, then rotate (XYZ Euler), then scale. */
export function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Matrix4 {
  return new Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}

/** Give a geometry a flat vertex colour (non-indexed, position + normal + color only). */
export function paint(geo: BufferGeometry, color: ColorRepresentation): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  _c.set(color);
  const n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) _c.toArray(colors, i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

export class MeshBuilder {
  private readonly parts: BufferGeometry[] = [];

  /** Add `geo` (consumed) painted `color`, placed by `frame` · `local`. */
  add(geo: BufferGeometry, color: ColorRepresentation, frame: Matrix4, local?: Matrix4): this {
    const g = paint(geo, color);
    if (local) g.applyMatrix4(local);
    g.applyMatrix4(frame);
    this.parts.push(g);
    return this;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('mergeGeometries failed');
    merged.computeBoundingSphere();
    return merged;
  }
}
