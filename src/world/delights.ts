/**
 * Small things to discover:
 *   - birds circling the mountain,
 *   - a spinning ring station in high orbit with a little shuttle that can
 *     match its spin and dock (a nod to a favourite space film's docking
 *     scene: no names, no assets, just the idea),
 *   - a retro arcade cabinet by the beach shack whose screen shows your best lap.
 * All geometry is built here from primitives (original).
 */
import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import { MeshBuilder, T } from './geo.ts';
import { frameAt, getLayout } from './layout.ts';
import { MOUNTAIN_DIR, radiusAt } from './terrain.ts';

const BIRDS = 9;
const _m = new Matrix4();
const _f = new Matrix4();
const _p = new Vector3();
const _t = new Vector3();
const _u = new Vector3();
const _a = new Vector3();
const _b = new Vector3();

// ---- birds -----------------------------------------------------------------------

function wing(side: 1 | -1): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0.28, 0, 0, -0.22, 0, 0, -0.05, 0, side * 0.95], 3));
  g.computeVertexNormals();
  return g;
}

class Birds {
  readonly group = new Group();
  private readonly left: InstancedMesh;
  private readonly right: InstancedMesh;
  private readonly params: { ring: number; speed: number; phase: number; lift: number; flap: number }[] = [];
  private readonly axisA: Vector3;
  private readonly axisB: Vector3;

  constructor() {
    const mat = new MeshStandardMaterial({ color: '#3a3340', side: DoubleSide, roughness: 1 });
    this.left = new InstancedMesh(wing(1), mat, BIRDS);
    this.right = new InstancedMesh(wing(-1), mat, BIRDS);
    this.left.frustumCulled = this.right.frustumCulled = false;
    this.group.add(this.left, this.right);
    this.axisA = new Vector3(0, 1, 0).addScaledVector(MOUNTAIN_DIR, -MOUNTAIN_DIR.y).normalize();
    this.axisB = new Vector3().crossVectors(MOUNTAIN_DIR, this.axisA);
    for (let i = 0; i < BIRDS; i++) {
      this.params.push({
        ring: 0.09 + (i % 3) * 0.05,
        speed: (0.35 + (i % 4) * 0.06) * (i % 2 ? 1 : -1),
        phase: (i / BIRDS) * Math.PI * 2,
        lift: 4 + (i % 3) * 2.5,
        flap: 6 + (i % 3),
      });
    }
  }

  update(time: number): void {
    this.params.forEach((b, i) => {
      const a = b.phase + time * b.speed;
      // Position on a small circle around the mountain axis, above the slope.
      _p.copy(MOUNTAIN_DIR).addScaledVector(this.axisA, Math.cos(a) * b.ring).addScaledVector(this.axisB, Math.sin(a) * b.ring).normalize();
      _u.copy(_p);
      const r = radiusAt(_p) + b.lift + Math.sin(time * 0.7 + i) * 0.6;
      _p.multiplyScalar(r);
      // Direction of travel = derivative of the circle.
      _t.copy(this.axisA).multiplyScalar(-Math.sin(a) * Math.sign(b.speed)).addScaledVector(this.axisB, Math.cos(a) * Math.sign(b.speed));
      frameAt(_p, _u, _t, _f);
      const flap = Math.sin(time * b.flap + i) * 0.55;
      this.left.setMatrixAt(i, _m.copy(_f).multiply(T(0, 0, 0, flap, 0, 0, 0.6)));
      this.right.setMatrixAt(i, _m.copy(_f).multiply(T(0, 0, 0, -flap, 0, 0, 0.6)));
    });
    this.left.instanceMatrix.needsUpdate = this.right.instanceMatrix.needsUpdate = true;
  }
}

// ---- ring station + docking ---------------------------------------------------------

const ORBIT_R = 175;
const SPIN = 0.6; // rad/s
const DOCK_TIME = 9;

class Station {
  readonly group = new Group();
  readonly pos = new Vector3();
  /** Station spin axis (world). */
  readonly axis = new Vector3();
  private readonly ring: Mesh;
  private readonly shuttle: Group;
  private dockT = -1;
  private shuttleSpin = 0;
  onDocked: (() => void) | null = null;

  constructor() {
    const b = new MeshBuilder();
    const I = new Matrix4();
    b.add(new TorusGeometry(7, 0.7, 8, 40), '#d8d4cc', I);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.add(new BoxGeometry(1.6, 1.2, 2.2), i % 3 ? '#c9c2b6' : '#b7c6d6', T(Math.cos(a) * 7, Math.sin(a) * 7, 0, 0, 0, a));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.add(new CylinderGeometry(0.18, 0.18, 6.4, 6), '#9a948a', T(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0, 0, 0, a - Math.PI / 2));
    }
    b.add(new SphereGeometry(1.4, 14, 10), '#e6e1d8', I);
    b.add(new CylinderGeometry(0.6, 0.6, 2.4, 10), '#8f8a80', T(0, 0, 1.2, Math.PI / 2));
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15, flatShading: true });
    this.ring = new Mesh(b.build(), mat);
    this.group.add(this.ring);

    const sb = new MeshBuilder();
    sb.add(new BoxGeometry(1.6, 0.5, 1.6), '#efe9df', I);
    sb.add(new ConeGeometry(0.7, 1.2, 4), '#e86a3a', T(0, 0, -1.3, -Math.PI / 2, 0, Math.PI / 4));
    sb.add(new BoxGeometry(3.4, 0.08, 0.7), '#3d5a8a', T(0, 0, 0.3));
    this.shuttle = new Group();
    this.shuttle.add(new Mesh(sb.build(), mat));
    this.group.add(this.shuttle);
  }

  get docking(): boolean {
    return this.dockT >= 0;
  }

  dock(): void {
    if (this.dockT < 0) this.dockT = 0;
  }

  update(dt: number, time: number): void {
    // Slow, tilted orbit; the spin axis points along the orbit's travel direction.
    const a = time * 0.02 + 1.3;
    _a.set(Math.cos(a), 0.35, Math.sin(a)).normalize();
    this.pos.copy(_a).multiplyScalar(ORBIT_R);
    this.axis.set(-Math.sin(a), 0, Math.cos(a)).normalize();
    // Station frame: local +Z = spin axis.
    _b.set(0, 1, 0).addScaledVector(this.axis, -this.axis.y).normalize();
    _f.makeBasis(_t.crossVectors(_b, this.axis), _b, this.axis).setPosition(this.pos);
    this.ring.matrixAutoUpdate = false;
    this.ring.matrix.copy(_f).multiply(T(0, 0, 0, 0, 0, time * SPIN));

    // Shuttle: waits 22 units out on the axis; while docking it closes in and spins up to match.
    let dist = 22, spinRate = 0;
    if (this.dockT >= 0) {
      this.dockT += dt;
      const k = Math.min(1, this.dockT / DOCK_TIME);
      const e = k * k * (3 - 2 * k);
      dist = 22 - (22 - 2.8) * e;
      spinRate = SPIN * Math.min(1, k * 1.6);
      if (this.dockT > DOCK_TIME + 2.5) {
        this.dockT = -1;
        this.onDocked?.();
      }
    }
    this.shuttleSpin += spinRate * dt;
    if (this.dockT < 0 && spinRate === 0) this.shuttleSpin *= 0.98;
    this.shuttle.matrixAutoUpdate = false;
    this.shuttle.matrix.copy(_f).multiply(T(0, 0, dist, 0, 0, this.shuttleSpin));
  }
}

// ---- arcade cabinet ---------------------------------------------------------------

class Arcade {
  readonly group = new Group();
  readonly labelAt = new Vector3();
  private readonly canvas: HTMLCanvasElement | null;
  private readonly texture: CanvasTexture | null;
  private shown = '';

  constructor() {
    const L = getLayout().arcade;
    const frame = frameAt(L.pos, L.up, L.facing);
    // Local +X = facing (front). Build the cabinet facing +X.
    const b = new MeshBuilder();
    b.add(new BoxGeometry(0.9, 1.9, 1.0), '#5b3fa8', frame, T(0, 0.95, 0));
    b.add(new BoxGeometry(0.95, 0.32, 1.05), '#ff7a3d', frame, T(0.05, 1.95, 0));
    b.add(new BoxGeometry(0.45, 0.12, 1.0), '#2b2440', frame, T(0.6, 1.05, 0, 0, 0, -0.35));
    b.add(new CylinderGeometry(0.05, 0.05, 0.12, 8), '#222', frame, T(0.66, 1.17, 0.22));
    b.add(new SphereGeometry(0.07, 8, 6), '#ff3b3b', frame, T(0.66, 1.25, 0.22));
    for (let i = 0; i < 3; i++) b.add(new CylinderGeometry(0.05, 0.05, 0.04, 10), ['#4fd18b', '#ffd34d', '#7fd8ff'][i]!, frame, T(0.62, 1.15, -0.12 - i * 0.12, 0, 0, -0.35));
    const body = new Mesh(b.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    body.castShadow = true;
    this.group.add(body);

    this.canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    if (this.canvas) {
      this.canvas.width = 256;
      this.canvas.height = 200;
      this.texture = new CanvasTexture(this.canvas);
      this.texture.colorSpace = SRGBColorSpace;
      const screen = new Mesh(new PlaneGeometry(0.78, 0.6), new MeshBasicMaterial({ map: this.texture, color: '#ffffff' }));
      screen.applyMatrix4(T(0.455, 1.45, 0, 0, Math.PI / 2, 0).premultiply(frame));
      this.group.add(screen);
    } else {
      this.texture = null;
    }
    this.labelAt.copy(L.pos).addScaledVector(L.up, 2.6);
    this.setBest('--:--.---');
  }

  setBest(text: string): void {
    if (!this.canvas || !this.texture || text === this.shown) return;
    this.shown = text;
    const c = this.canvas.getContext('2d')!;
    c.fillStyle = '#0b0820';
    c.fillRect(0, 0, 256, 200);
    c.textAlign = 'center';
    c.font = 'bold 26px monospace';
    c.fillStyle = '#ffd34d';
    c.fillText('ORBIT GP', 128, 44);
    c.font = 'bold 16px monospace';
    c.fillStyle = '#7fd8ff';
    c.fillText('HIGH SCORE', 128, 88);
    c.font = 'bold 30px monospace';
    c.fillStyle = '#ffffff';
    c.fillText(text, 128, 126);
    c.font = 'bold 15px monospace';
    c.fillStyle = '#ff7a3d';
    c.fillText('INSERT COIN', 128, 172);
    this.texture.needsUpdate = true;
  }
}

export interface Delights {
  group: Group;
  station: Station;
  arcade: Arcade;
  update(dt: number, time: number): void;
}

export function createDelights(): Delights {
  const group = new Group();
  group.name = 'delights';
  const birds = new Birds();
  const station = new Station();
  const arcade = new Arcade();
  group.add(birds.group, station.group, arcade.group);
  return {
    group,
    station,
    arcade,
    update(dt, time) {
      birds.update(time);
      station.update(dt, time);
    },
  };
}
