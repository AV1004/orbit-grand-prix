/**
 * Builds the circuit's visible geometry from the analytic centre line
 * (track.ts): asphalt ribbon, red/white kerbs, white edge lines, a chequered
 * start/finish line and a greybox gantry.
 *
 * Everything is one vertex-coloured BufferGeometry (1 draw call) except the
 * gantry. The ribbon is subdivided ACROSS the track too, because a flat quad
 * 8 units wide would sag below the curved ground by w²/8R ≈ 0.13 units and
 * z-fight with the planet.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerDir, centerTangent, KERB_WIDTH, TRACK_HALF_WIDTH, TRACK_LENGTH, TRACK_RADIUS } from './track.ts';

const ASPHALT = new Color('#5d6274');
const ASPHALT_B = new Color('#575c6d');
const LINE = new Color('#f4f1ea');
const KERB_RED = new Color('#e2463c');
const KERB_WHITE = new Color('#f7f3ea');

const SEGMENTS = 900;
const ACROSS = 8;
const LIFT_ASPHALT = 0.035;
const LIFT_KERB = 0.07;
const LIFT_LINE = 0.05;

const _c = new Vector3();
const _t = new Vector3();
const _l = new Vector3();

/**
 * World point on the track surface at longitude u, signed lateral offset s
 * (world units, + = left of travel), lifted `lift` above the track sphere.
 * Lateral steps are taken along the great circle through the centre point
 * perpendicular to the direction of travel: dir = normalize(c + L·tan(s/R)).
 */
export function trackPoint(u: number, s: number, lift: number, out = new Vector3()): Vector3 {
  centerDir(u, _c);
  centerTangent(u, _t);
  _l.crossVectors(_c, _t).normalize(); // left of travel
  return out.copy(_c).addScaledVector(_l, Math.tan(s / TRACK_RADIUS)).normalize().multiplyScalar(TRACK_RADIUS + lift);
}

class Builder {
  positions: number[] = [];
  colors: number[] = [];
  quad(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, color: Color): void {
    // p0-p1 along one edge, p3-p2 along the other (counter-clockwise from above).
    for (const p of [p0, p1, p2, p0, p2, p3]) {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(color.r, color.g, color.b);
    }
  }
  /** A strip between lateral offsets s0 and s1, from u0 to u1, split into `cols` columns. */
  strip(u0: number, u1: number, s0: number, s1: number, lift: number, color: Color, cols = 1): void {
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
    for (let k = 0; k < cols; k++) {
      const sa = s0 + ((s1 - s0) * k) / cols;
      const sb = s0 + ((s1 - s0) * (k + 1)) / cols;
      trackPoint(u0, sa, lift, a);
      trackPoint(u1, sa, lift, b);
      trackPoint(u1, sb, lift, c);
      trackPoint(u0, sb, lift, d);
      this.quad(a, b, c, d, color);
    }
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    g.computeVertexNormals();
    return g;
  }
}

export function createTrack(): Group {
  const group = new Group();
  group.name = 'track';
  const b = new Builder();
  const du = (Math.PI * 2) / SEGMENTS;
  const unitsPerSeg = TRACK_LENGTH / SEGMENTS;
  const kerbBlock = Math.max(1, Math.round(1.6 / unitsPerSeg)); // ~1.6 unit stripes
  const W = TRACK_HALF_WIDTH;

  for (let i = 0; i < SEGMENTS; i++) {
    const u0 = -Math.PI + i * du;
    const u1 = u0 + du;
    // Asphalt with faint banding so speed reads on screen.
    b.strip(u0, u1, -W, W, LIFT_ASPHALT, Math.floor(i / 6) % 2 ? ASPHALT : ASPHALT_B, ACROSS);
    // White edge lines just inside the kerbs.
    b.strip(u0, u1, W - 0.35, W - 0.15, LIFT_LINE, LINE);
    b.strip(u0, u1, -W + 0.15, -W + 0.35, LIFT_LINE, LINE);
    // Kerbs on both sides, alternating red/white blocks.
    const kc = Math.floor(i / kerbBlock) % 2 ? KERB_RED : KERB_WHITE;
    b.strip(u0, u1, W, W + KERB_WIDTH, LIFT_KERB, kc);
    b.strip(u0, u1, -W - KERB_WIDTH, -W, LIFT_KERB, kc);
  }

  // Chequered start/finish line at u = 0 (2 rows × 10 squares).
  const rows = 2, cols = 10, sq = (2 * W) / cols;
  const lineDu = sq / TRACK_RADIUS;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const color = (r + c) % 2 ? LINE : new Color('#1d1d22');
      b.strip(r * lineDu, (r + 1) * lineDu, -W + c * sq, -W + (c + 1) * sq, LIFT_LINE + 0.005, color);
    }
  }

  const mesh = new Mesh(b.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  mesh.receiveShadow = true;
  mesh.name = 'track-surface';
  group.add(mesh);
  group.add(createGantry());
  return group;
}

/** Greybox start/finish gantry spanning the track at u = 0. Phase 3 dresses it. */
function createGantry(): Mesh {
  const u = 0.004;
  const c = centerDir(u, new Vector3());
  const t = centerTangent(u, new Vector3());
  const l = new Vector3().crossVectors(c, t).normalize();
  // Right-handed: l × c = (c × t) × c = t, so (l, c, t) keeps face winding intact.
  const basis = new Matrix4().makeBasis(l, c, t);
  const span = TRACK_HALF_WIDTH + KERB_WIDTH + 1.2;
  const height = 5.2;

  const parts: BufferGeometry[] = [];
  const place = (g: BufferGeometry, x: number, y: number) => {
    const m = new Matrix4().makeTranslation(x, y, 0).premultiply(basis);
    const origin = trackPoint(u, 0, 0, new Vector3());
    m.setPosition(new Vector3().setFromMatrixPosition(m).add(origin));
    parts.push(g.applyMatrix4(m));
  };
  place(new BoxGeometry(0.5, height, 0.5), -span, height / 2);
  place(new BoxGeometry(0.5, height, 0.5), span, height / 2);
  place(new BoxGeometry(span * 2 + 0.5, 0.9, 0.6), 0, height);

  const mesh = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ color: '#3a3f52', roughness: 0.6, flatShading: true }));
  mesh.castShadow = true;
  mesh.name = 'gantry';
  return mesh;
}
