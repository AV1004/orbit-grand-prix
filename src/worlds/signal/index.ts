/**
 * Signal Asteroid: the last world. A cratered rock with a comet tail; a dish
 * fires a beam into space, the control hut's wall holds the contact panels
 * (tappable), and little-me waves goodbye.
 */
import * as THREE from 'three';
import { contact, profile } from '../../content/portfolio.ts';
import { rigOf } from '../../characters/rig.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { D2R, V3, angDeg, fbm, lerp, toonMat, unit, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { ll, walker } from '../../engine/walkers.ts';
import { me, npc } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

export default async function build(k: Kit): Promise<WorldDef> {
  k.setSeed(81);
  const { B, Cy, Sp, G, rnd, pick, sign, dyn } = k;
  const CR = ([[20, 10, 9], [-15, 40, 7], [35, -60, 6], [-30, -20, 8], [5, 120, 10], [-40, 160, 7], [50, 80, 5], [0, -120, 8], [-55, -90, 9]] as const).map(([a, b, r]) => [unit(a, b), r] as const);
  const W = k.world(6, (v, lat, lon) => {
    if (lat > 0 && lat < 14 && Math.abs(lon) < 27) return 0xb7b9c2;
    for (const [c, r] of CR) { const d = angDeg(v, c); if (d < r * 0.7) return 0x6f6a7c; if (d < r) return 0x9a95a8; }
    return fbm(v.x * 4, v.y * 4, v.z * 4) > 0.55 ? 0x8d889c : 0x7f7a8e;
  }, k.scene, 7);
  W.noSky = true;
  await breathe();
  // the dish
  const dish = dyn(G()), beamM = k.basic(0x9ff0ff, { transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  let shout = 0;
  const rings: { o: THREE.Mesh; m: THREE.MeshBasicMaterial; k: number }[] = [];
  {
    const g = k.nocol(G()); Cy(0.18, 0.3, 1.6, 0xdfe3ea, 0, 0, 0, g, 10); B(0.8, 0.25, 0.8, 0xbfc5cf, 0, 0, 0, g); B(0.18, 0.4, 0.05, 0x3a3f4a, 0, 0.3, 0.26, g); dish.position.y = 1.75; g.add(dish);
    const cup = k.mesh(new THREE.SphereGeometry(1.2, 22, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), toonMat({ color: 0xf4f6f9, side: THREE.DoubleSide }), dish); cup.rotation.x = Math.PI; cup.position.y = 1.2;
    Cy(0.03, 0.03, 1, 0x9aa0aa, 0, 0, 0, dish, 6); Sp(0.09, LAMPM, 0, 1.02, 0, dish, 1); for (let i = 0; i < 3; i++) { const a = i * 2.1, s = Cy(0.015, 0.015, 1.05, 0x9aa0aa, Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35, dish, 4); s.rotation.set(-Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.12, 22, 16, 1, true), beamM); beam.position.y = 12; dish.add(beam); k.nopass(beam);
    for (let i = 0; i < 4; i++) { const m = k.basic(0x9ff0ff, { transparent: true, opacity: 0, depthWrite: false }), o = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.03, 4, 32), m); o.rotation.x = Math.PI / 2; dish.add(o); k.nopass(o); rings.push({ o, m, k: i / 4 }); }
    W.put(g, 13, -16, { face: [0, -16] });
    const ping = k.burst(dish, { cols: [0x9ff0ff, 0xffffff, 0xc9b8ff], n: 26, up: 2.6, wide: 1.4, fall: 0.5, size: 0.05 }); ping.o.position.y = 1.1;
    k.surprise(k.spot(g, 1.6, 0.9, 1.6, 0, 2.4, 0), 'Send a signal', 2.6, (p) => { shout = Math.sin(p * Math.PI); ping(p); }, { glint: [0.7, -0.1, 0.9], size: 1.4 });
  }
  await breathe();
  // the contact wall
  const user = (u: string) => u.replace(/\/$/, '').split('/').pop()!;
  const panels: [string, string, string][] = [
    ['Email', contact.email, `mailto:${contact.email}`],
    ['GitHub', `github.com/${user(contact.github)}`, contact.github],
    ['LinkedIn', profile.name, contact.linkedin],
    ['Instagram', `@${user(contact.instagram)}`, contact.instagram],
    ['Résumé', 'Download PDF', contact.resume],
  ];
  {
    const g = k.nocol(G());
    B(2.9, 1.55, 0.9, 0xc9cdbf, 0, 0, 0, g); B(3.02, 0.08, 1.02, 0x8fb0c4, 0, 1.55, 0, g); B(2.92, 0.1, 0.92, 0x4f9c95, 0, 0, 0, g);
    for (let i = 0; i < 9; i++) Sp(0.035, LAMPM, -1.36 + i * 0.34, 1.6, 0.52, g, 1);
    Cy(0.16, 0.2, 0.3, 0xbfc5cf, -1, 1.63, -0.1, g, 10); Cy(0.015, 0.015, 0.8, 0x9aa0aa, 1.1, 1.63, -0.1, g, 4); Sp(0.05, k.neon(0xff4a4a), 1.1, 2.45, -0.1, g, 1);
    panels.forEach(([a, b, href], i) => {
      const top = i < 3, s = sign([a, b], 0.86, 0.5, { size: 78, fg: ['#c4564a', '#2b3236', '#2b6aa8', '#a8447a', '#2b8a7e'][i]!, sub: '#3b4a4f', pw: 460 }, g);
      s.position.set((top ? i - 1 : i - 3.5) * 0.94, top ? 0.88 : 0.24, 0.49);
      k.tappable(s, `${a}: ${b}`, href);
    });
    k.pointLight(g, 1.5, 3.5, 0xffe2b0, 0, 1.3, 1.3); 
    W.put(g, 9.5, 7, { face: [0, 7] });
  }
  const blinks = ([[15, 20], [17, -2], [6, -28]] as const).map(([a, b], i) => { const g = k.nocol(G()), h = 1.7 + i * 0.3; Cy(0.03, 0.045, h, 0x9aa0aa, 0, 0, 0, g, 6); B(0.4, 0.03, 0.03, 0x9aa0aa, 0, h * 0.7, 0, g); B(0.28, 0.03, 0.03, 0x9aa0aa, 0, h * 0.82, 0, g); const l = dyn(Sp(0.06, k.basic(0xff4a4a), 0, h + 0.05, 0, g, 1)); W.put(g, a, b); return l; });
  for (const [a, b] of [[3, -7], [3, -3], [5, 24]] as const) { const g = G(); B(0.05, 0.4, 0.05, 0x9aa0aa, 0, 0, 0, g); const p = B(0.6, 0.03, 0.4, 0x2f4a6a, 0, 0.4, 0, g); p.rotation.x = 0.5; W.put(g, a + 8, b * 1.2, { face: [0, b] }); }
  const rover = dyn(G()); B(0.5, 0.16, 0.34, 0xdfe3ea, 0, 0.1, 0, rover); B(0.16, 0.16, 0.16, 0xdcaa3e, 0.12, 0.26, 0, rover); B(0.3, 0.02, 0.3, 0x2f4a6a, -0.1, 0.3, 0, rover); for (const [x, z] of [[-0.18, 0.18], [0.18, 0.18], [-0.18, -0.18], [0.18, -0.18]] as const) { const w = Cy(0.07, 0.07, 0.05, 0x333333, x, 0, z, rover, 10); w.rotation.x = Math.PI / 2; w.position.y = 0.07; } W.g.add(rover);
  let hop = 0;
  k.surprise(rover, 'Make the rover hop', 1.6, (p) => { hop = p; }, { pad: 0.35, glint: [0.2, 0.5, 0.1] });
  for (let i = 0; i < 40; i++) { const la = -70 + rnd() * 140, lo = -180 + rnd() * 360; if (la > -4 && la < 20 && Math.abs(lo) < 34) continue; const g = G(); Sp(0.15 + rnd() * 0.35, pick([0x6f6a7c, 0x8d889c, 0x5f5a6c]), 0, 0.05, 0, g, 0); W.put(g, la, lo); }
  await breathe();
  // the comet tail: one instanced draw
  const TN = 180, tail = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), k.basic(0xffffff, { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), TN), bits = Array.from({ length: TN }, () => ({ k: rnd(), o: new V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5), s: 0.6 + rnd() }));
  bits.forEach((_, i) => tail.setColorAt(i, new THREE.Color(pick([0x9ff0ff, 0xffffff, 0xc9b8ff])))); tail.frustumCulled = false; k.scene.add(tail); k.nopass(tail);
  const TD = new V3(-1, 0.25, -0.6).normalize(), m4 = new THREE.Matrix4(), tv = new V3(), q0 = new THREE.Quaternion(), sv = new V3();
  await breathe();
  // the quiet way home
  { const s = sign('Back to the star', 0.62, 0.16, { size: 64, fg: '#3b4a4f', pw: 420, post: 0.22 }, null); W.put(s, 0.5, 12.4, { face: [-10, 11] }); k.tappable(s, 'Back to the star', undefined, () => k.actions.home?.()); }

  const hero = walker(k.walkers, W, me(k), 1);
  npc(k, W, [ll(1, 18), ll(2, 27), ll(5, 30)], { look: { top: 0x7a8fb8 } });
  let fire = 0, firing = false, rl = 0;
  k.onUpdate((dt, t) => {
    const e = 1 - Math.exp(-dt * 3);
    dish.rotation.y = firing ? lerp(dish.rotation.y, 0, e) : Math.sin(t * 0.3) * 0.6;
    dish.rotation.x = lerp(dish.rotation.x, shout ? 0.75 : firing ? -0.2 : 0.35, e);
    fire = lerp(fire, firing ? 1 : 0, e * 0.8);
    const glow = Math.min(1, fire + shout);
    beamM.opacity = glow * (0.3 + Math.sin(t * 8) * 0.05 + shout * 0.3);
    for (const r of rings) { r.k = (r.k + dt * 0.35 * (1 + shout * 1.5)) % 1; r.o.position.y = 1.2 + r.k * 12; r.o.scale.setScalar(1 + r.k * 1.5); r.m.opacity = glow * (1 - r.k); }
    blinks.forEach((b, i) => { b.visible = Math.sin(t * 3 + i * 2) > 0; });
    rl = (rl + dt * 8) % 360;
    const at = (l: number) => unit(-12 + Math.sin(l * D2R * 3) * 3, l), n = at(rl);
    rover.position.copy(n).multiplyScalar(6); W.orient(rover, n, at(rl + 3)); rover.rotateY(-Math.PI / 2 + hop * Math.PI * 2); rover.position.addScaledVector(n, Math.sin(hop * Math.PI) * 0.7);
    bits.forEach((b, i) => { b.k = (b.k + dt * 0.08) % 1; tv.copy(TD).multiplyScalar(5 + b.k * 30).addScaledVector(b.o, 0.3 + b.k * 1.4); tail.setMatrixAt(i, m4.compose(tv, q0, sv.setScalar(b.s * Math.sin(Math.min(1, b.k * 6) * 1.57) * (1 - b.k) * 2.2))); });
    tail.instanceMatrix.needsUpdate = true;
  });
  const wave = (v: boolean) => { rigOf(hero.p).wave = v; };
  const phases: Phase[] = [
    { space: true, at: [16, -10], dist: 3.2, sr: 'Signal Asteroid, at the edge of the system: a cratered rock with a comet tail and a big dish.', on: () => { firing = false; wave(false); hero.place(ll(1, -26), unit(3, -17)); } },
    { who: hero, cam: { up: 0.6, lookUp: 1.25, back: 1.9 }, sr: 'The dish swings up and fires a signal into space.', on: () => { firing = true; wave(false); hero.place(ll(1, -26)); hero.go([ll(3, -17)], () => { hero.face = unit(13, -16); }); } },
    { who: hero, cam: { yaw: 0, back: 1.7, up: 0.85, side: 0.35, tall: 1.8 }, sr: `Say hello: ${panels.map(([a, b]) => `${a}, ${b}`).join('; ')}.`, on: () => { firing = true; wave(false); hero.place(ll(3, -17)); hero.go([ll(3, -14), ll(-3, 0), ll(-4.5, 6)], () => { hero.face = unit(9.5, 7); }); } },
    { who: hero, cam: { yaw: 180, back: 1.7, up: 0.7, side: -0.12 }, sr: `${profile.name.split(' ')[0]} turns around and waves goodbye. Thanks for visiting.`, on: () => { firing = true; wave(false); hero.place(ll(-4.5, 6)); hero.go([ll(-1, 7)], () => { hero.face = unit(-16, 7); wave(true); }); } },
  ];
  return { main: W, phases };
}
