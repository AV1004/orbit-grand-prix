/**
 * Builds the solar system: Sun with corona, faceted planets, the Moon,
 * Saturn/Uranus/Neptune rings, the asteroid belt and orbit lines.
 *
 * Scene graph per body:
 *   plane (orbit inclination) → holder (moves along the orbit)
 *     → tilt (axial tilt) → spin (rotates) → surface mesh, clouds…
 *     → rim (hover/focus glow), hit (generous invisible pick sphere)
 */
import * as THREE from 'three';
import { BODIES, BELT, MOON_ORBIT, angularSpeed, type BodyDef, type BodyKey } from './bodies.ts';
import { facetedSphere, glowTexture, loadHeight, planetMaterial, rimShell, ringMesh, ringletTexture, type HeightMap } from './materials.ts';
import { mulberry32 } from '../utils/noise.ts';
import type { Quality } from '../utils/quality.ts';

/** Height-map relief at low-poly detail: half the textured-sphere value, or the facets turn spiky. */
const RELIEF = 0.35;
const D2R = Math.PI / 180;

export interface Body {
  def: BodyDef;
  plane: THREE.Group;
  holder: THREE.Group;
  tilt: THREE.Group;
  spin: THREE.Group;
  mesh: THREE.Mesh | null;
  rim: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null;
  hit: THREE.Mesh;
  angle: number;
  /** 0..1 hover/focus glow, eased toward glowTarget. */
  glow: number;
  glowTarget: number;
  /** extra manual spin from drags */
  spinOffset: number;
  /** 0..1 multiplier on the spin, eased by the app (0 while you visit its scene). */
  spinRate: number;
}

export interface System {
  root: THREE.Group;
  bodies: Map<BodyKey, Body>;
  orbitMaterial: THREE.LineBasicMaterial;
  belt: THREE.InstancedMesh;
  beltGroup: THREE.Group;
  /** Point on the belt the camera visits; set when the belt is tapped. */
  beltAnchor: THREE.Object3D;
  venusClouds: THREE.Mesh;
  earthClouds: THREE.Mesh;
  worldPos(key: BodyKey, out: THREE.Vector3): THREE.Vector3;
  update(dt: number, speed: number, t: number): void;
  setTheme(holo: boolean): void;
  dispose(): void;
}

export async function buildSystem(base: string, quality: Quality, onProgress: (p: number) => void): Promise<System> {
  const tex = new THREE.TextureLoader();
  const urls = ['sun', 'mercury', 'venus', 'venus-surface', 'earth', 'earth-night', 'earth-clouds', 'moon', 'mars', 'jupiter', 'saturn', 'saturn-ring', 'uranus', 'neptune', 'pluto'];
  const hUrls = ['mercury', 'earth', 'moon', 'mars', 'pluto', 'venus-surface'];
  const total = urls.length + hUrls.length;
  let done = 0;
  const tick = () => onProgress(++done / total);
  const maps: Record<string, THREE.Texture> = {};
  const heights: Record<string, HeightMap> = {};
  await Promise.all([
    ...urls.map(async (u) => {
      const t = await tex.loadAsync(`${base}textures/${u}.webp`);
      t.colorSpace = u === 'earth-clouds' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.anisotropy = 4;
      maps[u] = t;
      tick();
    }),
    ...hUrls.map(async (u) => { heights[u] = await loadHeight(`${base}textures/${u}-h.webp`); tick(); }),
  ]);

  const root = new THREE.Group();
  root.name = 'system';
  const bodies = new Map<BodyKey, Body>();
  const orbitMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
  const detailDrop = 0;
  const disposables: { dispose(): void }[] = [orbitMaterial, ...Object.values(maps)];

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeo = new THREE.SphereGeometry(1, 12, 8);

  function makeBody(def: BodyDef, parent: THREE.Object3D): Body {
    const plane = new THREE.Group();
    plane.rotation.set(def.inc * D2R, def.node * D2R, 0, 'YXZ');
    parent.add(plane);
    const holder = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
    tilt.rotation.z = def.tilt * D2R;
    plane.add(holder); holder.add(tilt); tilt.add(spin);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.scale.setScalar(Math.max(def.r * 1.5, def.key === 'sun' ? def.r : 1.3));
    hit.userData.body = def.key;
    holder.add(hit);
    const b: Body = { def, plane, holder, tilt, spin, mesh: null, rim: null, hit, angle: def.start * D2R, glow: 0, glowTarget: 0, spinOffset: 0, spinRate: 1 };
    bodies.set(def.key, b);
    return b;
  }

  function orbitLine(def: BodyDef, plane: THREE.Group): void {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 256; k++) { const a = (k / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * def.d, 0, Math.sin(a) * def.d)); }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    disposables.push(g);
    plane.add(new THREE.Line(g, orbitMaterial));
  }

  /**
   * Earth turns with the real clock: the longitude where it is noon right now
   * (UTC) faces the Sun, so day and night on the globe match the real world.
   */
  const lonV = new THREE.Vector3(), sunL = new THREE.Vector3(), q = new THREE.Quaternion();
  function earthUTC(b: Body): void {
    const now = new Date();
    const hours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
    const subsolar = (12 - hours) * 15; // degrees east
    const a = ((subsolar + 180) * Math.PI) / 180;
    lonV.set(-Math.cos(a), 0, Math.sin(a));
    // the Sun's direction in the tilt frame
    b.holder.getWorldPosition(sunL).negate();
    b.tilt.getWorldQuaternion(q).invert();
    sunL.applyQuaternion(q);
    b.spin.rotation.y = Math.atan2(lonV.z, lonV.x) - Math.atan2(sunL.z, sunL.x);
  }

  // ---- Sun ----
  const sunDef = BODIES[0]!;
  const sun = makeBody(sunDef, root);
  {
    const m = new THREE.Mesh(facetedSphere(sunDef.r, sunDef.detail - detailDrop), planetMaterial({ map: maps.sun!, basic: true, color: new THREE.Color(2.2, 1.75, 1.3) }));
    sun.spin.add(m); sun.mesh = m;
    const corona = (scale: number, stops: [number, string][]) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(stops, 256), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      s.scale.set(scale, scale, 1);
      sun.holder.add(s);
      return s;
    };
    corona(34, [[0, 'rgba(255,236,180,1)'], [0.22, 'rgba(255,180,80,.5)'], [0.5, 'rgba(255,120,40,.12)'], [1, 'rgba(0,0,0,0)']]);
    corona(80, [[0, 'rgba(255,170,90,.22)'], [0.4, 'rgba(255,120,50,.06)'], [1, 'rgba(0,0,0,0)']]);
    const rim = rimShell(sunDef.r, 0xffc070, 0, 1.12);
    rim.material.uniforms.uLit!.value = 0;
    sun.holder.add(rim); sun.rim = rim;
  }

  // ---- planets ----
  let venusClouds: THREE.Mesh = null!, earthClouds: THREE.Mesh = null!;
  for (const def of BODIES) {
    if (def.key === 'sun' || def.key === 'belt' || def.key === 'moon') continue;
    const b = makeBody(def, root);
    orbitLine(def, b.plane);
    const detail = def.detail - detailDrop;
    const h = heights[def.key];
    const isVenus = def.key === 'venus';
    // Venus: solid surface under a cloud shell that can part (About section).
    const mapKey = isVenus ? 'venus-surface' : def.key;
    const mat = planetMaterial({ map: maps[mapKey]!, night: def.key === 'earth' ? maps['earth-night'] : undefined, roughness: def.relief ? 0.95 : 0.8 });
    const geo = facetedSphere(def.r * (isVenus ? 0.97 : 1), detail, isVenus ? heights['venus-surface'] : h, (isVenus ? 0.03 : def.relief ?? 0) * RELIEF);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.body = def.key;
    b.spin.add(mesh); b.mesh = mesh;
    disposables.push(geo, mat);
    if (isVenus || def.key === 'earth') {
      const cm = planetMaterial({ map: isVenus ? maps.venus! : maps['earth-clouds']!, cloud: !isVenus, roughness: 1 });
      const cg = facetedSphere(def.r * (isVenus ? 1.0 : 1.014), detail);
      const clouds = new THREE.Mesh(cg, cm);
      b.spin.add(clouds);
      disposables.push(cg, cm);
      if (isVenus) venusClouds = clouds; else earthClouds = clouds;
    }
    if (def.atmosphere) b.tilt.add(rimShell(def.r, def.atmosphere, def.key === 'earth' ? 1.15 : 0.8));
    const rim = rimShell(def.r, 0xffffff, 0, 1.1);
    b.tilt.add(rim); b.rim = rim;
    if (def.ring) {
      const map = def.ring.kind === 'saturn' ? maps['saturn-ring']! : ringletTexture(def.ring.kind);
      const ring = ringMesh(def.r, def.ring.inner, def.ring.outer, map, def.ring.kind === 'saturn' ? 1.15 : 1.4);
      b.tilt.add(ring);
    }
  }

  // ---- Moon (orbits Earth) ----
  const earth = bodies.get('earth')!;
  const moonDef = BODIES.find((d) => d.key === 'moon')!;
  const moon = makeBody(moonDef, earth.holder);
  {
    const mat = planetMaterial({ map: maps.moon!, roughness: 0.95 });
    const geo = facetedSphere(moonDef.r, moonDef.detail - detailDrop, heights.moon, (moonDef.relief ?? 0) * RELIEF);
    moon.mesh = new THREE.Mesh(geo, mat);
    moon.mesh.userData.body = 'moon';
    moon.spin.add(moon.mesh);
    const rim = rimShell(moonDef.r, 0xffffff, 0, 1.12);
    moon.tilt.add(rim); moon.rim = rim;
    disposables.push(geo, mat);
  }

  // ---- asteroid belt ----
  const beltGroup = new THREE.Group();
  root.add(beltGroup);
  const N = quality.tier === 'low' ? 900 : quality.tier === 'medium' ? 1500 : 2200;
  const rock = new THREE.IcosahedronGeometry(0.16, 1);
  {
    const p = rock.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.75 + Math.abs(Math.sin(v.x * 37 + v.y * 21 + v.z * 13)) * 0.5;
      p.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
    }
    rock.computeVertexNormals();
  }
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x8d8276, roughness: 1, flatShading: true });
  const belt = new THREE.InstancedMesh(rock, beltMat, N);
  {
    const rnd = mulberry32(7), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2, r = (BELT.inner + BELT.outer) / 2 + (rnd() + rnd() - 1) * (BELT.outer - BELT.inner) * 0.55;
      e.set(rnd() * 6, rnd() * 6, 0); q.setFromEuler(e);
      const k = 0.4 + rnd() ** 3 * 2.4; s.set(k, k, k);
      m.compose(new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * 1.4, Math.sin(a) * r), q, s);
      belt.setMatrixAt(i, m);
      belt.setColorAt(i, c.setHSL(0.07, 0.12 + rnd() * 0.1, 0.42 + rnd() * 0.2));
    }
  }
  belt.userData.body = 'belt';
  beltGroup.add(belt);
  disposables.push(rock, beltMat);
  const beltDef = BODIES.find((d) => d.key === 'belt')!;
  const beltBody = makeBody(beltDef, beltGroup);
  beltBody.hit.visible = false; // the belt is picked through its rocks
  const beltAnchor = beltBody.holder;
  beltBody.holder.position.set(Math.cos(beltBody.angle) * beltDef.d, 0, Math.sin(beltBody.angle) * beltDef.d);

  const sys: System = {
    root, bodies, orbitMaterial, belt, beltGroup, beltAnchor, venusClouds, earthClouds,
    worldPos(key, out) { return bodies.get(key)!.holder.getWorldPosition(out); },
    update(dt, speed, t) {
      const sdt = dt * speed;
      for (const b of bodies.values()) {
        const d = b.def;
        if (d.key !== 'sun' && d.key !== 'belt') {
          b.angle += (d.key === 'moon' ? (2 * Math.PI) / MOON_ORBIT.period : angularSpeed(d.d)) * sdt;
          b.holder.position.set(Math.cos(b.angle) * d.d, 0, Math.sin(b.angle) * d.d);
        }
        if (d.key === 'earth') earthUTC(b);
        else b.spin.rotation.y += d.spin * sdt * b.spinRate;
        if (b.spinOffset) { b.spin.rotation.y += b.spinOffset; b.spinOffset = 0; }
        b.glow += (b.glowTarget - b.glow) * Math.min(1, dt * 8);
        if (b.rim) b.rim.material.uniforms.uStrength!.value = b.glow * (d.key === 'sun' ? 0.7 : 0.9);
      }
      earthClouds.rotation.y += 0.012 * sdt;
      venusClouds.rotation.y += -0.02 * sdt;
      beltGroup.rotation.y += angularSpeed(beltDef.d) * sdt;
      void t;
    },
    setTheme(holo) {
      orbitMaterial.color.set(holo ? 0x4fe3ff : 0xffffff);
      orbitMaterial.opacity = holo ? 0.3 : 0.16;
      for (const b of bodies.values()) b.rim?.material.uniforms.uColor!.value.set(b.def.key === 'sun' ? 0xffc070 : holo ? 0x4fe3ff : 0xffffff);
    },
    dispose() {
      for (const d of disposables) d.dispose();
      hitGeo.dispose(); hitMat.dispose();
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Sprite).isSprite) { m.geometry?.dispose(); (m.material as THREE.Material)?.dispose?.(); } });
    },
  };
  sys.update(0, 0, 0);
  void sun; void moon;
  return sys;
}
