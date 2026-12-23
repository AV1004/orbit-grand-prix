/**
 * The outer worlds as models for the star system: each one is a small copy of
 * the real place, built in that place's own coordinates (so arriving matches),
 * with the same landmarks in bolder strokes. Static parts are fused into one
 * mesh per colour.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMPM } from '../engine/core.ts';
import { D2R, V3, angDeg, fbm, toonMat, unit, type Kit } from '../engine/kit.ts';

export type MiniId = 'race' | 'cinema' | 'food' | 'escape' | 'signal';
export interface Mini {
  /** radius of the real world these coordinates belong to */
  r: number;
  tick?: (t: number) => void;
  /** small details, only drawn from close by */
  fine?: THREE.Object3D[];
}

/** A flat-shaded ball coloured per face. */
function ball(r: number, detail: number, colour: (v: V3) => number): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(r, detail), pos = geo.attributes.position!, col = new Float32Array(pos.count * 3), v = new V3(), p = new V3(), c = new THREE.Color();
  for (let f = 0; f < pos.count; f += 3) {
    v.set(0, 0, 0);
    for (let j = 0; j < 3; j++) v.add(p.fromBufferAttribute(pos, f + j));
    c.setHex(colour(v.normalize()));
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (f + j) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(geo, toonMat({ vertexColors: true }));
}
/** Stand `o` on a sphere of radius r at lat/lon, facing `face`. */
function stand(g: THREE.Group, o: THREE.Object3D, r: number, lat: number, lon: number, face?: [number, number]): void {
  const n = unit(lat, lon), f = (face ? unit(...face).sub(n) : new V3(0, 1, 0.01)).projectOnPlane(n).normalize();
  o.position.copy(n).multiplyScalar(r);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n, f), n, f));
  g.add(o);
}

const MAKE: Record<MiniId, (k: Kit, g: THREE.Group) => Mini> = {
  race(k, g) {
    const { B, Cy, Co, Sp, To, G } = k, RR = 8, W = 3, CYAN = k.neon(0x4fe3ff);
    const tube = (r: number, c: number, side: THREE.Side) => { k.mesh(new THREE.CylinderGeometry(r, r, W, 56, 1, true), toonMat({ color: c, side }), g).rotation.x = Math.PI / 2; };
    tube(RR + 0.4, 0xc4564a, THREE.FrontSide);
    tube(RR, 0x3d434c, THREE.BackSide);
    for (const s of [-1, 1]) { To(RR + 0.2, 0.55, 0xd3dbe3, g, 6, 56).position.z = s * W / 2; To(RR - 0.05, 0.16, CYAN, g, 4, 56).position.z = s * (W / 2 - 0.6); }
    const on = (o: THREE.Object3D, a: number, r: number, z = 0) => { o.position.set(Math.cos(a) * r, Math.sin(a) * r, z); o.rotation.z = a + Math.PI / 2; g.add(o); };
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; for (const s of [-1, 1]) { const b = G(); B(1.05, 0.1, 0.34, i % 2 ? 0xd8553d : 0xf2efe6, 0, 0, 0, b); on(b, a, RR, s * (W / 2 - 0.2)); } }
    // grandstands on the outside, full of people
    for (let i = 0; i < 6; i++) {
      const s = G(), a = Math.PI * 0.08 + i * Math.PI * 0.2;
      for (let r = 0; r < 3; r++) { B(3, 0.45, 0.55, 0xc9cdbf, 0, r * 0.45, -r * 0.5, s); for (let j = 0; j < 6; j++) B(0.3, 0.3, 0.26, [0xc4564a, 0x4f7fc4, 0xdcaa3e, 0xf2efe6, 0x4f9c95][(i + j * 2 + r) % 5]!, -1.2 + j * 0.48, 0.45 + r * 0.45, -r * 0.5, s); }
      s.rotation.y = Math.PI; const h = G(); h.add(s); on(h, a, RR + 0.2, W / 2 + 0.6);
    }
    { const a = -1.3, b = G(); for (const s of [-1, 1]) B(0.25, 1.7, 0.25, 0x2b333d, 0, 0, s * 1.2, b); B(0.5, 0.5, 2.8, 0x2b333d, 0, 1.6, 0, b); for (let i = 0; i < 4; i++) Sp(0.16, k.neon(0xff3a3a), -0.3, 1.85, -0.75 + i * 0.5, b, 0); on(b, a, RR); }
    // the hub: spokes, pit garage, the three lounges
    Cy(3.1, 3.1, 0.4, 0xd8dccf, 0, -0.4, 0, g, 28); Cy(3.2, 3.2, 0.16, 0x4f9c95, 0, -0.5, 0, g, 28);
    { const c = Co(2.8, 1.8, 0x7d8894, 0, 0, 0, g, 10); c.rotation.x = Math.PI; c.position.y = -1.4; }
    for (const s of [-1, 1]) { const sp = Cy(0.3, 0.3, 5, 0x8a95a0, 0, 0, 0, g, 8); sp.rotation.z = Math.PI / 2; sp.position.set(s * 5.5, -0.2, 0); }
    B(2.4, 1.1, 0.9, 0xf2efe6, 0, 0, 1.9, g); B(2.6, 0.16, 1.1, 0xc4564a, 0, 1.1, 1.9, g); for (let i = 0; i < 3; i++) B(0.55, 0.65, 0.06, LAMPM, -0.75 + i * 0.75, 0.15, 2.37, g);
    B(1.3, 0.35, 0.7, 0x2e7d4f, -2, 0, -0.6, g); B(1.1, 0.35, 0.6, 0x3f7fb8, 0.2, 0, -2, g); B(0.5, 0.12, 1.9, 0xe0b06a, 2, 0, -0.4, g);
    const car = G(); B(0.95, 0.3, 0.5, 0xf2efe6, 0, 0.12, 0, car); B(0.5, 0.28, 0.4, 0xc4564a, -0.1, 0.36, 0, car); B(0.2, 0.2, 0.44, k.neon(0xff5fd2), -0.55, 0.16, 0, car);
    k.dyn(car);
    return { r: 8.5, tick: (t) => on(car, t * 0.9, RR - 0.1) };
  },

  cinema(k, g) {
    const { B, Cy, Co, Sp, To } = k, PINK = k.neon(0xff5fd2), CYAN = k.neon(0x4fe3ff);
    B(6, 7, 4, 0x7d5fb8, 0, -2, 0, g); B(6.5, 0.4, 4.5, 0x3a2a5a, 0, 5, 0, g);
    { const c = Co(3.6, 4.5, 0x6d5a80, 0, 0, 0, g, 9); c.rotation.x = Math.PI; c.position.y = -4.25; const c2 = Co(2, 2.6, 0x54436a, 0, 0, 0, g, 8); c2.rotation.x = Math.PI; c2.position.set(1.4, -4.8, 1); }
    for (const x of [-3.05, 3.05]) for (let i = 0; i < 5; i++) B(0.1, 0.45, 3.3, i % 2 ? PINK : CYAN, x, -1.5 + i * 1.3, 0, g).rotation.x = 0.25;
    for (let i = 0; i < 4; i++) B(4.6, 0.42, 0.1, i % 2 ? CYAN : PINK, 0, -1 + i * 1.5, -2.04, g);
    // marquee with its bulbs, then the lit screen: a ringed planet at the pictures
    B(6.2, 1, 0.7, 0x2d2140, 0, 4.1, 2, g); B(4.6, 0.42, 0.1, PINK, 0, 4.4, 2.36, g); for (let i = 0; i < 9; i++) for (const y of [4.22, 5]) Sp(0.11, LAMPM, -2.8 + i * 0.7, y, 2.38, g, 0);
    B(5.4, 3.5, 0.16, 0x111018, 0, 0.6, 2.05, g); B(4.9, 3, 0.06, k.neon(0x274b8a), 0, 0.85, 2.13, g); B(4.9, 0.7, 0.07, k.neon(0x5ec4c0), 0, 0.85, 2.14, g);
    { const p = Sp(0.72, k.neon(0xffc66e), -0.9, 2.65, 2.16, g, 2); p.scale.z = 0.12; const r = To(1.1, 0.09, k.neon(0xfff0d6), g, 4, 32); r.position.set(-0.9, 2.65, 2.26); r.scale.y = 0.35; r.rotation.z = 0.35; }
    for (const [x, y] of [[0.9, 3.3], [1.7, 2.7], [1.2, 2.1], [2, 3.5]] as const) B(0.14, 0.14, 0.05, k.neon(0xffffff), x, y, 2.16, g);
    // control panel: joystick, buttons, parked cars
    B(6, 0.7, 3.6, 0x4a3570, 0, -0.7, 3.8, g); B(6.2, 0.1, 3.8, 0x8a78b4, 0, -0.06, 3.8, g);
    Cy(0.6, 0.65, 0.2, 0x1d1530, -2.2, 0, 4.5, g, 14); Cy(0.12, 0.12, 1.2, 0xb4bac4, -2.2, 0.2, 4.5, g, 6); Sp(0.5, 0xe0434c, -2.2, 1.6, 4.5, g, 2);
    for (const [x, z, c] of [[1.6, 4.9, 0xe0434c], [2.5, 4.9, 0x4f7fc4], [2.3, 4, 0xf0bd4a]] as const) Cy(0.4, 0.4, 0.3, c, x, 0, z, g, 14);
    ([[-1.2, 0xc4564a], [-0.45, 0x4f9c95], [0.3, 0xdcaa3e], [1.05, 0x8fb0c4]] as const).forEach(([x, c]) => { B(0.5, 0.22, 0.9, c, x, 0.02, 3.2, g); B(0.4, 0.2, 0.45, 0x2f3d48, x, 0.24, 3.2, g); });
    // lift, arcade hall and its machines on the roof
    Cy(0.42, 0.42, 5.4, 0x8fd0d4, 3.45, -0.1, 2.6, g, 12); Cy(0.55, 0.55, 0.2, 0xdcaa3e, 3.45, 5.3, 2.6, g, 12);
    B(4.6, 1.5, 0.9, 0x4a3570, -0.3, 5.4, -0.9, g); B(4.9, 0.2, 1.2, 0x2d2140, -0.3, 6.9, -0.9, g); B(4.7, 0.16, 0.1, PINK, -0.3, 6.6, -0.42, g);
    [0x7a68c4, 0xc4564a, 0x4f7fc4, 0x5a9a5a].forEach((c, i) => { const x = -2 + i * 1.1; B(0.7, 1.5, 0.6, c, x, 5.4, 0.7, g); B(0.5, 0.5, 0.06, i % 2 ? CYAN : LAMPM, x, 6.1, 1.02, g); });
    return { r: 7.5 };
  },

  food(k, g) {
    const { B, Cy, Co, Sp, To, G } = k, RIM = 0xeef0f4;
    Cy(8, 7.4, 0.45, 0xc9ccd4, 0, -0.45, 0, g, 48); Cy(5, 3.5, 0.6, 0xa9adb8, 0, -1.05, 0, g, 28);
    { const r = To(8, 0.3, RIM, g, 6, 56); r.rotation.x = Math.PI / 2; r.position.y = 0.05; }
    Cy(4.2, 4.2, 0.06, RIM, 0, 0, 0, g, 40);
    const at = (o: THREE.Object3D, r: number, a: number) => { o.position.set(Math.cos(a * D2R) * r, 0, Math.sin(a * D2R) * r); o.rotation.y = (270 - a) * D2R; g.add(o); };
    const bowls: [number, (t: THREE.Group) => void][] = [
      [0xf2c230, (t) => { for (let i = 0; i < 4; i++) Cy(0.5, 0.5, 0.1, i % 2 ? 0xe3b97a : 0xc98f4a, -0.4, i * 0.1, 0, t, 14); Sp(0.45, 0xffffff, 0.5, 0.1, 0, t, 1); }],
      [0xe9c25a, (t) => { for (let i = 0; i < 4; i++) B(0.45, 0.38, 0.45, 0xf6d24a, -0.35 + (i % 2) * 0.6, 0, -0.35 + (i >> 1) * 0.6, t); Sp(0.12, 0x2e8b57, 0, 0.45, 0, t, 0); }],
      [0xd99a3d, (t) => { Co(0.6, 1, 0xe0a84a, -0.2, 0, -0.1, t, 3); Co(0.42, 0.7, 0xc98a3d, 0.5, 0, 0.35, t, 3); }],
      [0xc98a4a, (t) => { const p = G(t); p.rotation.x = 0.35; p.position.y = 0.3; Cy(1, 1, 0.12, 0xd9933b, 0, 0, 0, p, 20); Cy(0.85, 0.85, 0.06, 0xf6d66b, 0, 0.12, 0, p, 20); for (let i = 0; i < 6; i++) Cy(0.16, 0.16, 0.06, 0xb8322d, Math.cos(i * 1.05) * 0.5, 0.18, Math.sin(i * 1.05) * 0.5, p, 8); }],
      [0xe08a4a, (t) => { for (let i = 0; i < 7; i++) { const n = To(0.32, 0.09, i % 2 ? 0xf2d27a : 0xf7e0a0, t, 5, 12); n.position.set(Math.cos(i * 0.9) * 0.45, 0.15, Math.sin(i * 0.9) * 0.45); n.rotation.set(1.3, 0, i); } B(0.1, 0.1, 1.9, 0x7d5a3c, 0, 0.6, 0, t).rotation.x = 0.6; }],
      [0x5a3a2a, (t) => { B(1.5, 0.3, 0.8, 0x2b2b2e, 0, 0, 0, t); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) B(0.24, 0.24, 0.22, [0xf4a259, 0xd8553d, 0x6fa83a][(i + j) % 3]!, -0.5 + j * 0.34, 0.34, -0.3 + i * 0.3, t); }],
      [0xf6a9c4, (t) => { Cy(0.5, 0.28, 0.6, 0xd9a35a, 0, 0, 0, t, 10); Sp(0.48, 0xf6a9c4, 0, 0.85, 0, t, 1); Sp(0.42, 0xa8e6cf, 0, 1.4, 0, t, 1); Sp(0.14, 0xe0434c, 0, 1.85, 0, t, 0); }],
      [0xf7e1ea, (t) => { Cy(0.85, 0.85, 0.42, 0xf6a9c4, 0, 0, 0, t, 18); Cy(0.6, 0.6, 0.4, 0xffffff, 0, 0.42, 0, t, 18); Cy(0.36, 0.36, 0.36, 0xf6a9c4, 0, 0.82, 0, t, 14); for (let i = 0; i < 3; i++) Sp(0.1, LAMPM, Math.cos(i * 2.1) * 0.18, 1.32, Math.sin(i * 2.1) * 0.18, t, 0); }],
    ];
    bowls.forEach(([fill, make], i) => { const b = G(); Cy(1.35, 1.05, 0.55, RIM, 0, 0, 0, b, 24); Cy(1.18, 1.18, 0.06, fill, 0, 0.53, 0, b, 24); const t = G(b); t.position.y = 0.56; make(t); at(b, 5.75, i * 45); });
    ([[22.5, 0xd9a968], [112.5, 0xf7f5ef], [202.5, 0xe8c98a], [292.5, 0xf7f5ef], [67.5, 0xc4564a], [157.5, 0x6fa83a], [247.5, 0xe08a2a], [337.5, 0x8a3a1a]] as const).forEach(([a, c], i) => { const b = G(); if (i < 4) Cy(0.6, 0.6, 0.3, c, 0, 0, 0, b, 16); else { Cy(0.42, 0.34, 0.36, RIM, 0, 0, 0, b, 12); Cy(0.34, 0.34, 0.06, c, 0, 0.35, 0, b, 12); } at(b, 7.05, a); });
    // the waffle and the favourite on top of it
    B(3.4, 0.4, 3.4, 0xd99a3d, 0, 0, 0, g); for (let i = 0; i < 5; i++) for (const r of [0, 1]) B(r ? 0.24 : 3.4, 0.16, r ? 3.4 : 0.24, 0xf0bd62, r ? -1.56 + i * 0.78 : 0, 0.38, r ? 0 : -1.56 + i * 0.78, g);
    B(1.5, 1.7, 1.1, 0xf2c48a, 0.1, 0.5, -0.25, g); B(1.75, 0.2, 1.35, 0x7a3a14, 0.1, 2.2, -0.25, g); B(1.6, 0.14, 0.6, 0xc4564a, 0.1, 1.2, 0.55, g).rotation.x = 0.25;
    for (const [x, y] of [[-0.25, 1.55], [0.45, 1.55]] as const) B(0.36, 0.4, 0.06, LAMPM, x, y, 0.31, g); B(1, 0.5, 0.06, LAMPM, 0.1, 0.62, 0.31, g);
    for (const [x, z] of [[1.25, 1.15], [-1.25, 1.1], [1.25, -1.2]] as const) Sp(0.28, 0xe0434c, x, 0.7, z, g, 1);
    const hs = new THREE.Shape(); hs.moveTo(0, -0.6); hs.bezierCurveTo(-1, 0.1, -0.6, 0.8, 0, 0.36); hs.bezierCurveTo(0.6, 0.8, 1, 0.1, 0, -0.6);
    const heart = k.dyn(new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.2, bevelEnabled: false }), k.neon(0xff5f7a))); g.add(heart);
    { const s = G(g), b = Sp(0.75, RIM, 0, 0, 0, s, 2); b.scale.set(1, 0.35, 1.4); B(0.28, 0.14, 2.9, RIM, 0, -0.07, 2.2, s); s.position.set(-9.6, 0.3, 1); s.rotation.y = -1.15; }
    return { r: 8.5, tick: (t) => { heart.position.set(0.1, 3.3 + Math.sin(t * 2) * 0.12, -0.25); heart.rotation.y = t * 0.8; } };
  },

  escape(k, g) {
    const { B, Cy, Co, Sp, G } = k, OC = unit(-10, -30), MC = unit(22, 70), MID = unit(6, 20), R = 10;
    const coast = (v: V3) => angDeg(v, MID) - 64 - (fbm(v.x * 2.5, v.y * 2.5, v.z * 2.5) - 0.45) * 34;
    g.add(ball(R, 13, (v) => {
      const o = angDeg(v, OC);
      if (o < 11) return o < 7 ? 0x2f8fb0 : 0x6cc8cc;
      if (o < 20) return 0xf0dcae;
      const shore = coast(v);
      if (shore > 0) return shore > 11 ? 0x2f7fa0 : shore > 5 ? 0x3f9fb4 : 0x6cc8cc;
      if (shore > -5) return 0xf0dcae;
      const n = fbm(v.x * 3, v.y * 3, v.z * 3);
      return n > 0.55 ? 0x5f9e4a : n > 0.45 ? 0x6fb455 : 0x8aca66;
    }));
    { const m = G(); Cy(1.1, 4.6, 7, 0x969cab, 0, -1.2, 0, m, 9); Cy(1.2, 2.5, 2.5, 0xffffff, 0, 3.4, 0, m, 9); Cy(4.75, 5, 1.3, 0x6fb455, 0, -1.2, 0, m, 9); Co(0.55, 0.7, 0xf0bd4a, -0.4, 5.85, 0, m, 4); Sp(0.3, k.neon(0xff9a3a), 0.45, 6, 0.1, m, 0); stand(g, m, R, 22, 70); }
    const pine = (s: number) => { const t = G(); Cy(0.12, 0.14, 0.5, 0x6b4a2f, 0, 0, 0, t, 5); Co(0.65, 1.1, 0x3f8a5a, 0, 0.4, 0, t, 6); Co(0.45, 0.9, 0x55a56a, 0, 1.05, 0, t, 6); t.scale.setScalar(s); return t; };
    for (let i = 0; i < 260; i++) { const la = -60 + k.rnd() * 120, lo = -180 + k.rnd() * 360, u = unit(la, lo); if (angDeg(u, OC) < 22 || coast(u) > -7 || angDeg(u, MC) < 30 || i % 4) continue; stand(g, pine(0.9 + k.rnd() * 0.5), R, la, lo); }
    // the beach: palms, a hut, parasol, jetty and a kayak in the lagoon
    const palm = () => { const t = G(); for (let i = 0; i < 4; i++) Cy(0.09, 0.11, 0.5, 0x9c7448, i * 0.08, i * 0.45, 0, t, 5); for (let i = 0; i < 6; i++) { const l = B(1.1, 0.07, 0.3, 0x55a55a, 0, 0, 0, t), a = i * 1.05; l.position.set(0.28 + Math.cos(a) * 0.5, 1.8, Math.sin(a) * 0.5); l.rotation.set(0, -a, -0.35); } return t; };
    for (const [a, b] of [[7, -34], [5, -16], [-4, -10], [-18, -12], [-28, -26], [4, -46]] as const) stand(g, palm(), R, a, b);
    { const h = G(); B(1.5, 0.9, 1.1, 0xc9a36a, 0, 0, 0, h); const r = Co(1.35, 0.9, 0xe0b46a, 0, 0.85, 0, h, 4); r.rotation.y = Math.PI / 4; B(0.4, 0.6, 0.06, LAMPM, 0, 0.1, 0.57, h); stand(g, h, R, 8, -25, [-10, -30]); }
    { const p = G(); Cy(0.04, 0.04, 1, 0xf2efe6, 0, 0, 0, p, 4); Co(0.75, 0.4, 0xe0434c, 0, 0.85, 0, p, 8); stand(g, p, R, -1, -19); }
    { const b = G(); const h = Sp(0.4, 0xf0bd4a, 0, 0.12, 0, b, 1); h.scale.set(2.4, 0.5, 0.7); stand(g, b, R, -9, -28); }
    { const j = G(); for (let i = 0; i < 6; i++) B(0.8, 0.12, 0.3, i % 2 ? 0x9a7a5a : 0x7d5f42, 0, 0.12, i * 0.38, j); stand(g, j, R, 0, -36, [-10, -33]); }
    const sky = k.dyn(G(g));
    for (let i = 0; i < 6; i++) { const c = G(); Sp(0.75, 0xffffff, 0, 0, 0, c, 1); Sp(0.55, 0xffffff, 0.7, -0.1, 0.1, c, 1); Sp(0.5, 0xffffff, -0.7, -0.12, 0, c, 1); stand(sky, c, R + 3.1, -30 + ((i * 37) % 75), i * 60 + 12); }
    return { r: R, tick: (t) => { sky.rotation.y = t * 0.05; } };
  },

  signal(k, g) {
    const { B, Cy, Sp, To, G } = k, R = 6;
    const CR = ([[20, 10, 9], [-15, 40, 10], [35, -60, 9], [-30, -20, 11], [5, 120, 13], [-40, 160, 10], [50, 80, 9], [0, -120, 11], [-55, -90, 12]] as const).map(([a, b, r]) => [unit(a, b), r] as const);
    g.add(ball(R, 9, (v) => {
      for (const [c, r] of CR) { const d = angDeg(v, c); if (d < r * 0.7) return 0x77718c; if (d < r) return 0xc2bdd2; }
      return fbm(v.x * 4, v.y * 4, v.z * 4) > 0.55 ? 0xa9a3bd : 0x958fa8;
    }));
    for (let i = 0; i < 26; i++) { const la = -70 + k.rnd() * 140, lo = -180 + k.rnd() * 360; if (la > -6 && la < 24 && Math.abs(lo) < 36) continue; const b = G(); Sp(0.3 + k.rnd() * 0.5, i % 2 ? 0x837d96 : 0xb3adc6, 0, 0.05, 0, b, 0); stand(g, b, R, la, lo); }
    // the dish, listening
    const dish = k.dyn(G()), beam = k.neon(0x9ff0ff);
    { const s = G(); Cy(0.24, 0.42, 1.7, 0xdfe3ea, 0, 0, 0, s, 8); B(1.1, 0.32, 1.1, 0xbfc5cf, 0, 0, 0, s); dish.position.y = 1.75; s.add(dish);
      const cup = k.mesh(new THREE.SphereGeometry(1.5, 18, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), toonMat({ color: 0xffffff, side: THREE.DoubleSide }), dish); cup.rotation.x = Math.PI; cup.position.y = 1.5;
      const r = To(1.27, 0.07, 0xc4564a, dish, 5, 24); r.rotation.x = Math.PI / 2; r.position.y = 0.7; Cy(0.05, 0.05, 1.2, 0x9aa0aa, 0, 0, 0, dish, 5); Sp(0.18, beam, 0, 1.28, 0, dish, 1);
      s.userData.dyn = true; stand(g, s, R, 13, -16, [0, -16]); }
    // the contact cabin with its lit boards
    { const h = G(); B(2.9, 1.55, 0.95, 0xd8dccf, 0, 0, 0, h); B(3.1, 0.16, 1.15, 0x4f9c95, 0, 1.55, 0, h); for (let i = 0; i < 5; i++) B(0.74, 0.5, 0.08, [0xffe2a6, 0xf2efe6, 0x9fd0f0, 0xf2a6c8, 0xa6e0d0].map((c) => k.neon(c))[i]!, (i < 3 ? i - 1 : i - 3.5) * 0.92, i < 3 ? 0.9 : 0.25, 0.5, h); Cy(0.03, 0.03, 0.9, 0x9aa0aa, 1.1, 1.6, 0, h, 4); Sp(0.13, k.neon(0xff4a4a), 1.1, 2.55, 0, h, 1); stand(g, h, R, 9.5, 7, [0, 7]); }
    for (const [a, b] of [[15, 22], [17, -2], [6, -30]] as const) { const m = G(); Cy(0.05, 0.08, 1.9, 0xc4cad4, 0, 0, 0, m, 5); B(0.6, 0.06, 0.06, 0xc4cad4, 0, 1.3, 0, m); Sp(0.13, k.neon(0xff4a4a), 0, 1.98, 0, m, 1); stand(g, m, R, a, b); }
    { const v = G(); B(0.8, 0.26, 0.55, 0xf2efe6, 0, 0.18, 0, v); B(0.26, 0.26, 0.26, 0xf0bd4a, 0.2, 0.44, 0, v); for (const [x, z] of [[-0.28, 0.28], [0.28, 0.28], [-0.28, -0.28], [0.28, -0.28]] as const) { const w = Cy(0.13, 0.13, 0.1, 0x333333, x, 0.05, z, v, 8); w.rotation.x = Math.PI / 2; } stand(g, v, R, -6, 4, [-6, 20]); }
    { const f = G(); Cy(0.04, 0.04, 1.2, 0xc4cad4, 0, 0, 0, f, 4); B(0.7, 0.4, 0.05, 0xc4564a, 0.36, 0.78, 0, f); stand(g, f, R, 34, 6); }
    // the comet tail
    const dir = new V3(-1, 0.25, -0.6).normalize(), tail = k.dyn(G(g));
    tail.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
    for (const [r, h, o] of [[4.6, 17, 0.14], [2.9, 12, 0.2]] as const) { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); c.position.y = 2 + h / 2; k.nopass(c); tail.add(c); }
    const bits: { m: THREE.Mesh; k: number; x: number; z: number }[] = [], bm = new THREE.IcosahedronGeometry(0.2, 0);
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(bm, [beam, k.neon(0xffffff), k.neon(0xc9b8ff)][i % 3]!); k.nopass(m); tail.add(m); bits.push({ m, k: i / 26, x: (k.rnd() - 0.5) * 8, z: (k.rnd() - 0.5) * 8 }); }
    return {
      r: R,
      tick: (t) => {
        dish.rotation.set(0.5 + Math.sin(t * 0.5) * 0.12, 0, Math.sin(t * 0.35) * 0.3);
        for (const b of bits) { const u = (b.k + t * 0.06) % 1; b.m.position.set(b.x * (1 - u * 0.8), 3 + u * 15, b.z * (1 - u * 0.8)); b.m.scale.setScalar((1 - u) * 1.1 + 0.1); }
      },
    };
  },
};
export const hasMini = (id: string): id is MiniId => id in MAKE;

/** Build one, scaled so its world radius becomes `rad`. */
export function buildMini(k: Kit, id: MiniId, rad: number, g: THREE.Group): Mini {
  const inner = new THREE.Group(), m = MAKE[id](k, inner);
  m.tick?.(0);
  m.fine = fuse(inner, m.r * 0.075);
  inner.scale.setScalar(rad / m.r);
  g.add(inner);
  return m;
}

const TOON = toonMat({ vertexColors: true }), FLAT = new THREE.MeshBasicMaterial({ vertexColors: true });

/**
 * Fuse the still, opaque meshes under `g` into a few vertex-coloured ones.
 * Pieces smaller than `small` go into a mesh of their own, returned so it can
 * be hidden from afar, where the ink lines would turn them into black specks.
 */
export function fuse(g: THREE.Group, small = 0): THREE.Object3D[] {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), gone: THREE.Mesh[] = [], fine: THREE.Object3D[] = [];
  const by: Record<'toon' | 'flat' | 'toonFine' | 'flatFine', THREE.BufferGeometry[]> = { toon: [], flat: [], toonFine: [], flatFine: [] };
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dyn) return;
    const me = o as THREE.Mesh, m = me.material as THREE.MeshToonMaterial & THREE.MeshBasicMaterial;
    if (me.isMesh && !m.vertexColors && !m.transparent && m.side === THREE.FrontSide && (m.isMeshToonMaterial || m.isMeshBasicMaterial)) {
      const geo = me.geometry.index ? me.geometry.toNonIndexed() : me.geometry.clone(), n = geo.getAttribute('position').count, col = new Float32Array(n * 3);
      for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a);
      for (let i = 0; i < n; i++) col.set([m.color.r, m.color.g, m.color.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, me.matrixWorld));
      geo.computeBoundingSphere();
      by[`${m.isMeshToonMaterial ? 'toon' : 'flat'}${geo.boundingSphere!.radius < small ? 'Fine' : ''}`].push(geo);
      gone.push(me);
    }
    for (const c of o.children) walk(c);
  };
  walk(g);
  for (const o of gone) { o.removeFromParent(); o.geometry.dispose(); }
  for (const [name, l] of Object.entries(by)) {
    if (!l.length) continue;
    const geo = mergeGeometries(l);
    for (const x of l) x.dispose();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, name.startsWith('toon') ? TOON : FLAT);
    g.add(mesh);
    if (name.endsWith('Fine')) fine.push(mesh);
  }
  return fine;
}
