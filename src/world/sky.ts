/**
 * Space and sky around the planet.
 *
 *   - Sky dome: a gradient relative to the LOCAL up (warm horizon → deep
 *     violet zenith at golden hour, navy at night) that fades to open space
 *     as the camera climbs away from the planet. A soft nebula is baked into
 *     the dome's vertex colours from 3D noise (no per-pixel noise cost).
 *   - Stars: one Points draw call, twinkling, faint by day and full at night.
 *   - A distant ringed gas giant, a sun disc that sits exactly in the
 *     light's direction, a few orbiting satellites, and an atmosphere halo
 *     you only see from space.
 *
 * Dome, stars and sun are drawn "at infinity": the vertex shader puts them
 * around the camera and pins their depth to the far plane, so they never
 * clip and always sit behind real geometry.
 */
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Camera,
} from 'three';
import { createNoise3D, fbm, lerp, mulberry32, smoothstep } from '../utils/noise.ts';
import { MeshBuilder, T } from './geo.ts';
import { PLANET_RADIUS } from './track.ts';

/** Fixed world direction of the gas giant. */
const GIANT_DIR = new Vector3(-0.55, 0.42, -0.72).normalize();
const GIANT_DISTANCE = 1050;
const GIANT_RADIUS = 150;

const DAY = {
  horizon: new Color('#ffae6e'),
  zenith: new Color('#40397a'),
  glow: new Color('#ffcf8a'),
  sun: new Color(5.0, 3.6, 2.2),
};
const NIGHT = {
  horizon: new Color('#2b3768'),
  zenith: new Color('#0a0e28'),
  glow: new Color('#6f86d9'),
  sun: new Color(1.6, 1.8, 2.4), // the same disc reads as a pale moon at night
};
const SPACE = new Color('#090c20');

/** Shared GLSL: place a direction "at infinity" around the camera. */
const AT_INFINITY = /* glsl */ `
  vec4 atInfinity(vec3 dir, float dist) {
    vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + dir * dist, 1.0);
    p.z = p.w; // on the far plane
    return p;
  }
`;

export class Sky {
  readonly group = new Group();
  private readonly dome: ShaderMaterial;
  private readonly stars: ShaderMaterial;
  private readonly sun: ShaderMaterial;
  private readonly sunMesh: Mesh;
  private readonly giantMat: ShaderMaterial;
  private readonly ringMat: ShaderMaterial;
  private readonly halo: ShaderMaterial;
  private readonly satellites: InstancedMesh;
  private readonly orbits: { radius: number; axis: Vector3; start: Vector3; speed: number }[] = [];
  private night = 0;
  /** Current horizon colour (other systems tint water reflections with it). */
  readonly horizon = DAY.horizon.clone();

  constructor(pixelRatio: number, starCount = 2600) {
    this.group.name = 'sky';

    // ---- dome --------------------------------------------------------------------------
    const domeGeo = new IcosahedronGeometry(1, 22);
    const pos = domeGeo.getAttribute('position');
    const neb = new Float32Array(pos.count * 3);
    const n1 = createNoise3D(101), n2 = createNoise3D(202);
    const violet = new Color('#7d4fc9'), teal = new Color('#2d8fb5'), rose = new Color('#c45a8e'), c = new Color();
    const band = new Vector3(0.3, 0.85, -0.42).normalize(); // the nebula lies along a tilted "galactic" band
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const inBand = 1 - smoothstep(0.05, 0.55, Math.abs(v.dot(band)));
      const cloud = smoothstep(0.0, 0.7, fbm(n1, v.x * 2.4, v.y * 2.4, v.z * 2.4, 5) * 0.8 + 0.25) * inBand;
      const hue = fbm(n2, v.x * 1.7, v.y * 1.7, v.z * 1.7, 3);
      c.copy(violet).lerp(teal, smoothstep(-0.3, 0.4, hue)).lerp(rose, smoothstep(0.25, 0.6, -hue) * 0.6);
      c.multiplyScalar(cloud * 0.55).toArray(neb, i * 3);
    }
    domeGeo.setAttribute('nebula', new BufferAttribute(neb, 3));
    this.dome = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uUp: { value: new Vector3(0, 1, 0) },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uHorizon: { value: DAY.horizon.clone() },
        uZenith: { value: DAY.zenith.clone() },
        uGlow: { value: DAY.glow.clone() },
        uSpace: { value: SPACE.clone() },
        uAtmos: { value: 1 },
        uNebula: { value: 0.35 },
      },
      vertexShader: /* glsl */ `
        ${AT_INFINITY}
        attribute vec3 nebula;
        varying vec3 vDir;
        varying vec3 vNebula;
        void main() {
          vDir = normalize(position);
          vNebula = nebula;
          gl_Position = atInfinity(vDir, 1500.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uUp, uSunDir, uHorizon, uZenith, uGlow, uSpace;
        uniform float uAtmos, uNebula;
        varying vec3 vDir;
        varying vec3 vNebula;
        void main() {
          vec3 dir = normalize(vDir);
          float h = dot(dir, uUp);
          vec3 atm = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.8, h), 0.65));
          atm = mix(atm, uHorizon * 0.55, smoothstep(0.0, -0.4, h)); // below the horizon (mostly hidden by the planet)
          float s = max(dot(dir, uSunDir), 0.0);
          atm += uGlow * (pow(s, 6.0) * 0.32 + pow(s, 48.0) * 0.6) * (1.0 - smoothstep(0.2, 0.9, h) * 0.5);
          atm += vNebula * uNebula * smoothstep(0.15, 0.7, h) * 0.5;
          vec3 space = uSpace + vNebula * uNebula * 1.6;
          gl_FragColor = vec4(mix(space, atm, uAtmos), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const domeMesh = new Mesh(domeGeo, this.dome);
    domeMesh.frustumCulled = false;
    domeMesh.renderOrder = -10;
    domeMesh.name = 'sky-dome';
    this.group.add(domeMesh);

    // ---- stars ---------------------------------------------------------------------------------
    const rand = mulberry32(42);
    const sp = new Float32Array(starCount * 3), sc = new Float32Array(starCount * 3), ss = new Float32Array(starCount * 2);
    for (let i = 0; i < starCount; i++) {
      const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      sp.set([Math.cos(a) * r, z, Math.sin(a) * r], i * 3);
      c.setHSL(0.08 + rand() * 0.55, 0.45, 0.78 + rand() * 0.2).toArray(sc, i * 3);
      const bright = rand();
      ss.set([1.2 + bright * bright * 2.6, rand() * 6.28], i * 2);
    }
    const starGeo = new BufferGeometry();
    starGeo.setAttribute('position', new BufferAttribute(sp, 3));
    starGeo.setAttribute('color', new BufferAttribute(sc, 3));
    starGeo.setAttribute('sizePhase', new BufferAttribute(ss, 2));
    this.stars = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uUp: { value: new Vector3(0, 1, 0) },
        uDayFade: { value: 1 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: /* glsl */ `
        ${AT_INFINITY}
        attribute vec3 color;
        attribute vec2 sizePhase;
        uniform float uTime, uDayFade, uPixelRatio;
        uniform vec3 uUp;
        varying vec3 vColor;
        void main() {
          float h = dot(position, uUp);
          // By day only the brighter stars high in the sky show, faintly.
          float dayVis = (0.1 + 0.5 * smoothstep(0.25, 0.95, h)) * smoothstep(1.6, 3.4, sizePhase.x);
          float vis = mix(1.0, dayVis, uDayFade);
          float tw = 0.75 + 0.25 * sin(uTime * (1.3 + sizePhase.y * 0.4) + sizePhase.y * 10.0);
          vColor = color * vis * tw;
          gl_PointSize = sizePhase.x * uPixelRatio;
          gl_Position = atInfinity(position, 1400.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.15, 0.5, d);
          gl_FragColor = vec4(vColor * a, 1.0);
        }
      `,
    });
    const starPoints = new Points(starGeo, this.stars);
    starPoints.frustumCulled = false;
    starPoints.renderOrder = -9;
    starPoints.name = 'stars';
    this.group.add(starPoints);

    // ---- sun disc -----------------------------------------------------------------------------
    this.sun = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uColor: { value: DAY.sun.clone() }, uDir: { value: new Vector3(0, 1, 0) }, uCore: { value: 0.16 } },
      vertexShader: /* glsl */ `
        ${AT_INFINITY}
        uniform vec3 uDir;
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          // Billboard around the sun direction.
          vec3 right = normalize(cross(uDir, abs(uDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(right, uDir);
          vec3 dir = normalize(uDir + (right * position.x + up * position.y) * 0.22);
          gl_Position = atInfinity(dir, 1300.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uCore;
        varying vec2 vUv;
        void main() {
          float d = length(vUv);
          float core = 1.0 - smoothstep(uCore, uCore + 0.02, d);
          float halo = pow(max(1.0 - d, 0.0), 3.0) * 0.45;
          gl_FragColor = vec4(uColor * (core + halo), 1.0);
        }
      `,
    });
    this.sunMesh = new Mesh(new PlaneGeometry(2, 2), this.sun);
    this.sunMesh.frustumCulled = false;
    this.sunMesh.renderOrder = -8;
    this.sunMesh.name = 'sun-disc';
    this.group.add(this.sunMesh);

    // ---- gas giant + ring -------------------------------------------------------------------
    const giant = new Group();
    giant.position.copy(GIANT_DIR).multiplyScalar(GIANT_DISTANCE);
    giant.quaternion.setFromAxisAngle(new Vector3(0.3, 0, 1).normalize(), 0.45);
    giant.scale.setScalar(GIANT_RADIUS);
    giant.name = 'gas-giant';
    this.giantMat = new ShaderMaterial({
      uniforms: { uSunDir: { value: new Vector3(0, 1, 0) }, uTint: { value: DAY.horizon.clone() }, uAtmos: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vLocal = position;
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir, uTint;
        uniform float uAtmos;
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          float lat = vLocal.y;
          float lon = atan(vLocal.z, vLocal.x);
          float b = lat * 9.0 + sin(lon * 3.0 + lat * 14.0) * 0.18 + sin(lat * 31.0) * 0.12;
          vec3 c1 = vec3(0.95, 0.85, 0.69), c2 = vec3(0.91, 0.62, 0.45), c3 = vec3(0.74, 0.42, 0.33), c4 = vec3(0.70, 0.60, 0.80);
          float t = fract(b * 0.25) * 4.0;
          vec3 col = t < 1.0 ? mix(c1, c2, t) : t < 2.0 ? mix(c2, c3, t - 1.0) : t < 3.0 ? mix(c3, c4, t - 2.0) : mix(c4, c1, t - 3.0);
          vec3 n = normalize(vNormal);
          float diff = smoothstep(-0.25, 0.6, dot(n, uSunDir));
          vec3 view = normalize(cameraPosition - vWorldPos);
          float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
          col = col * (0.12 + 0.95 * diff) + vec3(1.0, 0.8, 0.6) * rim * 0.35 * diff;
          col = mix(col, uTint, 0.18 * uAtmos);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    giant.add(new Mesh(new SphereGeometry(1, 48, 32), this.giantMat));
    this.ringMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uSunDir: { value: new Vector3(0, 1, 0) } },
      vertexShader: /* glsl */ `
        varying float vR;
        void main() {
          vR = length(position.xy);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        varying float vR;
        void main() {
          float r = (vR - 1.4) / 0.95;
          float bands = 0.55 + 0.45 * sin(r * 40.0) * sin(r * 13.0 + 1.0);
          float edge = smoothstep(0.0, 0.06, r) * (1.0 - smoothstep(0.92, 1.0, r));
          float gap = 1.0 - 0.8 * (1.0 - smoothstep(0.0, 0.025, abs(r - 0.62)));
          vec3 col = mix(vec3(0.93, 0.8, 0.62), vec3(0.75, 0.6, 0.72), r);
          gl_FragColor = vec4(col * 0.85, bands * edge * gap * 0.75);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const ring = new Mesh(new RingGeometry(1.4, 2.35, 128, 1), this.ringMat);
    ring.rotation.x = -Math.PI / 2 + 0.25;
    giant.add(ring);
    this.group.add(giant);

    // ---- atmosphere halo (seen from space only) ------------------------------------------
    this.halo = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uStrength: { value: 0 }, uColor: { value: new Color('#ffb98a') } },
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          vN = normalize(mat3(modelMatrix) * normal);
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        uniform vec3 uColor;
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.5);
          gl_FragColor = vec4(uColor * f * uStrength, 1.0);
        }
      `,
    });
    const halo = new Mesh(new SphereGeometry(PLANET_RADIUS + 4, 64, 32), this.halo);
    halo.name = 'atmosphere-halo';
    halo.renderOrder = 3;
    this.group.add(halo);

    // ---- satellites --------------------------------------------------------------------------
    const sb = new MeshBuilder();
    const I = new Matrix4();
    sb.add(new BoxGeometry(0.9, 0.9, 1.3), '#e8c15a', I);
    sb.add(new BoxGeometry(3.2, 0.05, 0.9), '#3a5fb8', I, T(-2.1, 0, 0));
    sb.add(new BoxGeometry(3.2, 0.05, 0.9), '#3a5fb8', I, T(2.1, 0, 0));
    sb.add(new CylinderGeometry(0.05, 0.05, 0.8, 4), '#d9d9d9', I, T(0, 0.8, 0));
    sb.add(new CylinderGeometry(0.45, 0.05, 0.3, 8), '#f2f2f2', I, T(0, 1.25, 0));
    this.satellites = new InstancedMesh(sb.build(), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.4 }), 4);
    this.satellites.frustumCulled = false;
    this.satellites.name = 'satellites';
    const orbitRand = mulberry32(7);
    for (let i = 0; i < 4; i++) {
      const axis = new Vector3(orbitRand() - 0.5, 1, orbitRand() - 0.5).normalize();
      const start = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
      this.orbits.push({ radius: 96 + i * 9, axis, start, speed: (0.05 + orbitRand() * 0.04) * (i % 2 ? -1 : 1) });
    }
    this.group.add(this.satellites);
  }

  setNight(n: number): void {
    this.night = n;
    this.horizon.copy(DAY.horizon).lerp(NIGHT.horizon, n);
    const u = this.dome.uniforms;
    u.uHorizon!.value.copy(this.horizon);
    u.uZenith!.value.copy(DAY.zenith).lerp(NIGHT.zenith, n);
    u.uGlow!.value.copy(DAY.glow).lerp(NIGHT.glow, n);
    u.uNebula!.value = lerp(0.35, 1, n);
    this.sun.uniforms.uColor!.value.copy(DAY.sun).lerp(NIGHT.sun, n);
    this.sun.uniforms.uCore!.value = lerp(0.16, 0.12, n);
    this.giantMat.uniforms.uTint!.value.copy(this.horizon);
  }

  private readonly _q = new Quaternion();
  private readonly _p = new Vector3();
  private readonly _m = new Matrix4();
  private readonly _s = new Vector3(1, 1, 1);

  update(time: number, camera: Camera, up: Vector3, sunDir: Vector3): void {
    const altitude = camera.position.length() - PLANET_RADIUS;
    const atmos = 1 - smoothstep(30, 140, altitude);
    const d = this.dome.uniforms;
    d.uUp!.value.copy(up);
    d.uSunDir!.value.copy(sunDir);
    d.uAtmos!.value = atmos;
    this.stars.uniforms.uTime!.value = time;
    this.stars.uniforms.uUp!.value.copy(up);
    this.stars.uniforms.uDayFade!.value = atmos * (1 - this.night);
    this.sun.uniforms.uDir!.value.copy(sunDir);
    this.giantMat.uniforms.uSunDir!.value.copy(sunDir);
    this.giantMat.uniforms.uAtmos!.value = atmos;
    this.ringMat.uniforms.uSunDir!.value.copy(sunDir);
    this.halo.uniforms.uStrength!.value = smoothstep(60, 160, altitude) * 0.9;

    this.orbits.forEach((o, i) => {
      this._q.setFromAxisAngle(o.axis, time * o.speed + i * 1.7);
      this._p.copy(o.start).applyQuaternion(this._q).multiplyScalar(o.radius);
      // Face the panels to the sun-ish and spin slowly.
      this._q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), time * 0.2));
      this.satellites.setMatrixAt(i, this._m.compose(this._p, this._q, this._s));
    });
    this.satellites.instanceMatrix.needsUpdate = true;
  }

  setPixelRatio(pr: number): void {
    this.stars.uniforms.uPixelRatio!.value = pr;
  }
}
