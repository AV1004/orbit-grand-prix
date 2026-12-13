/**
 * The car: a chunky, toy-like open-wheeler built from primitives.
 * Original design and livery (warm orange + cream), no real team references.
 *
 * Local frame matches Vehicle.getQuaternion(): −Z forward, +Y up, +X right.
 * Origin = chassis centre, which the physics keeps RIDE_HEIGHT above ground.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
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

export function createCarModel(): CarModel {
  const paint = new MeshStandardMaterial({ color: '#ff7a3d', roughness: 0.45, metalness: 0.1, flatShading: true });
  const cream = new MeshStandardMaterial({ color: '#fff1dc', roughness: 0.6, flatShading: true });
  const carbon = new MeshStandardMaterial({ color: '#2b2c35', roughness: 0.7, flatShading: true });
  const tyre = new MeshStandardMaterial({ color: '#232329', roughness: 0.95, flatShading: true });
  const hub = new MeshStandardMaterial({ color: '#ffd36b', roughness: 0.4, metalness: 0.3, flatShading: true });
  const visor = new MeshStandardMaterial({ color: '#1b2a4a', roughness: 0.15, metalness: 0.6 });

  const root = new Group();
  root.name = 'car';
  const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, parent: Object3D = root) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Body: tub, tapered nose, sidepods, engine cover.
  add(new BoxGeometry(0.95, 0.38, 2.3), paint, 0, 0.02, 0.05);
  const nose = add(new CylinderGeometry(0.16, 0.34, 1.3, 4, 1), paint, 0, -0.04, -1.65);
  nose.rotation.set(-Math.PI / 2, Math.PI / 4, 0);
  add(new BoxGeometry(0.42, 0.32, 1.15), paint, -0.66, -0.02, 0.25);
  add(new BoxGeometry(0.42, 0.32, 1.15), paint, 0.66, -0.02, 0.25);
  add(new BoxGeometry(0.42, 0.42, 1.0), cream, 0, 0.36, 0.7);
  add(new BoxGeometry(0.16, 0.5, 0.5), paint, 0, 0.55, 0.45); // airbox fin

  // Wings.
  add(new BoxGeometry(2.05, 0.07, 0.48), cream, 0, -0.24, -2.25);
  add(new BoxGeometry(0.06, 0.26, 0.55), carbon, -1.02, -0.14, -2.25);
  add(new BoxGeometry(0.06, 0.26, 0.55), carbon, 1.02, -0.14, -2.25);
  add(new BoxGeometry(1.7, 0.09, 0.42), paint, 0, 0.82, 1.42);
  add(new BoxGeometry(1.7, 0.06, 0.3), cream, 0, 0.66, 1.46);
  add(new BoxGeometry(0.07, 0.62, 0.5), carbon, -0.85, 0.6, 1.42);
  add(new BoxGeometry(0.07, 0.62, 0.5), carbon, 0.85, 0.6, 1.42);
  add(new BoxGeometry(0.1, 0.5, 0.12), carbon, 0, 0.45, 1.3);

  // Driver: round helmet + visor + halo.
  add(new SphereGeometry(0.24, 12, 8), cream, 0, 0.36, -0.12);
  const v = add(new SphereGeometry(0.245, 12, 8, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.38, Math.PI * 0.22), visor, 0, 0.36, -0.12);
  v.rotation.y = Math.PI;
  const halo = add(new TorusGeometry(0.36, 0.045, 6, 14, Math.PI), carbon, 0, 0.42, -0.12);
  halo.rotation.set(-Math.PI / 2, 0, 0);

  // Wheels: hub (suspension travel) → steer pivot (front only) → spinning tyre.
  const tyreGeo = new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.42, 14);
  tyreGeo.rotateZ(Math.PI / 2);
  const capGeo = new CylinderGeometry(0.2, 0.2, 0.44, 8);
  capGeo.rotateZ(Math.PI / 2);

  const wheels: Mesh[] = [];
  const hubs: Group[] = [];
  const steer: Group[] = [];
  WHEELS.forEach(([x, f], i) => {
    const hubGroup = new Group();
    hubGroup.position.set(x, -RIDE_HEIGHT + WHEEL_RADIUS, -f);
    root.add(hubGroup);
    const pivot = new Group();
    hubGroup.add(pivot);
    if (i < 2) steer.push(pivot);
    const wheel = add(tyreGeo, tyre, 0, 0, 0, pivot);
    add(capGeo, hub, 0, 0, 0, wheel);
    wheels.push(wheel);
    hubs.push(hubGroup);
  });

  return { root, steer: [steer[0]!, steer[1]!], wheels, hubs, wheelRadius: WHEEL_RADIUS };
}
