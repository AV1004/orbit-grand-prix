/**
 * Static obstacles for the arcade physics: trees, buildings, lamp posts.
 *
 * Every obstacle is a vertical cylinder, stored as a centre point + radius.
 * The car is a cylinder too (CAR_RADIUS). Long shapes (walls, grandstands)
 * are chains of small cylinders. That is all an arcade car needs: no rigid
 * bodies, no mesh collision.
 *
 * Lookup uses a uniform 3D hash grid on world positions (cells larger than
 * any obstacle + the car), so each physics step only tests the handful of
 * obstacles in the 27 cells around the car.
 */
import { Vector3 } from 'three';

export const CAR_RADIUS = 1.1;
const CELL = 8;
const RESTITUTION = 0.25; // fraction of the impact speed bounced back
const SCRUB = 0.85; // tangential speed kept after a hit
const HEIGHT = 6; // obstacles are treated as this tall

export interface Collider {
  x: number;
  y: number;
  z: number;
  r: number;
}

const key = (ix: number, iy: number, iz: number): number => ((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)) | 0;

const _d = new Vector3();
const _up = new Vector3();

export class ColliderSet {
  readonly all: Collider[] = [];
  private readonly grid = new Map<number, Collider[]>();

  add(p: Vector3, r: number): void {
    if (r + CAR_RADIUS > CELL) throw new Error(`collider radius ${r} too big for the grid`);
    const c: Collider = { x: p.x, y: p.y, z: p.z, r };
    this.all.push(c);
    const k = key(Math.floor(c.x / CELL), Math.floor(c.y / CELL), Math.floor(c.z / CELL));
    let cell = this.grid.get(k);
    if (!cell) this.grid.set(k, (cell = []));
    cell.push(c);
  }

  /**
   * Push `pos` out of any obstacle it overlaps (in the local tangent plane)
   * and remove/bounce the velocity going into it. Returns the impact speed of
   * the hardest hit this step (0 = no contact), for sparks and sound later.
   */
  resolve(pos: Vector3, vel: Vector3): number {
    const ix = Math.floor(pos.x / CELL), iy = Math.floor(pos.y / CELL), iz = Math.floor(pos.z / CELL);
    _up.copy(pos).normalize();
    let impact = 0;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (let c = -1; c <= 1; c++) {
          const cell = this.grid.get(key(ix + a, iy + b, iz + c));
          if (!cell) continue;
          for (const o of cell) {
            _d.set(pos.x - o.x, pos.y - o.y, pos.z - o.z);
            // Obstacles are ~HEIGHT tall; also rejects far-away colliders that
            // share a hash bucket with a nearby cell.
            const vertical = _d.dot(_up);
            if (vertical > HEIGHT || vertical < -2) continue;
            _d.addScaledVector(_up, -vertical); // horizontal separation only
            const min = o.r + CAR_RADIUS;
            const distSq = _d.lengthSq();
            if (distSq >= min * min) continue;
            const dist = Math.sqrt(distSq);
            if (dist < 1e-5) _d.crossVectors(_up, vel).normalize();
            else _d.divideScalar(dist);
            pos.addScaledVector(_d, min - dist);
            const vn = vel.dot(_d);
            if (vn < 0) {
              impact = Math.max(impact, -vn);
              vel.addScaledVector(_d, -vn * (1 + RESTITUTION));
              // Scrub some speed along the obstacle too, so walls aren't rails.
              const keep = vel.dot(_d);
              vel.addScaledVector(_d, -keep).multiplyScalar(SCRUB).addScaledVector(_d, keep);
            }
          }
        }
      }
    }
    return impact;
  }
}
