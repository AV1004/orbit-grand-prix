/**
 * Zones: glowing rings on the ground that open the portfolio panels, plus
 * the project moons.
 *
 *   Pit garage   → About          Pit wall      → Experience
 *   Grandstand gap (under the moons) → Projects
 *   Observatory  → Skills         Beach shack   → My Shelf
 *   Launch pad   → Contact
 *
 * Each ring follows the terrain, pulses softly and has a faint light beam so
 * you can spot it from a distance. Landmark rings circle the building (the
 * building's collider keeps the car outside, so the trigger radius is the
 * ring radius plus a margin).
 *
 * Moons: one per featured project, on tilted orbits outside the planet.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector3,
} from 'three';
import { featuredProjects, type SectionId } from '../ui/sections.ts';
import type { Project } from '../content/portfolio.ts';
import { getLayout } from './layout.ts';
import { PIT } from './places.ts';
import { radiusAt } from './terrain.ts';
import { PLANET_RADIUS, TRACK_HALF_WIDTH, trackPoint } from './track.ts';

export interface Zone {
  id: SectionId;
  /** Ground centre of the ring (world). */
  center: Vector3;
  up: Vector3;
  radius: number;
  /** The car opens the panel when it is within this distance of the centre. */
  trigger: number;
  color: Color;
  /** Where the floating label sits (world). */
  labelAt: Vector3;
  /** Camera fly-to: eye and look-at (world). */
  eye: Vector3;
  look: Vector3;
}

export interface Moon {
  project: Project;
  mesh: Mesh;
  /** Orbit: radius, tilt axis, angular speed, phase. */
  orbit: { r: number; axis: Vector3; start: Vector3; speed: number; phase: number };
  pos: Vector3;
}

const W = TRACK_HALF_WIDTH;
const _t = new Vector3();

/** Tangent unit vector at `up` pointing towards `towards`. */
function tangentTo(up: Vector3, towards: Vector3): Vector3 {
  const t = towards.clone().addScaledVector(up, -towards.dot(up));
  if (t.lengthSq() < 1e-6) t.set(1, 0, 0).addScaledVector(up, -up.x);
  return t.normalize();
}

function view(center: Vector3, up: Vector3, dir: Vector3, back: number, height: number, lookUp = 1.5) {
  return {
    eye: center.clone().addScaledVector(dir, back).addScaledVector(up, height),
    look: center.clone().addScaledVector(up, lookUp),
  };
}

export function zoneDefs(): Zone[] {
  const L = getLayout();
  const zones: Zone[] = [];
  const add = (id: SectionId, center: Vector3, radius: number, trigger: number, color: string, labelH: number, v: { eye: Vector3; look: Vector3 }) => {
    const up = center.clone().normalize();
    zones.push({ id, center, up, radius, trigger, color: new Color(color), labelAt: center.clone().addScaledVector(up, labelH), ...v });
  };

  // Pit garage (About): in the pit lane in front of the open middle bay.
  const uGarage = 0.012;
  const garage = trackPoint(uGarage, PIT.sOuter + 1.6, 0.05);
  const gUp = garage.clone().normalize();
  const toTrack = tangentTo(gUp, trackPoint(uGarage, 0, 0).sub(garage));
  add('about', garage, 2.2, 2.6, '#ffb45e', 3.2, view(garage, gUp, toTrack, 16, 5.5));

  // Pit wall (Experience): beside the first timing screen.
  const wall = trackPoint(-0.11, PIT.sInner - 1.3, 0.05);
  const wUp = wall.clone().normalize();
  const towardWall = tangentTo(wUp, trackPoint(-0.11, PIT.wallS, 0).sub(wall));
  add('experience', wall, 2.0, 2.4, '#ffe066', 4.6, {
    eye: trackPoint(-0.11, PIT.wallS, 0).addScaledVector(towardWall, 10).addScaledVector(wUp, 4),
    look: trackPoint(-0.11, PIT.wallS, 3.2),
  });

  // Projects: the gap between the two grandstands, under the moons.
  const proj = trackPoint(0.06, W + 5.5, 0);
  const pDir = proj.clone().normalize();
  proj.copy(pDir).multiplyScalar(radiusAt(pDir) + 0.05);
  add('projects', proj, 2.6, 3.0, '#9f8cff', 3.4, view(proj, pDir, tangentTo(pDir, trackPoint(0.06, 0, 0).sub(proj)), 14, 9, 8));

  // Observatory (Skills): ring around the building on the summit.
  const obs = L.observatory.pos.clone();
  const oUp = L.observatory.up.clone();
  add('skills', obs.clone().addScaledVector(oUp, 0.25), 5.4, 6.4, '#7fd8ff', 7.5, view(obs, oUp, tangentTo(oUp, new Vector3(0, 0, 1)), 18, 8, 3));

  // Beach shack (My Shelf): ring around the shack.
  const shack = L.shack.pos.clone();
  add('shelf', shack.clone().addScaledVector(L.shack.up, 0.12), 4.0, 5.0, '#ff8fb1', 5, view(shack, L.shack.up, L.shack.facing, 13, 4.5, 1.8));

  // Launch pad (Contact).
  const pad = L.launchPad.pos.clone();
  const padUp = L.launchPad.up.clone();
  add('contact', pad.clone().addScaledVector(padUp, 0.1), 5.0, 6.0, '#ff7a3d', 12, view(pad, padUp, tangentTo(padUp, new Vector3(0, 1, 0)), 26, 9, 6));

  return zones;
}

/** A ring draped on the terrain, as a triangle strip. */
function ringGeometry(z: Zone, segments = 72, width = 0.55): BufferGeometry {
  const a = tangentTo(z.up, new Vector3(1, 0.3, 0.2));
  const b = new Vector3().crossVectors(z.up, a);
  const pos: number[] = [], edge: number[] = [], idx: number[] = [];
  const base = z.center.length();
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    for (const [r, e] of [[z.radius - width, 0], [z.radius + width, 1]] as const) {
      _t.copy(z.center).addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).normalize();
      // Follow the ground, but never sink below the zone's own base (pit lane, pads).
      const h = Math.max(radiusAt(_t), base - 0.05) + 0.12;
      pos.push(_t.x * h, _t.y * h, _t.z * h);
      edge.push(e);
    }
    if (i < segments) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  g.setIndex(idx);
  return g;
}

const ringMaterial = (color: Color) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
  uniforms: { uColor: { value: color }, uTime: { value: 0 }, uGlow: { value: 1 }, uActive: { value: 0 } },
  vertexShader: /* glsl */ `
    attribute float edge;
    varying float vEdge;
    void main() {
      vEdge = edge;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uTime, uGlow, uActive;
    varying float vEdge;
    void main() {
      float band = 1.0 - abs(vEdge * 2.0 - 1.0);
      float pulse = 0.75 + 0.25 * sin(uTime * 2.4);
      float a = pow(band, 1.6) * pulse * (0.9 + uActive * 0.8) * uGlow;
      gl_FragColor = vec4(uColor * a, 1.0);
    }`,
});

const beamMaterial = (color: Color) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
  uniforms: { uColor: { value: color }, uGlow: { value: 1 } },
  vertexShader: /* glsl */ `
    varying float vH;
    void main() {
      vH = uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uGlow;
    varying float vH;
    void main() {
      float a = pow(1.0 - vH, 2.2) * 0.22 * uGlow;
      gl_FragColor = vec4(uColor * a, 1.0);
    }`,
});

export interface Zones {
  group: Group;
  zones: Zone[];
  moons: Moon[];
  update(time: number, active: SectionId | null): void;
  setNight(n: number): void;
}

const MOON_COLORS = ['#d9c7a7', '#b7c4d9', '#d7a98f', '#a9d1c2', '#c8b6e2', '#e3d38f', '#9fb7a0', '#e0b3c0'];

export function createZones(): Zones {
  const group = new Group();
  group.name = 'zones';
  const zones = zoneDefs();
  const rings: ShaderMaterial[] = [];
  const beams: ShaderMaterial[] = [];

  for (const z of zones) {
    const rm = ringMaterial(z.color);
    const ring = new Mesh(ringGeometry(z), rm);
    ring.renderOrder = 2;
    ring.name = `zone-${z.id}`;
    group.add(ring);
    rings.push(rm);

    const bm = beamMaterial(z.color);
    const h = 14;
    const beam = new Mesh(new CylinderGeometry(z.radius, z.radius, h, 40, 1, true), bm);
    // Cylinder is along +Y: orient it along the zone's up.
    const m = new Matrix4().makeBasis(
      tangentTo(z.up, new Vector3(1, 0, 0)),
      z.up,
      new Vector3().crossVectors(tangentTo(z.up, new Vector3(1, 0, 0)), z.up),
    ).setPosition(z.center.clone().addScaledVector(z.up, h / 2));
    beam.applyMatrix4(m);
    beam.renderOrder = 2;
    group.add(beam);
    beams.push(bm);
  }

  // Moons: one per featured project.
  const moons: Moon[] = featuredProjects().map((project, i, all) => {
    const geo = new IcosahedronGeometry(2.2 + (i % 3) * 0.6, 2);
    const mat = new MeshStandardMaterial({ color: MOON_COLORS[i % MOON_COLORS.length], roughness: 0.95, flatShading: true });
    // Craters: darken a few random vertex patches via vertex colours.
    const pos = geo.getAttribute('position') as BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const craters = [0, 1, 2, 3].map((k) => new Vector3(Math.sin(i * 3.1 + k * 1.7), Math.cos(i * 1.3 + k * 2.3), Math.sin(i * 0.7 + k)).normalize());
    for (let v = 0; v < pos.count; v++) {
      _t.fromBufferAttribute(pos, v).normalize();
      let c = 1;
      for (const cr of craters) if (_t.dot(cr) > 0.93) c = 0.72;
      col.set([c, c, c], v * 3);
    }
    geo.setAttribute('color', new BufferAttribute(col, 3));
    mat.vertexColors = true;
    const mesh = new Mesh(geo, mat);
    mesh.name = `moon-${project.id}`;
    group.add(mesh);
    const tilt = (i / all.length) * Math.PI * 2;
    const axis = new Vector3(Math.sin(tilt) * 0.45, 1, Math.cos(tilt) * 0.45).normalize();
    const start = tangentTo(axis, new Vector3(Math.cos(tilt * 1.7), 0.2, Math.sin(tilt * 1.7)));
    return {
      project,
      mesh,
      orbit: { r: PLANET_RADIUS + 26 + (i % 4) * 7, axis, start, speed: 0.035 + (i % 3) * 0.01, phase: (i / all.length) * Math.PI * 2 },
      pos: new Vector3(),
    };
  });

  return {
    group,
    zones,
    moons,
    update(time, active) {
      zones.forEach((z, i) => {
        rings[i]!.uniforms.uTime!.value = time + i;
        rings[i]!.uniforms.uActive!.value = active === z.id ? 1 : 0;
      });
      for (const m of moons) {
        const o = m.orbit;
        m.pos.copy(o.start).applyAxisAngle(o.axis, o.phase + time * o.speed).multiplyScalar(o.r);
        m.mesh.position.copy(m.pos);
        m.mesh.rotation.y = time * 0.2;
      }
    },
    setNight(n) {
      for (const r of rings) r.uniforms.uGlow!.value = 1 + n * 0.8;
      for (const b of beams) b.uniforms.uGlow!.value = 1 + n * 1.5;
    },
  };
}
