/**
 * Everything built: start/finish gantry, pit wall with timing screens,
 * pit garages, grandstands, lamp posts, the pier and beach shack, the
 * summit observatory and the rocket launch pad.
 *
 * All static parts merge into ONE vertex-coloured mesh. Everything that
 * lights up at night (bulbs, windows, start lights) merges into ONE "glow"
 * mesh whose brightness the day/night cycle drives. The timing screens are
 * one textured mesh. The rocket is its own mesh so Phase 4 can launch it.
 *
 * Positions come from places.ts / layout.ts, which the physics colliders use too.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import { mulberry32 } from '../utils/noise.ts';
import { MeshBuilder, T } from './geo.ts';
import { frameAt, getLayout, PIER_DECK, trackFrame } from './layout.ts';
import { GRANDSTAND_BAY, GRANDSTAND_DEPTH, GRANDSTANDS, PIT } from './places.ts';
import { heightAt } from './terrain.ts';
import { KERB_WIDTH, PLANET_RADIUS, TRACK_HALF_WIDTH, TRACK_RADIUS, trackPoint } from './track.ts';

const W = TRACK_HALF_WIDTH;
const I = new Matrix4();

// Livery: warm orange + cream + teal, all original.
const C = {
  orange: '#ff7a3d',
  cream: '#f4ead8',
  teal: '#2ec4b6',
  slate: '#3a4152',
  dark: '#23262f',
  steel: '#c9cfd8',
  concrete: '#d6d0c4',
  wood: '#a4774c',
  woodDark: '#7e5a39',
  straw: '#e0bf6e',
};

export interface Structures {
  group: Group;
  /** Night glow: 0 = day (bulbs off-white), 1 = night (bright, blooms). */
  setGlow(n: number): void;
  rocket: Group;
  update(time: number): void;
}

/** u step that moves `dist` world units along the offset line at lateral s. */
function stepU(u: number, s: number, dist: number): number {
  const a = trackPoint(u, s, 0), b = trackPoint(u + 0.001, s, 0);
  return u + (dist / a.distanceTo(b)) * 0.001;
}

export function createStructures(): Structures {
  const layout = getLayout();
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  const group = new Group();
  group.name = 'structures';

  buildGantry(solid, glow);
  const screenGeo = buildPitWall(solid);
  buildGarages(solid, glow);
  buildGrandstands(solid, glow);
  buildLamps(solid, glow, layout.lamps);
  buildPier(solid, glow, layout.pier.start, layout.pier.end);
  buildShack(solid, glow, layout.shack);
  buildObservatory(solid, glow, layout.observatory);
  const rocket = buildLaunchPad(solid, glow, layout.launchPad);

  const solidMesh = new Mesh(solid.build(), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0.05 }));
  solidMesh.castShadow = true;
  solidMesh.receiveShadow = true;
  solidMesh.name = 'structures-solid';

  const glowMat = new MeshBasicMaterial({ vertexColors: true });
  const glowMesh = new Mesh(glow.build(), glowMat);
  glowMesh.name = 'structures-glow';

  const screenMat = new MeshBasicMaterial({ map: timingScreenTexture(), color: new Color(1.1, 1.1, 1.1) });
  const screens = new Mesh(screenGeo, screenMat);
  screens.name = 'timing-screens';

  const pools = createLightPools(layout.lamps.map((l) => l.pos.clone().addScaledVector(l.toTrack, 2.6)));

  group.add(solidMesh, glowMesh, screens, pools.mesh, rocket);

  const dayGlow = new Color(0.85, 0.82, 0.78);
  const nightGlow = new Color(3.2, 3.0, 2.7);
  return {
    group,
    rocket,
    setGlow(n: number) {
      glowMat.color.copy(dayGlow).lerp(nightGlow, n);
      screenMat.color.setScalar(1.1 + n * 0.6);
      pools.material.uniforms.uIntensity!.value = n;
      pools.mesh.visible = n > 0.01;
    },
    update(time: number) {
      pools.material.uniforms.uTime!.value = time;
    },
  };
}

// ---- start / finish gantry ------------------------------------------------------------

function buildGantry(solid: MeshBuilder, glow: MeshBuilder): void {
  const f = trackFrame(0.004, 0);
  const span = W + KERB_WIDTH + 1.2; // legs at local z = ±span
  const H = 5.6;
  for (const z of [-span, span]) {
    // Truss leg: 4 posts + zig-zag braces on two faces.
    for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]] as const) {
      solid.add(new BoxGeometry(0.14, H, 0.14), C.cream, f, T(dx, H / 2, z + dz));
    }
    for (let k = 0; k < 5; k++) {
      const y = 0.6 + k * 1.0;
      solid.add(new BoxGeometry(0.08, 1.2, 0.08), C.cream, f, T(-0.35, y + 0.5, z, k % 2 ? 0.6 : -0.6));
      solid.add(new BoxGeometry(0.08, 1.2, 0.08), C.cream, f, T(0.35, y + 0.5, z, k % 2 ? -0.6 : 0.6));
    }
    solid.add(new BoxGeometry(1.1, 0.25, 1.1), C.dark, f, T(0, 0.12, z));
    // Flag on top.
    solid.add(new CylinderGeometry(0.04, 0.04, 1.6, 5), C.steel, f, T(0, H + 1.6, z));
    solid.add(new BoxGeometry(0.06, 0.55, 0.85), z < 0 ? C.teal : C.orange, f, T(0, H + 2.1, z + (z < 0 ? -0.45 : 0.45)));
  }
  // Top beam truss.
  const len = span * 2 + 0.8;
  for (const [y, x] of [[H - 0.45, -0.35], [H - 0.45, 0.35], [H + 0.45, -0.35], [H + 0.45, 0.35]] as const) {
    solid.add(new BoxGeometry(0.14, 0.14, len), C.cream, f, T(x, y, 0));
  }
  for (let k = 0; k < 12; k++) {
    const z = -span + 0.5 + k * ((span * 2 - 1) / 11);
    solid.add(new BoxGeometry(0.08, 1.1, 0.08), C.cream, f, T(0.35, H, z, k % 2 ? 0.7 : -0.7));
  }
  // Banner facing the approaching cars (−X), with chevrons and a chequered strip.
  solid.add(new BoxGeometry(0.1, 1.25, span * 1.6), C.orange, f, T(-0.46, H, 0));
  for (let k = -4; k <= 4; k++) {
    const z = k * 1.05;
    solid.add(new BoxGeometry(0.06, 0.55, 0.16), C.cream, f, T(-0.52, H + 0.12, z - 0.12, 0.7));
    solid.add(new BoxGeometry(0.06, 0.55, 0.16), C.cream, f, T(-0.52, H - 0.12, z - 0.12, -0.7));
  }
  const squares = 24;
  for (let k = 0; k < squares; k++) {
    const z = -span * 0.8 + (k + 0.5) * ((span * 1.6) / squares);
    for (let r = 0; r < 2; r++) {
      solid.add(new BoxGeometry(0.06, 0.13, (span * 1.6) / squares), (k + r) % 2 ? C.dark : '#ffffff', f, T(-0.52, H + 0.75 + r * 0.13, z));
    }
  }
  // Five start-light pods under the beam.
  for (let k = 0; k < 5; k++) {
    const z = (k - 2) * 0.75;
    solid.add(new BoxGeometry(0.4, 0.9, 0.5), C.dark, f, T(-0.3, H - 1.05, z));
    for (const y of [H - 0.85, H - 1.25]) glow.add(new IcosahedronGeometry(0.15, 1), '#ff4a3a', f, T(-0.52, y, z));
  }
}

// ---- pit wall + timing screens -------------------------------------------------------------

function buildPitWall(solid: MeshBuilder): BufferGeometry {
  const seg = 3;
  let u = -PIT.wallUHalf;
  while (u < PIT.wallUHalf) {
    const u1 = Math.min(PIT.wallUHalf, stepU(u, PIT.wallS, seg));
    const len = trackPoint(u, PIT.wallS, 0).distanceTo(trackPoint(u1, PIT.wallS, 0));
    const f = trackFrame((u + u1) / 2, PIT.wallS);
    solid.add(new BoxGeometry(len + 0.05, 1.0, 0.5), C.concrete, f, T(0, 0.5, 0));
    solid.add(new BoxGeometry(len + 0.05, 0.12, 0.54), C.orange, f, T(0, 1.02, 0));
    u = u1;
  }
  // Screens face the track (local −Z), mounted on the wall.
  const uvParts: BufferGeometry[] = [];
  const screenU = [-0.11, 0, 0.11];
  screenU.forEach((su, i) => {
    const f = trackFrame(su, PIT.wallS);
    for (const x of [-1.2, 1.2]) solid.add(new BoxGeometry(0.16, 2.4, 0.16), C.dark, f, T(x, 2.1, 0.1));
    solid.add(new BoxGeometry(3.5, 2.05, 0.3), C.dark, f, T(0, 3.3, 0.12));
    solid.add(new BoxGeometry(3.5, 0.12, 0.34), C.teal, f, T(0, 4.36, 0.12));
    // Each screen shows a third of the texture (different "pages").
    const plane = new PlaneGeometry(3.25, 1.8);
    plane.rotateY(Math.PI);
    const uv = plane.getAttribute('uv') as BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 3);
    plane.applyMatrix4(T(0, 3.3, -0.04));
    plane.applyMatrix4(f);
    uvParts.push(plane);
  });
  return mergeUV(uvParts);
}

function mergeUV(parts: BufferGeometry[]): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const p of parts) {
    const pa = p.getAttribute('position'), ua = p.getAttribute('uv');
    for (let i = 0; i < pa.count; i++) {
      pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      uv.push(ua.getX(i), ua.getY(i));
    }
    const index = p.getIndex()!;
    for (let i = 0; i < index.count; i++) idx.push(index.getX(i) + base);
    base += pa.count;
    p.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/** A generic, name-free timing board: positions, sector colour blocks and gaps. */
function timingScreenTexture(): CanvasTexture {
  const w = 1536, h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const rand = mulberry32(9);
  const sector = ['#b57bff', '#4fd18b', '#ffd34d'];
  for (let page = 0; page < 3; page++) {
    const x0 = page * 512;
    g.fillStyle = '#10142a';
    g.fillRect(x0, 0, 512, h);
    g.fillStyle = C.orange;
    g.fillRect(x0, 0, 512, 34);
    g.fillStyle = '#10142a';
    g.font = 'bold 22px ui-monospace, monospace';
    g.fillText(['LIVE TIMING', 'SECTORS', 'LAP CHART'][page]!, x0 + 16, 25);
    for (let r = 0; r < 6; r++) {
      const y = 44 + r * 34;
      g.fillStyle = r % 2 ? '#161b38' : '#1b2144';
      g.fillRect(x0 + 8, y, 496, 30);
      g.fillStyle = '#fff7ec';
      g.font = 'bold 20px ui-monospace, monospace';
      g.fillText(String(r + 1).padStart(2, '0'), x0 + 16, y + 22);
      for (let s = 0; s < 3; s++) {
        g.fillStyle = sector[Math.floor(rand() * 3)]!;
        g.fillRect(x0 + 70 + s * 74, y + 6, 66, 18);
      }
      g.fillStyle = '#fff7ec';
      g.fillText(`+${(r * 0.4 + rand() * 0.3).toFixed(3)}`, x0 + 310, y + 22);
      g.fillStyle = C.teal;
      g.fillRect(x0 + 420, y + 8, 20 + rand() * 60, 14);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---- garages ------------------------------------------------------------------------------------

function buildGarages(solid: MeshBuilder, glow: MeshBuilder): void {
  const bw = PIT.garageBayWidth, depth = PIT.garageDepth, H = 3.3;
  const sMid = PIT.garageS - depth / 2;
  let u: number = PIT.garageU0;
  const openBay = Math.floor(PIT.garageBays / 2);
  let firstF: Matrix4 | null = null;
  let lastF: Matrix4 | null = null;
  for (let i = 0; i < PIT.garageBays; i++) {
    const u1 = stepU(u, PIT.garageS, bw);
    const f = trackFrame((u + u1) / 2, sMid);
    firstF ??= f;
    lastF = f;
    u = u1;
    // Local: +Z away from the track, front (doors) at z = −depth/2.
    solid.add(new BoxGeometry(bw, 0.15, depth), '#a3a4a8', f, T(0, 0.07, 0));
    solid.add(new BoxGeometry(bw + 0.02, H, 0.3), C.cream, f, T(0, H / 2, depth / 2 - 0.15));
    solid.add(new BoxGeometry(0.3, H, depth), C.cream, f, T(-bw / 2, H / 2, 0));
    // Roof with an overhang over the pit lane, and a fascia stripe.
    solid.add(new BoxGeometry(bw + 0.04, 0.35, depth + 1.8), C.slate, f, T(0, H + 0.17, -0.9));
    solid.add(new BoxGeometry(bw + 0.04, 0.42, 0.12), i % 2 ? C.teal : C.orange, f, T(0, H + 0.1, -depth / 2 - 1.8));
    solid.add(new BoxGeometry(bw, 0.6, 0.3), C.cream, f, T(0, H - 0.3, -depth / 2 + 0.15));
    // Under-canopy light strip.
    glow.add(new BoxGeometry(bw * 0.7, 0.06, 0.18), '#fff1d6', f, T(0, H - 0.02, -depth / 2 - 1.2));
    if (i === openBay) {
      // Open bay: a peek inside (workbench, tyre stacks, tool chest, lamp).
      solid.add(new BoxGeometry(bw - 0.4, H - 0.2, 0.1), '#d9cdb8', f, T(0, H / 2, depth / 2 - 0.35));
      solid.add(new BoxGeometry(1.6, 0.9, 0.7), C.woodDark, f, T(-0.6, 0.6, depth / 2 - 0.8));
      solid.add(new BoxGeometry(0.7, 1.1, 0.5), '#d8453b', f, T(1.2, 0.7, depth / 2 - 0.7));
      for (let t = 0; t < 4; t++) {
        solid.add(new TorusGeometry(0.32, 0.14, 6, 10), C.dark, f, T(-1.2, 0.25 + t * 0.28, 0.6, Math.PI / 2));
      }
      glow.add(new BoxGeometry(1.4, 0.08, 0.3), '#fff1d6', f, T(0, H - 0.4, 0));
    } else {
      // Roller shutter with grooves.
      solid.add(new BoxGeometry(bw - 0.3, H - 0.6, 0.12), C.steel, f, T(0, (H - 0.6) / 2 + 0.1, -depth / 2 + 0.32));
      for (let g = 0; g < 7; g++) {
        solid.add(new BoxGeometry(bw - 0.35, 0.05, 0.14), '#aab1bd', f, T(0, 0.35 + g * 0.36, -depth / 2 + 0.3));
      }
    }
  }
  if (lastF) solid.add(new BoxGeometry(0.3, H, depth), C.cream, lastF, T(bw / 2, H / 2, 0));
  // Floodlight masts at both ends.
  for (const [f, x] of [[firstF!, -bw / 2 - 0.8], [lastF!, bw / 2 + 0.8]] as const) {
    solid.add(new CylinderGeometry(0.12, 0.16, 8, 6), C.steel, f, T(x, 4, depth / 2 - 1));
    solid.add(new BoxGeometry(1.4, 0.7, 0.4), C.dark, f, T(x, 8.1, depth / 2 - 1.2, 0.5));
    glow.add(new BoxGeometry(1.2, 0.5, 0.06), '#fff6e0', f, T(x, 8.05, depth / 2 - 1.42, 0.5));
  }
}

// ---- grandstands ------------------------------------------------------------------------------------

function buildGrandstands(solid: MeshBuilder, glow: MeshBuilder): void {
  const seatColors = [C.orange, C.teal, C.cream, '#ffd36b'];
  const rand = mulberry32(77);
  for (const g of GRANDSTANDS) {
    let u: number = g.u;
    const sMid = g.s + GRANDSTAND_DEPTH / 2;
    for (let b = 0; b < g.bays; b++) {
      const u1 = stepU(u, g.s, GRANDSTAND_BAY);
      // Track is towards local +Z (this side is left of travel); rows rise towards −Z.
      const f = trackFrame((u + u1) / 2, sMid);
      u = u1;
      const bw = GRANDSTAND_BAY + 0.02;
      const rows = 5;
      for (let r = 0; r < rows; r++) {
        const z = GRANDSTAND_DEPTH / 2 - 0.7 - r * 1.25;
        const y = 0.5 + r * 0.7;
        solid.add(new BoxGeometry(bw, y, 1.3), C.concrete, f, T(0, y / 2, z));
        // A row of seats: coloured blocks (they read as a crowd from the track).
        for (let k = 0; k < 6; k++) {
          const x = -bw / 2 + 0.3 + k * ((bw - 0.6) / 5);
          solid.add(new BoxGeometry(0.42, 0.4, 0.4), seatColors[Math.floor(rand() * 4)]!, f, T(x, y + 0.2, z - 0.25));
        }
      }
      // Back wall, roof posts and a sloped roof.
      solid.add(new BoxGeometry(bw, 5.2, 0.25), C.slate, f, T(0, 2.6, -GRANDSTAND_DEPTH / 2 + 0.1));
      solid.add(new BoxGeometry(0.2, 6.4, 0.2), C.steel, f, T(-bw / 2 + 0.1, 3.2, -GRANDSTAND_DEPTH / 2 + 0.3));
      solid.add(new BoxGeometry(bw + 0.05, 0.22, GRANDSTAND_DEPTH + 0.6), C.cream, f, T(0, 6.2, 0.1, 0.16));
      solid.add(new BoxGeometry(bw + 0.05, 0.3, 0.1), b % 2 ? C.orange : C.teal, f, T(0, 5.65, GRANDSTAND_DEPTH / 2 + 0.38, 0.16));
      glow.add(new BoxGeometry(bw * 0.6, 0.05, 0.14), '#fff1d6', f, T(0, 5.95, 1.5, 0.16));
    }
  }
}

// ---- lamp posts + light pools -------------------------------------------------------------------------

function buildLamps(solid: MeshBuilder, glow: MeshBuilder, lamps: { pos: Vector3; up: Vector3; toTrack: Vector3 }[]): void {
  for (const l of lamps) {
    // Local +X points at the track.
    const f = frameAt(l.pos, l.up, l.toTrack);
    solid.add(new CylinderGeometry(0.09, 0.14, 5.6, 6), C.slate, f, T(0, 2.8, 0));
    solid.add(new BoxGeometry(1.7, 0.12, 0.12), C.slate, f, T(0.8, 5.5, 0));
    solid.add(new BoxGeometry(0.7, 0.2, 0.36), C.dark, f, T(1.55, 5.42, 0));
    glow.add(new BoxGeometry(0.55, 0.06, 0.26), '#ffe7b8', f, T(1.55, 5.3, 0));
  }
}

function createLightPools(centres: Vector3[]): { mesh: Mesh; material: ShaderMaterial } {
  const pos: number[] = [], uv: number[] = [];
  const R = 5.5, N = 6;
  const x = new Vector3(), z = new Vector3(), p = new Vector3();
  for (const c of centres) {
    const up = c.clone().normalize();
    x.set(1, 0, 0);
    if (Math.abs(up.x) > 0.9) x.set(0, 0, 1);
    x.addScaledVector(up, -x.dot(up)).normalize();
    z.crossVectors(x, up);
    const pt = (i: number, j: number): number[] => {
      const a = (i / N) * 2 - 1, b = (j / N) * 2 - 1;
      p.copy(c).addScaledVector(x, a * R).addScaledVector(z, b * R).setLength(TRACK_RADIUS + 0.09);
      return [p.x, p.y, p.z, a, b];
    };
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j), pt(i + 1, j + 1), pt(i, j + 1)];
        for (const v of q) {
          pos.push(v[0]!, v[1]!, v[2]!);
          uv.push(v[3]!, v[4]!);
        }
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uIntensity: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv);
        float a = (1.0 - smoothstep(0.0, 1.0, d)) * uIntensity;
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a * 0.55, 1.0);
      }
    `,
  });
  const mesh = new Mesh(geo, material);
  mesh.name = 'light-pools';
  mesh.renderOrder = 2;
  mesh.visible = false;
  return { mesh, material };
}

// ---- pier + beach shack --------------------------------------------------------------------------------

function buildPier(solid: MeshBuilder, glow: MeshBuilder, start: Vector3, end: Vector3): void {
  const len = start.distanceTo(end);
  const dir = end.clone().sub(start).normalize();
  const plank = 0.42;
  const n = Math.floor(len / plank);
  for (let k = 0; k < n; k++) {
    const p = start.clone().lerp(end, (k + 0.5) / n);
    const up = p.clone().normalize();
    p.setLength(PLANET_RADIUS + PIER_DECK);
    const f = frameAt(p, up, dir);
    solid.add(new BoxGeometry(plank - 0.05, 0.14, 2.3), k % 3 ? C.wood : '#b4875a', f, T(0, 0, 0));
    if (k % 5 === 0 || k === n - 1) {
      // Pilings down to the lagoon floor, with rope posts above the deck.
      const floor = heightAt(up) - PIER_DECK;
      const hgt = Math.max(0.6, -floor + 0.3);
      for (const z of [-1.1, 1.1]) {
        solid.add(new CylinderGeometry(0.12, 0.14, hgt, 6), C.woodDark, f, T(0, -hgt / 2, z));
        solid.add(new CylinderGeometry(0.1, 0.1, 0.8, 6), C.woodDark, f, T(0, 0.4, z));
      }
    }
  }
  // Lantern at the end of the pier.
  const tip = end.clone();
  const f = frameAt(tip, tip.clone().normalize(), dir);
  solid.add(new CylinderGeometry(0.07, 0.07, 1.8, 5), C.woodDark, f, T(-0.1, 0.9, 1.0));
  solid.add(new BoxGeometry(0.4, 0.45, 0.4), C.dark, f, T(-0.1, 1.95, 1.0));
  glow.add(new BoxGeometry(0.3, 0.32, 0.3), '#ffcf7a', f, T(-0.1, 1.95, 1.0));
}

function buildShack(solid: MeshBuilder, glow: MeshBuilder, shack: { pos: Vector3; up: Vector3; facing: Vector3 }): void {
  // Local +X faces the water.
  const f = frameAt(shack.pos, shack.up, shack.facing);
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as const) {
    solid.add(new CylinderGeometry(0.12, 0.14, 1.0, 6), C.woodDark, f, T(x, 0.5, z));
  }
  solid.add(new BoxGeometry(3.8, 0.2, 3.8), C.wood, f, T(0, 1.05, 0));
  solid.add(new BoxGeometry(0.15, 2.2, 3.4), '#c79a63', f, T(-1.6, 2.2, 0));
  solid.add(new BoxGeometry(3.2, 2.2, 0.15), '#c79a63', f, T(0, 2.2, -1.6));
  solid.add(new BoxGeometry(3.2, 2.2, 0.15), '#c79a63', f, T(0, 2.2, 1.6));
  // Serving counter on the water side.
  solid.add(new BoxGeometry(0.5, 1.0, 3.2), C.woodDark, f, T(1.5, 1.65, 0));
  solid.add(new BoxGeometry(0.7, 0.08, 3.4), C.cream, f, T(1.55, 2.2, 0));
  // Thatched roof: a 4-sided cone, plus an awning over the counter.
  solid.add(new ConeGeometry(3.4, 1.8, 4), C.straw, f, T(0, 4.15, 0, 0, Math.PI / 4));
  solid.add(new BoxGeometry(1.6, 0.1, 3.8), C.orange, f, T(2.2, 3.05, 0, 0, 0, -0.35));
  // A surfboard leaning on the wall, and a sign board.
  solid.add(new BoxGeometry(0.12, 2.3, 0.6), C.teal, f, T(-1.85, 1.9, 0.9, 0.12));
  solid.add(new BoxGeometry(0.1, 0.5, 1.8), C.cream, f, T(1.75, 3.55, 0, 0, 0, -0.35));
  // String lights along the eaves.
  for (let k = 0; k < 9; k++) {
    const z = -1.7 + k * 0.425;
    glow.add(new IcosahedronGeometry(0.08, 0), k % 3 === 0 ? '#ffd36b' : k % 3 === 1 ? '#ff9a6b' : '#8fe6d8', f, T(2.0, 3.15 - Math.sin((k / 8) * Math.PI) * 0.18, z));
  }
}

// ---- observatory ---------------------------------------------------------------------------------------------

function buildObservatory(solid: MeshBuilder, glow: MeshBuilder, obs: { pos: Vector3; up: Vector3 }): void {
  const fwd = new Vector3(0, 0, 1).addScaledVector(obs.up, -obs.up.z);
  const f = frameAt(obs.pos, obs.up, fwd);
  solid.add(new CylinderGeometry(4.2, 4.4, 0.4, 16), C.concrete, f, T(0, 0.2, 0));
  solid.add(new CylinderGeometry(2.8, 3.0, 2.6, 14), C.cream, f, T(0, 1.7, 0));
  solid.add(new CylinderGeometry(3.05, 3.05, 0.25, 14), C.orange, f, T(0, 3.05, 0));
  // Dome (upper hemisphere) with a dark observing slit and the telescope poking out.
  solid.add(new SphereGeometry(2.9, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), '#e9edf3', f, T(0, 3.1, 0));
  solid.add(new BoxGeometry(0.9, 0.2, 3.0), C.dark, f, T(0, 5.0, 1.1, -0.55));
  solid.add(new CylinderGeometry(0.32, 0.4, 3.2, 8), C.slate, f, T(0, 5.1, 1.6, 0.9));
  // Door, railing ring and windows that glow at night.
  solid.add(new BoxGeometry(1.0, 1.7, 0.2), C.woodDark, f, T(0, 1.25, -2.95));
  solid.add(new TorusGeometry(3.9, 0.05, 4, 24), C.steel, f, T(0, 1.2, 0, Math.PI / 2));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    solid.add(new CylinderGeometry(0.04, 0.04, 1.0, 4), C.steel, f, T(Math.cos(a) * 3.9, 0.7, Math.sin(a) * 3.9));
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.6;
    glow.add(new BoxGeometry(0.5, 0.6, 0.12), '#ffd89a', f, T(Math.cos(a) * 2.95, 2.0, Math.sin(a) * 2.95, 0, -a + Math.PI / 2));
  }
  glow.add(new IcosahedronGeometry(0.18, 1), '#ff5a4a', f, T(0, 6.05, 0)); // beacon
  glow.add(new BoxGeometry(0.6, 0.05, 2.6), '#9fd0ff', f, T(0, 4.98, 1.1, -0.55)); // slit glow
}

// ---- launch pad + rocket -------------------------------------------------------------------------------

function buildLaunchPad(solid: MeshBuilder, glow: MeshBuilder, pad: { pos: Vector3; up: Vector3 }): Group {
  const fwd = new Vector3(1, 0, 0).addScaledVector(pad.up, -pad.up.x);
  const f = frameAt(pad.pos, pad.up, fwd);
  solid.add(new CylinderGeometry(5.2, 5.6, 0.5, 20), '#bfb9ae', f, T(0, 0.1, 0));
  // Hazard ring.
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    solid.add(new BoxGeometry(0.9, 0.06, 0.4), k % 2 ? '#ffd34d' : C.dark, f, T(Math.cos(a) * 4.7, 0.37, Math.sin(a) * 4.7, 0, -a));
  }
  solid.add(new CylinderGeometry(1.5, 1.5, 0.5, 10), C.dark, f, T(0, 0.55, 0)); // flame trench
  // Service tower (lattice) with an arm to the rocket.
  const tx = 3.0, H = 11;
  for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
    solid.add(new BoxGeometry(0.16, H, 0.16), '#d9583b', f, T(tx + dx, H / 2, dz));
  }
  for (let k = 0; k < 10; k++) {
    solid.add(new BoxGeometry(0.08, 1.4, 0.08), '#d9583b', f, T(tx + 0.5, 0.8 + k * 1.05, 0, k % 2 ? 0.75 : -0.75));
    solid.add(new BoxGeometry(0.08, 1.4, 0.08), '#d9583b', f, T(tx - 0.5, 0.8 + k * 1.05, 0, k % 2 ? -0.75 : 0.75));
  }
  solid.add(new BoxGeometry(2.0, 0.2, 0.5), '#d9583b', f, T(tx - 1.2, 7.5, 0));
  glow.add(new IcosahedronGeometry(0.16, 1), '#ff5a4a', f, T(tx, H + 0.2, 0));

  // The rocket: separate group so it can launch (Phase 4).
  const rb = new MeshBuilder();
  rb.add(new CylinderGeometry(0.85, 0.95, 6, 12), '#f7f4ee', I, T(0, 3.8, 0));
  rb.add(new ConeGeometry(0.85, 2.2, 12), C.orange, I, T(0, 7.9, 0));
  rb.add(new CylinderGeometry(0.87, 0.87, 0.35, 12), C.orange, I, T(0, 5.4, 0));
  rb.add(new CylinderGeometry(0.6, 0.85, 0.8, 10), C.dark, I, T(0, 0.6, 0));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    rb.add(new BoxGeometry(0.12, 1.6, 1.0), C.orange, I, T(Math.cos(a) * 0.95, 1.6, Math.sin(a) * 0.95, 0, -a, 0.0));
  }
  rb.add(new CylinderGeometry(0.3, 0.3, 0.1, 10), '#9fd0ff', I, T(0, 5.9, 0.86, Math.PI / 2));
  const rocketMesh = new Mesh(rb.build(), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.1 }));
  rocketMesh.castShadow = true;
  rocketMesh.receiveShadow = true;
  const rocket = new Group();
  rocket.name = 'rocket';
  rocket.add(rocketMesh);
  rocket.matrixAutoUpdate = false;
  rocket.matrix.copy(f);
  return rocket;
}
