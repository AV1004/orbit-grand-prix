/**
 * Everything built: start/finish gantry, pit wall with timing screens,
 * pit garages, grandstands, lamp posts, the pier and beach shack, the
 * summit observatory and the rocket launch pad.
 *
 * The models come from Blender (tools/blender/build_assets.py, baked
 * soft lighting). This file only decides WHERE each copy goes, using the
 * same frames and numbers (places.ts / layout.ts) as the physics colliders.
 * The Batcher merges all copies: one draw call per model, plus ONE "glow"
 * mesh for every bulb and window, whose brightness night mode drives.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mulberry32 } from '../utils/noise.ts';
import { Batcher, type Models } from './assets.ts';
import { T } from './geo.ts';
import { frameAt, getLayout, PIER_DECK, trackFrame } from './layout.ts';
import { GRANDSTAND_BAY, GRANDSTAND_DEPTH, GRANDSTANDS, PIT } from './places.ts';
import { PLANET_RADIUS, TRACK_RADIUS, trackPoint } from './track.ts';

const C = { orange: '#ff7a3d', teal: '#2ec4b6' };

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

export function createStructures(models: Models): Structures {
  const layout = getLayout();
  const b = new Batcher(models);
  const group = new Group();
  group.name = 'structures';

  // Start/finish gantry.
  b.add('gantry', trackFrame(0.004, 0));

  // Pit wall: 3-unit segments, the last one stretched to fit.
  let u: number = -PIT.wallUHalf;
  while (u < PIT.wallUHalf - 1e-4) {
    const u1 = Math.min(PIT.wallUHalf, stepU(u, PIT.wallS, 3));
    const len = trackPoint(u, PIT.wallS, 0).distanceTo(trackPoint(u1, PIT.wallS, 0));
    b.add('pitwall', trackFrame((u + u1) / 2, PIT.wallS).multiply(T(0, 0, 0, 0, 0, 0, (len + 0.04) / 3, 1, 1)));
    u = u1;
  }

  // Timing screens on the wall (the display faces are textured planes, below).
  const screenU = [-0.11, 0, 0.11];
  const planes: BufferGeometry[] = [];
  screenU.forEach((su, i) => {
    const f = trackFrame(su, PIT.wallS);
    b.add('screen', f);
    const plane = new PlaneGeometry(3.25, 1.8);
    plane.rotateY(Math.PI);
    const uv = plane.getAttribute('uv') as BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 3); // each screen shows its own page
    plane.applyMatrix4(T(0, 3.3, -0.06)).applyMatrix4(f);
    planes.push(plane);
  });

  // Garages: one module per bay, the middle one open; end caps with floodlights.
  const bw = PIT.garageBayWidth, sMid = PIT.garageS - PIT.garageDepth / 2;
  const open = Math.floor(PIT.garageBays / 2);
  u = PIT.garageU0;
  for (let i = 0; i < PIT.garageBays; i++) {
    const u1 = stepU(u, PIT.garageS, bw);
    const f = trackFrame((u + u1) / 2, sMid);
    b.add(i === open ? 'garage-open' : 'garage', f);
    if (i === 0) b.add('garage-cap', f.clone().multiply(T(-bw / 2, 0, 0, 0, Math.PI, 0)));
    if (i === PIT.garageBays - 1) b.add('garage-cap', f.clone().multiply(T(bw / 2, 0, 0)));
    u = u1;
  }

  // Grandstands.
  for (const g of GRANDSTANDS) {
    let gu: number = g.u;
    for (let k = 0; k < g.bays; k++) {
      const u1 = stepU(gu, g.s, GRANDSTAND_BAY);
      b.add('grandstand', trackFrame((gu + u1) / 2, g.s + GRANDSTAND_DEPTH / 2));
      gu = u1;
    }
  }

  // Lamp posts (+X towards the track).
  for (const l of layout.lamps) b.add('lamp', frameAt(l.pos, l.up, l.toTrack));

  // Pier: 2.1-unit sections from the beach out over the lagoon, then a lantern.
  const { start, end } = layout.pier;
  const dir = end.clone().sub(start).normalize();
  const sections = Math.max(1, Math.round(start.distanceTo(end) / 2.1));
  for (let k = 0; k < sections; k++) {
    const p = start.clone().lerp(end, (k + 0.5) / sections);
    const up = p.clone().normalize();
    b.add('pier', frameAt(p.setLength(PLANET_RADIUS + PIER_DECK), up, dir));
  }
  b.add('pier-end', frameAt(end, end.clone().normalize(), dir));

  // Beach shack, observatory, launch pad (+ the rocket as its own object).
  b.add('shack', frameAt(layout.shack.pos, layout.shack.up, layout.shack.facing));
  const obs = layout.observatory;
  b.add('observatory', frameAt(obs.pos, obs.up, new Vector3(0, 0, 1).addScaledVector(obs.up, -obs.up.z)));
  const pad = layout.launchPad;
  const padFrame = frameAt(pad.pos, pad.up, new Vector3(1, 0, 0).addScaledVector(pad.up, -pad.up.x));
  b.add('launchpad', padFrame, { skip: 'rocket' });
  const rocketPart = models.part('launchpad', 'rocket');
  const rocketMesh = new Mesh(rocketPart.geometry, rocketPart.material);
  rocketMesh.castShadow = rocketMesh.receiveShadow = true;
  const rocket = new Group();
  rocket.name = 'rocket';
  rocket.add(rocketMesh);
  rocket.matrixAutoUpdate = false;
  rocket.matrix.copy(padFrame);

  // ---- build -----------------------------------------------------------------------------------
  for (const m of b.buildSolids()) group.add(m);
  const glowMat = new MeshBasicMaterial({ vertexColors: true });
  const glowGeo = b.buildGlow();
  if (glowGeo) {
    const glowMesh = new Mesh(glowGeo, glowMat);
    glowMesh.name = 'glow';
    group.add(glowMesh);
  }
  const screenMat = new MeshBasicMaterial({ map: timingScreenTexture(), color: new Color(1.1, 1.1, 1.1) });
  const screens = new Mesh(mergeUV(planes), screenMat);
  screens.name = 'timing-screens';
  const pools = createLightPools(layout.lamps.map((l) => l.pos.clone().addScaledVector(l.toTrack, 2.6)));
  group.add(screens, pools.mesh, rocket);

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
