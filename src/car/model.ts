/**
 * The car: an original open-wheeler (warm orange + cream + teal, no real
 * team references), modelled and light-baked in Blender
 * (tools/blender/build_assets.py → public/models/car.glb).
 *
 * Local frame matches Vehicle.getQuaternion(): −Z forward, +Y up, +X right.
 * Origin = chassis centre, which the physics keeps RIDE_HEIGHT above ground.
 * Wheels are separate so they can spin, steer and ride the suspension.
 */
import { Group, Mesh, MeshBasicMaterial } from 'three';
import type { Models } from '../world/assets.ts';
import { WHEELS } from './vehicle.ts';

const WHEEL_RADIUS = 0.46;
const RIDE_HEIGHT = 0.5;

export interface CarModel {
  root: Group;
  /** Steering pivots for the two front wheels. */
  steer: [Group, Group];
  /** Spinning wheel meshes (all four), in WHEELS order. */
  wheels: Mesh[];
  /** Suspension groups per wheel (moved up/down by compression). */
  hubs: Group[];
  wheelRadius: number;
}

export function createCarModel(models: Models): CarModel {
  const root = new Group();
  root.name = 'car';

  const body = models.part('car', 'car');
  const bodyMesh = new Mesh(body.geometry, body.material);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);
  const tail = models.part('car', 'glow');
  root.add(new Mesh(tail.geometry, new MeshBasicMaterial({ color: tail.color.clone().multiplyScalar(2) })));

  // Wheels: hub (suspension travel) → steer pivot (front only) → spinning tyre.
  const wheelPart = models.part('car', 'wheel');
  const wheels: Mesh[] = [];
  const hubs: Group[] = [];
  const steer: Group[] = [];
  WHEELS.forEach(([x, f], i) => {
    const hub = new Group();
    hub.position.set(x, -RIDE_HEIGHT + WHEEL_RADIUS, -f);
    root.add(hub);
    const pivot = new Group();
    hub.add(pivot);
    if (i < 2) steer.push(pivot);
    const wheel = new Mesh(wheelPart.geometry, wheelPart.material);
    wheel.castShadow = true;
    if (x < 0) wheel.rotation.y = Math.PI; // stripe side out on both sides
    const spin = new Group(); // spin around X independently of the mirror
    spin.add(wheel);
    pivot.add(spin);
    wheels.push(spin as unknown as Mesh);
    hubs.push(hub);
  });

  return { root, steer: [steer[0]!, steer[1]!], wheels, hubs, wheelRadius: WHEEL_RADIUS };
}
