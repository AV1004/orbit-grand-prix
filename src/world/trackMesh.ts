/**
 * Builds the circuit's visible geometry from the analytic centre line
 * (track.ts): asphalt ribbon, red/white kerbs, white edge lines, a chequered
 * start/finish line and the pit lane. (The gantry is in structures.ts.)
 *
 * Everything is one vertex-coloured BufferGeometry (1 draw call). The ribbon is subdivided ACROSS the track too, because a flat quad
 * 8 units wide would sag below the curved ground by w²/8R ≈ 0.13 units and
 * z-fight with the planet.
 */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { PIT } from './places.ts';
import { KERB_WIDTH, TRACK_HALF_WIDTH, TRACK_LENGTH, TRACK_RADIUS, trackPoint } from './track.ts';

const ASPHALT = new Color('#4d5361');
const ASPHALT_B = new Color('#495060');
const PIT_ASPHALT = new Color('#5a5f6b');
const PIT_BOX = new Color('#ffd34d');
const LINE = new Color('#f4f1ea');
const KERB_RED = new Color('#e2463c');
const KERB_WHITE = new Color('#f7f3ea');

const SEGMENTS = 900;
const ACROSS = 8;
const LIFT_ASPHALT = 0.035;
const LIFT_KERB = 0.07;
const LIFT_LINE = 0.05;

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
  /** Like strip(), but the lateral edges move linearly from (a0, a1) at u0 to (b0, b1) at u1. */
  band(u0: number, u1: number, a0: number, a1: number, b0: number, b1: number, lift: number, color: Color, cols = 1): void {
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
    for (let k = 0; k < cols; k++) {
      const t0 = k / cols, t1 = (k + 1) / cols;
      trackPoint(u0, a0 + (a1 - a0) * t0, lift, a);
      trackPoint(u1, b0 + (b1 - b0) * t0, lift, b);
      trackPoint(u1, b0 + (b1 - b0) * t1, lift, c);
      trackPoint(u0, a0 + (a1 - a0) * t1, lift, d);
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

  buildPitLane(b);

  const mesh = new Mesh(b.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  mesh.receiveShadow = true;
  mesh.name = 'track-surface';
  group.add(mesh);
  return group;
}

/**
 * Pit lane: a straight strip behind the pit wall, with diagonal entry/exit
 * tapers that meet the track edge (see places.ts for the shape the physics uses).
 */
function buildPitLane(b: Builder): void {
  const W = TRACK_HALF_WIDTH;
  const lift = LIFT_ASPHALT - 0.005;
  const seg = 60;
  const du = (PIT.uHalf * 2) / seg;
  for (let i = 0; i < seg; i++) {
    const u0 = -PIT.uHalf + i * du, u1 = u0 + du;
    b.strip(u0, u1, PIT.sOuter, PIT.sInner, lift, PIT_ASPHALT, 4);
    b.strip(u0, u1, PIT.sInner - 0.35, PIT.sInner - 0.15, LIFT_LINE, LINE);
    b.strip(u0, u1, PIT.sOuter + 0.15, PIT.sOuter + 0.35, LIFT_LINE, LINE);
  }
  // Tapers: from the track edge (at uJoin) to the lane (at uHalf), both ends.
  const tseg = 16;
  for (const dir of [-1, 1]) {
    for (let i = 0; i < tseg; i++) {
      const t0 = i / tseg, t1 = (i + 1) / tseg;
      const uA = dir * (PIT.uJoin - (PIT.uJoin - PIT.uHalf) * t0);
      const uB = dir * (PIT.uJoin - (PIT.uJoin - PIT.uHalf) * t1);
      const inner = (t: number) => -W + (PIT.sInner + W) * t;
      const outer = (t: number) => -W - 2.2 + (PIT.sOuter + W + 2.2) * t;
      const [u0, u1, ta, tb] = dir < 0 ? [uA, uB, t0, t1] : [uB, uA, t1, t0];
      b.band(u0, u1, outer(ta), inner(ta), outer(tb), inner(tb), lift, PIT_ASPHALT, 3);
    }
  }
  // Painted pit boxes in front of each garage bay.
  let u = PIT.garageU0;
  for (let i = 0; i < PIT.garageBays; i++) {
    const uMid = u + duAt(PIT.garageBayWidth) / 2;
    const half = duAt(PIT.garageBayWidth * 0.32);
    const s0 = PIT.sOuter + 0.6, s1 = PIT.sOuter + 3.2;
    b.strip(uMid - half, uMid + half, s0, s0 + 0.12, LIFT_LINE, PIT_BOX);
    b.strip(uMid - half, uMid + half, s1 - 0.12, s1, LIFT_LINE, PIT_BOX);
    b.strip(uMid - half, uMid - half + duAt(0.12), s0, s1, LIFT_LINE, PIT_BOX);
    b.strip(uMid + half - duAt(0.12), uMid + half, s0, s1, LIFT_LINE, PIT_BOX);
    u += duAt(PIT.garageBayWidth);
  }
  // Speed-limit lines across the lane at both ends of the straight part.
  for (const uLine of [-PIT.uHalf, PIT.uHalf - duAt(0.3)]) {
    b.strip(uLine, uLine + duAt(0.3), PIT.sOuter, PIT.sInner, LIFT_LINE, LINE);
  }
}

/** Track longitude span of a distance at the lane's offset (close enough for paint). */
function duAt(dist: number): number {
  return (dist / TRACK_RADIUS) * 1.18;
}
