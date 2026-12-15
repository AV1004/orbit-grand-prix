/**
 * Critically damped springs ("smooth damp"). Frame-rate independent: the
 * same motion at 30 fps and at 144 fps. `smooth` is roughly the time (s) to
 * cover most of the distance to the target; no overshoot.
 */
import * as THREE from 'three';

export function damp(cur: number, target: number, vel: { v: number }, smooth: number, dt: number): number {
  const omega = 2 / Math.max(1e-4, smooth);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * exp;
  return target + (change + temp) * exp;
}

export class Spring3 {
  readonly value = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly t = new THREE.Vector3();

  step(target: THREE.Vector3, smooth: number, dt: number): THREE.Vector3 {
    if (dt <= 0) return this.value;
    const omega = 2 / Math.max(1e-4, smooth);
    const x = omega * dt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    this.c.subVectors(this.value, target);
    this.t.copy(this.vel).addScaledVector(this.c, omega).multiplyScalar(dt);
    this.vel.addScaledVector(this.t, -omega).multiplyScalar(exp);
    this.value.copy(target).add(this.c.add(this.t).multiplyScalar(exp));
    return this.value;
  }

  snap(v: THREE.Vector3): void { this.value.copy(v); this.vel.set(0, 0, 0); }
}

export const smootherstep = (t: number): number => {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
