/**
 * Car effects: fading tyre marks when you drift or brake hard, and sparks
 * when you ride the kerbs at speed. Both are single draw calls with fixed
 * pools (ring buffers), so they cost the same however long you play.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Vehicle } from '../car/vehicle.ts';
import { WHEELS } from '../car/vehicle.ts';
import { radiusAt } from './terrain.ts';

const MARKS = 700; // quads in the ring buffer
const MARK_LIFE = 9; // seconds
const MARK_STEP = 0.35; // world units between quads
const MARK_WIDTH = 0.26;
const SPARKS = 240;
const SPARK_LIFE = 0.45;

const _p = new Vector3();
const _r = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _right = new Vector3();

export class CarEffects {
  readonly group = new Group();
  private readonly markGeo: BufferGeometry;
  private readonly markMat: ShaderMaterial;
  private markHead = 0;
  private readonly last: (Vector3 | null)[] = [null, null];

  private readonly sparkGeo: BufferGeometry;
  private readonly sparkMat: ShaderMaterial;
  private readonly sparkVel = new Float32Array(SPARKS * 3);
  private sparkHead = 0;
  private sparkCarry = 0;

  constructor(pixelRatio: number) {
    this.group.name = 'car-effects';

    // ---- tyre marks: 4 verts per quad, each with a birth time ----
    this.markGeo = new BufferGeometry();
    this.markGeo.setAttribute('position', new BufferAttribute(new Float32Array(MARKS * 4 * 3), 3));
    this.markGeo.setAttribute('birth', new BufferAttribute(new Float32Array(MARKS * 4).fill(-1e3), 1));
    const idx: number[] = [];
    for (let q = 0; q < MARKS; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2);
    this.markGeo.setIndex(idx);
    this.markMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float birth;
        varying float vA;
        uniform float uTime;
        void main() {
          vA = clamp(1.0 - (uTime - birth) / ${MARK_LIFE.toFixed(1)}, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { gl_FragColor = vec4(0.08, 0.07, 0.07, vA * 0.45); }`,
    });
    const marks = new Mesh(this.markGeo, this.markMat);
    marks.frustumCulled = false;
    marks.renderOrder = 1;
    this.group.add(marks);

    // ---- sparks: points with a birth time, moved on the CPU ----
    this.sparkGeo = new BufferGeometry();
    this.sparkGeo.setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3), 3));
    this.sparkGeo.setAttribute('birth', new BufferAttribute(new Float32Array(SPARKS).fill(-1e3), 1));
    this.sparkMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: pixelRatio * 60 } },
      vertexShader: /* glsl */ `
        attribute float birth;
        uniform float uTime, uScale;
        varying float vA;
        void main() {
          vA = clamp(1.0 - (uTime - birth) / ${SPARK_LIFE.toFixed(2)}, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = vA > 0.0 ? uScale * (0.5 + vA) / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.95, 0.6), vA) * vA * 2.0, 1.0);
        }`,
    });
    const sparks = new Points(this.sparkGeo, this.sparkMat);
    sparks.frustumCulled = false;
    this.group.add(sparks);
  }

  /** Ground contact under a wheel (world), lifted a hair to avoid z-fighting. */
  private contact(car: Vehicle, i: number, out: Vector3): Vector3 {
    const [wx, wz] = WHEELS[i]!;
    _right.crossVectors(car.fwd, car.up).normalize();
    out.copy(car.pos).addScaledVector(_right, wx).addScaledVector(car.fwd, wz);
    const d = _r.copy(out).normalize();
    return out.copy(d).multiplyScalar(radiusAt(d) + 0.035);
  }

  update(dt: number, time: number, car: Vehicle, braking: boolean): void {
    this.markMat.uniforms.uTime!.value = time;
    this.sparkMat.uniforms.uTime!.value = time;

    // Tyre marks from the rear wheels.
    const marking = car.grounded && !car.inWater && car.speed > 6 && (car.drifting || braking);
    for (let k = 0; k < 2; k++) {
      if (!marking) {
        this.last[k] = null;
        continue;
      }
      const p = this.contact(car, 2 + k, _p);
      const prev = this.last[k];
      if (!prev) {
        this.last[k] = p.clone();
      } else if (prev.distanceTo(p) > MARK_STEP) {
        this.addMark(prev, p, time);
        prev.copy(p);
      }
    }

    // Kerb sparks.
    const pos = this.sparkGeo.getAttribute('position') as BufferAttribute;
    const birth = this.sparkGeo.getAttribute('birth') as BufferAttribute;
    if (car.onKerb && car.grounded && car.speed > 16) {
      this.sparkCarry += dt * 90;
      while (this.sparkCarry >= 1) {
        this.sparkCarry -= 1;
        const i = this.sparkHead;
        this.sparkHead = (this.sparkHead + 1) % SPARKS;
        this.contact(car, 2 + (i % 2), _p);
        pos.setXYZ(i, _p.x, _p.y, _p.z);
        birth.setX(i, time);
        _a.copy(car.fwd).multiplyScalar(-car.speed * 0.25)
          .addScaledVector(car.up, 2 + Math.random() * 3)
          .add(_b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4));
        this.sparkVel.set([_a.x, _a.y, _a.z], i * 3);
      }
    }
    // Integrate live sparks (gravity towards the planet centre).
    for (let i = 0; i < SPARKS; i++) {
      if (time - birth.getX(i) > SPARK_LIFE) continue;
      _p.fromBufferAttribute(pos, i);
      _a.fromArray(this.sparkVel, i * 3).addScaledVector(_p, (-18 * dt) / _p.length());
      _a.toArray(this.sparkVel, i * 3);
      _p.addScaledVector(_a, dt);
      pos.setXYZ(i, _p.x, _p.y, _p.z);
    }
    pos.needsUpdate = true;
    birth.needsUpdate = true;
  }

  private addMark(a: Vector3, b: Vector3, time: number): void {
    const q = this.markHead;
    this.markHead = (this.markHead + 1) % MARKS;
    const up = _r.copy(a).normalize();
    const side = _right.subVectors(b, a).cross(up).normalize().multiplyScalar(MARK_WIDTH / 2);
    const pos = this.markGeo.getAttribute('position') as BufferAttribute;
    const birth = this.markGeo.getAttribute('birth') as BufferAttribute;
    pos.setXYZ(q * 4, a.x - side.x, a.y - side.y, a.z - side.z);
    pos.setXYZ(q * 4 + 1, a.x + side.x, a.y + side.y, a.z + side.z);
    pos.setXYZ(q * 4 + 2, b.x - side.x, b.y - side.y, b.z - side.z);
    pos.setXYZ(q * 4 + 3, b.x + side.x, b.y + side.y, b.z + side.z);
    for (let v = 0; v < 4; v++) birth.setX(q * 4 + v, time);
    pos.needsUpdate = true;
    birth.needsUpdate = true;
  }
}
