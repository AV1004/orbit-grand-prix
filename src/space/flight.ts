/**
 * Where the ship is: either on a Flight (a cubic spline to a planet) or on a
 * ParkingOrbit around a body. Both are pure functions of time and the
 * target's current position, so they are smooth at any frame rate.
 *
 * Flight
 *   P0  the ship's position when the flight starts (fixed)
 *   P1  P0 + start heading (blended toward the target) + lift
 *   P2  P3 − arrival tangent + lift
 *   P3  the ARRIVAL POINT: target centre + an offset fixed in the target's
 *       (translation-only) frame, re-evaluated every frame
 * The ship moves along the curve by arc length with smootherstep easing, so
 * it starts and ends at rest; the parking orbit then spins up from rest along
 * the same tangent, so speed and direction are continuous.
 */
import * as THREE from 'three';
import { smootherstep } from './springs.ts';

const UP = new THREE.Vector3(0, 1, 0);
const SAMPLES = 48;

export class Flight {
  readonly T: number;
  t = 0;
  readonly length0: number;
  private readonly p0: THREE.Vector3;
  private readonly h0: THREE.Vector3;
  private readonly center: () => THREE.Vector3;
  private readonly offset: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  private readonly lift: number;
  private readonly reach: number;
  private readonly P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly lut = new Float32Array(SAMPLES + 1);
  readonly pos = new THREE.Vector3();
  readonly dir = new THREE.Vector3();
  /** eased progress 0..1 */
  s = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(start: THREE.Vector3, heading: THREE.Vector3, center: () => THREE.Vector3, offset: THREE.Vector3, tangent: THREE.Vector3, liftMin = 0) {
    this.p0 = start.clone();
    this.center = center;
    this.offset = offset.clone();
    this.tangent = tangent.clone().normalize();
    const end = center().clone().add(offset);
    const toT = end.clone().sub(start);
    const L = toT.length();
    this.length0 = L;
    this.h0 = heading.clone().normalize().multiplyScalar(0.3).addScaledVector(toT.normalize(), 0.7).addScaledVector(UP, 0.2).normalize();
    this.lift = Math.max(Math.min(18, L * 0.14), liftMin);
    this.reach = L * 0.34;
    this.T = THREE.MathUtils.clamp(3 + (L / 90) * 3, 3, 6);
    this.evaluate();
  }

  private bez(u: number, out: THREE.Vector3): THREE.Vector3 {
    const [p0, p1, p2, p3] = this.P, v = 1 - u;
    return out.copy(p0!).multiplyScalar(v * v * v)
      .addScaledVector(p1!, 3 * v * v * u).addScaledVector(p2!, 3 * v * u * u).addScaledVector(p3!, u * u * u);
  }

  /** Arrival point right now (world). */
  arrival(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.center()).add(this.offset); }

  private evaluate(): void {
    const [p0, p1, p2, p3] = this.P;
    p0!.copy(this.p0);
    this.arrival(p3!);
    p1!.copy(this.p0).addScaledVector(this.h0, this.reach).addScaledVector(UP, this.lift);
    p2!.copy(p3!).addScaledVector(this.tangent, -this.reach).addScaledVector(UP, this.lift * 0.5);
    // arc-length table
    let acc = 0;
    this.lut[0] = 0;
    this.bez(0, this.a);
    for (let i = 1; i <= SAMPLES; i++) {
      this.bez(i / SAMPLES, this.b);
      acc += this.b.distanceTo(this.a);
      this.lut[i] = acc;
      this.a.copy(this.b);
    }
    const s = this.s;
    const target = s * acc;
    let i = 1;
    while (i < SAMPLES && this.lut[i]! < target) i++;
    const l0 = this.lut[i - 1]!, l1 = this.lut[i]!;
    const u = (i - 1 + (l1 > l0 ? (target - l0) / (l1 - l0) : 0)) / SAMPLES;
    this.bez(u, this.pos);
    const u2 = Math.min(1, u + 0.004), u1 = Math.max(0, u2 - 0.008);
    this.bez(u2, this.a); this.bez(u1, this.b);
    this.dir.subVectors(this.a, this.b);
    if (this.dir.lengthSq() < 1e-12) this.dir.copy(this.tangent);
    this.dir.normalize();
  }

  get length(): number { return this.lut[SAMPLES]!; }
  get done(): boolean { return this.t >= this.T; }

  update(dt: number): void {
    this.t = Math.min(this.T, this.t + dt);
    this.s = smootherstep(this.t / this.T);
    this.evaluate();
  }

  finish(): void { this.t = this.T; this.s = 1; this.evaluate(); }
}

/**
 * A circular orbit around a moving centre, starting at `offset` and moving
 * along `tangent`. Angular speed eases up from 0, matching a Flight's arrival.
 */
export class ParkingOrbit {
  readonly center: () => THREE.Vector3;
  readonly radius: number;
  private readonly e1: THREE.Vector3;
  private readonly e2: THREE.Vector3;
  private angle = 0;
  private w = 0;
  private readonly w0: number;
  readonly pos = new THREE.Vector3();
  readonly dir = new THREE.Vector3();

  constructor(center: () => THREE.Vector3, offset: THREE.Vector3, tangent: THREE.Vector3, startSpeed = 0) {
    this.center = center;
    this.radius = offset.length();
    this.e1 = offset.clone().normalize();
    this.e2 = tangent.clone().addScaledVector(this.e1, -tangent.dot(this.e1)).normalize();
    this.w0 = THREE.MathUtils.clamp(0.9 / this.radius, 0.06, 0.4);
    this.w = startSpeed;
    this.update(0);
  }

  update(dt: number): void {
    this.w += (this.w0 - this.w) * (1 - Math.exp(-0.8 * dt));
    this.angle += this.w * dt;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    this.pos.copy(this.center()).addScaledVector(this.e1, c * this.radius).addScaledVector(this.e2, s * this.radius);
    this.dir.copy(this.e1).multiplyScalar(-s).addScaledVector(this.e2, c).normalize();
  }
}
