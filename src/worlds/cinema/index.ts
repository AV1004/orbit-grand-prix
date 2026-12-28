/**
 * Arcade Asteroid: an asteroid shaped like an arcade cabinet. The screen is a
 * drive-in showing original posters (motifs from portfolio.ts, titles as
 * text), the control panel is the car park, and a glass lift rides up to the
 * arcade hall, whose cabinets show pixel-art versions of the game posters.
 */
import * as THREE from 'three';
import { favourites, type Favourite } from '../../content/portfolio.ts';
import { rigOf } from '../../characters/rig.ts';
import type { Phase } from '../../engine/camera.ts';
import { LAMPM } from '../../engine/core.ts';
import { V3, lerp, toonMat, type Kit } from '../../engine/kit.ts';
import type { WorldDef } from '../../engine/runner.ts';
import { text } from '../../engine/text.ts';
import { P, walkerP } from '../../engine/walkers.ts';
import { posterSVG } from '../../ui/posters.ts';
import { me, npcP } from '../common.ts';
import { breathe } from '../../engine/breathe.ts';

/** Rasterise one of the site's own SVG posters. */
function svgImage(fav: Favourite, i: number): Promise<HTMLImageElement> {
  const svg = posterSVG(fav, i).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" ');
  const im = new Image();
  im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return im.decode().then(() => im);
}

export default async function build(k: Kit): Promise<WorldDef> {
  const { films, games } = favourites;
  const [filmArt, gameArt] = await Promise.all([Promise.all(films.map(svgImage)), Promise.all(games.map((g, i) => svgImage(g, films.length + i)))]);
  k.setSeed(51);
  const { B, Cy, Co, Sp, G, rnd, sign, dyn } = k;
  const W = k.pathWorld(7.5), PINK = k.neon(0xff5fd2), CYAN = k.neon(0x4fe3ff);
  await breathe();
  // the cabinet
  B(6, 7, 4, 0x4a3570, 0, -2, 0, W.g); B(6.2, 0.25, 4.2, 0x2d2140, 0, 5, 0, W.g);
  { const c = Co(3.6, 4.5, 0x5a4a6a, 0, 0, 0, W.g, 9); c.rotation.x = Math.PI; c.position.y = -4.25; const c2 = Co(2, 2.6, 0x4a3a5a, 0, 0, 0, W.g, 8); c2.rotation.x = Math.PI; c2.position.set(1.4, -4.8, 1); }
  for (const x of [-3.02, 3.02]) for (let i = 0; i < 6; i++) B(0.04, 0.16, 3.4, i % 2 ? PINK : CYAN, x, -1.6 + i * 1.1, 0, W.g).rotation.x = 0.25;
  { const g = G(); B(6, 0.9, 0.5, 0x2d2140, 0, 0, 0, g); const s = sign('Drive-in & Arcade', 5.2, 0.62, { size: 150, bg: '#140c22', fg: '#ff8ad8', pw: 1400, frame: 0x140c22 }, g); s.position.set(0, 0.14, 0.26); for (let i = 0; i < 22; i++) for (const y of [0.05, 0.85]) Sp(0.035, LAMPM, -2.8 + i * 0.267, y, 0.27, g, 0); W.at(g, 0, 4.15, 2.0); }
  await breathe();
  // the big screen
  B(5.1, 3.2, 0.12, 0x111018, 0, 0.8, 2.02, W.g);
  const SW = 4.8, SH = 2.9, slides = films.map((f, i) => {
    const g = dyn(G(W.g)); g.position.set(0, 2.4, 2.09);
    const tex = k.canvasTex(1024, 619, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, f.palette[0]); gr.addColorStop(1, f.palette[1]); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = `${f.palette[0]}aa`; c.fillRect(0, 0, w, h);
      c.drawImage(filmArt[i]!, 40, 24, 380, 570);
      c.fillStyle = f.palette[2]; c.fillRect(500, 420, 420, 6);
    }, f.palette[0]);
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex })));
    const [r, gg, b] = [1, 3, 5].map((o) => parseInt(f.palette[2].slice(o, o + 2), 16)) as [number, number, number];
    const t = text(f.title, 0.34, { color: r + gg + b > 300 ? f.palette[2] : '#f4efe6', maxWidth: 2.1, anchorX: 'left', align: 'left' }); t.position.set(-0.02, 0.12, 0.012); g.add(t); k.nopass(t);
    g.visible = i === 0;
    return g;
  });
  await breathe();
  // light spilling from the screen
  k.pointLight(W.g, 1.6, 6, 0xc9b8ff, 0, 2, 3.4);
  await breathe();
  // the control panel: car park, joystick, buttons
  B(6, 0.6, 3.6, 0x3a2a5a, 0, -0.6, 3.8, W.g); B(6.1, 0.05, 3.7, 0x6a5a8a, 0, -0.045, 3.8, W.g);
  for (let i = 0; i < 6; i++) B(0.04, 0.012, 0.9, 0xf2efe6, -1.5 + i * 0.6, 0, 3.4, W.g);
  { const g = k.nocol(G()); Cy(0.5, 0.55, 0.2, 0x1d1530, 0, 0, 0, g, 20); Cy(0.08, 0.08, 1.1, 0x9aa0aa, 0, 0.2, 0, g, 8); Sp(0.32, 0xd8343f, 0, 1.4, 0, g, 2); W.at(g, -2.35, 0, 4.6); }
  for (const [x, z, c] of [[1.9, 4.6, 0xd8343f], [2.55, 4.9, 0x3f6fb8], [2.45, 4.1, 0xdcaa3e]] as const) { Cy(0.32, 0.32, 0.12, 0x1d1530, x, 0, z, W.g, 20); Cy(0.26, 0.26, 0.1, c, x, 0.12, z, W.g, 20); }
  const car = (c: number) => { const g = k.nocol(G()); B(0.46, 0.16, 0.8, c, 0, 0.07, 0, g); B(0.38, 0.16, 0.42, 0x2f3d48, 0, 0.23, -0.05, g); B(0.36, 0.03, 0.36, c, 0, 0.38, -0.05, g); for (const x of [-0.16, 0.16]) { B(0.07, 0.05, 0.02, LAMPM, x, 0.13, 0.4, g); B(0.07, 0.04, 0.02, k.neon(0xff4a4a), x, 0.13, -0.4, g); } for (const [x, z] of [[-0.2, 0.26], [0.2, 0.26], [-0.2, -0.26], [0.2, -0.26]] as const) { const w = Cy(0.08, 0.08, 0.05, 0x111111, x, 0, z, g, 10); w.rotation.z = Math.PI / 2; w.position.y = 0.08; } return g; };
  ([[-1.2, 3.4, 0xc4564a], [-0.6, 3.4, 0x4f9c95], [0.6, 3.4, 0xdcaa3e], [1.2, 3.4, 0x8fb0c4]] as const).forEach(([x, z, c]) => W.at(car(c), x, 0, z, 180));
  { const g = k.nocol(G()); for (let i = 0; i < 6; i++) B(0.12, 0.6, 0.5, i % 2 ? 0xf2efe6 : 0xc4564a, -0.3 + i * 0.12, 0, 0, g); B(0.8, 0.05, 0.6, 0xdcaa3e, 0, 0.6, 0, g); for (let i = 0; i < 14; i++) Sp(0.06, 0xfff4cf, (rnd() - 0.5) * 0.5, 0.7 + rnd() * 0.12, (rnd() - 0.5) * 0.35, g, 0); const s = sign('Popcorn', 0.6, 0.18, { size: 70, fg: '#c4564a', pw: 320 }, g); s.position.set(0, 0.28, 0.27); W.at(g, 2.4, 0, 2.7, 0);
    const pop = k.burst(g, { cols: [0xfff4cf, 0xffffff, 0xffe28a], n: 30, up: 0.95, wide: 0.7, size: 0.05 }); pop.o.position.set(0, 0.72, 0);
    k.surprise(g, 'Pop the popcorn', 2, pop, { pad: 0.15, glint: [0.35, 0.85, 0.35] }); }
  for (const [x, z] of [[-2.8, 2.6], [2.85, 5.4]] as const) { const g = k.lampPost(true); W.at(g, x, 0, z, x > 0 ? 180 : 0); }
  await breathe();
  // glass lift
  { const lift = k.mesh(new THREE.CylinderGeometry(0.42, 0.42, 5.4, 16, 1, true), toonMat({ color: 0x8fd0d4, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), W.g); lift.castShadow = false; lift.position.set(3.45, 2.6, 2.6); k.nopass(lift); for (const y of [0, 5.25]) Cy(0.5, 0.5, 0.08, 0x3a2a5a, 3.45, y - 0.09, 2.6, W.g, 16); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; Cy(0.02, 0.02, 5.3, CYAN, 3.45 + Math.cos(a) * 0.44, 0, 2.6 + Math.sin(a) * 0.44, W.g, 6); } B(0.9, 0.06, 1.2, 0x3a2a5a, 2.95, 5.17, 1.9, W.g); }
  const pad = dyn(G()); Cy(0.38, 0.38, 0.05, 0xdcaa3e, 0, -0.05, 0, pad, 16); W.at(pad, 3.45, 0, 2.6);
  await breathe();
  // arcade hall on the roof
  { const g = G(); B(4.6, 1.5, 0.9, 0x3a2a5a, 0, 0, 0, g); B(4.8, 0.1, 1.1, 0x2d2140, 0, 1.5, 0, g); B(4.62, 0.04, 0.92, PINK, 0, 1.38, 0, g); const s = sign('Arcade', 1.6, 0.42, { size: 150, bg: '#140c22', fg: '#ff8ad8', pw: 760, frame: 0x140c22 }, g); s.position.set(0, 1.62, 0.3); for (const x of [-1.9, 1.9]) B(0.5, 0.9, 0.03, LAMPM, x, 0.2, 0.46, g); W.at(g, -0.3, 5.25, -0.7); }
  const coins = k.burst(W.g, { cols: [0xffd9f3, 0x4fe3ff, 0xffe28a, 0xff8ad8], n: 22, geo: new THREE.BoxGeometry(1, 1, 1), up: 0.8, wide: 0.6, size: 0.04 });
  const spots = games.map((gm, i) => {
    const g = k.nocol(G()), c = [0x5a4a9a, 0x8a3a4a, 0x3a5a8a, 0x3a7a4a][i % 4]!, x = -2 + i * 1.1;
    B(0.6, 0.55, 0.5, c, 0, 0, 0, g); B(0.6, 0.75, 0.3, c, 0, 0.55, -0.1, g); B(0.6, 0.2, 0.44, c, 0, 1.3, -0.03, g); B(0.56, 0.05, 0.24, 0x1d1d24, 0, 0.55, 0.16, g);
    const tex = k.canvasTex(30, 40, (q, w, h) => { q.imageSmoothingEnabled = true; q.drawImage(gameArt[i]!, 0, 0, w, h + 5); }, gm.palette[0]); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), new THREE.MeshBasicMaterial({ map: tex })); sc.position.set(0, 0.95, 0.06); g.add(sc);
    k.surprise(k.spot(g, 0.5, 0.62, 0.1, 0, 0.95, 0.08), `Play ${gm.title}`, 1.6, (p) => { sc.material.color.setScalar(p ? 1 + Math.abs(Math.sin(p * 15)) * 0.9 : 1); coins(p); }, { start: () => coins.place(g, 0, 1, 0.12), glint: [0.24, 0.3, 0.1], size: 0.8 });
    Cy(0.012, 0.012, 0.08, 0x9aa0aa, -0.14, 0.6, 0.18, g, 6); Sp(0.03, 0xd8343f, -0.14, 0.69, 0.18, g, 1); for (const [bx, bc] of [[0.02, 0xdcaa3e], [0.1, 0x3f6fb8], [0.18, 0x4f9c95]] as const) Cy(0.025, 0.025, 0.02, bc, bx, 0.6, 0.18, g, 8);
    const s = sign(gm.title, 0.96, 0.2, { size: 58, bg: '#140c22', fg: '#ffd9f3', pw: 560, frame: 0x140c22 }, g); s.position.set(0, 1.54, 0.08);
    k.glow(g, 0.5, 0, 0.02, 0.45, 0xb8a1ff);
    W.at(g, x, 5.25, 0.55);
    return x;
  });
  await breathe();
  // little ships
  const ships = Array.from({ length: 6 }, (_, i) => { const s = dyn(G()), m = i % 2 ? PINK : CYAN; B(0.36, 0.1, 0.2, m, 0, 0, 0, s); B(0.12, 0.1, 0.42, m, -0.1, 0, 0, s); B(0.1, 0.1, 0.1, 0xf2efe6, 0.05, 0.1, 0, s); W.g.add(s); return { s, a: i * 1.05, r: 6 + (i % 3), y: -1 + i * 1.1 }; });
  npcP(k, W, [P(-1.8, 0, 2.7), P(1.5, 0, 2.7)], { look: { top: 0xdcaa3e } });
  npcP(k, W, [P(-2.2, 5.25, 1.7), P(1.4, 5.25, 1.75)], { look: { top: 0x7a8fb8, kid: true } });
  const hero = walkerP(k.walkers, W, me(k), 1.1);
  let fi = 0, ft = 0;
  k.onUpdate((dt) => {
    ft += dt;
    if (ft > 3.6) { ft = 0; slides[fi]!.visible = false; fi = (fi + 1) % slides.length; slides[fi]!.visible = true; }
    for (const o of ships) { o.a += dt * 0.4; o.s.position.set(Math.cos(o.a) * o.r, o.y + Math.sin(o.a * 2) * 0.4, Math.sin(o.a) * o.r); o.s.rotation.y = -o.a - Math.PI / 2; }
    const my = hero.p.position;
    pad.position.y = Math.abs(my.x - 3.45) < 0.3 && Math.abs(my.z - 2.6) < 0.3 ? my.y : lerp(pad.position.y, 0, 0.05);
  });
  const type = (v: boolean) => { rigOf(hero.p).type = v; };
  const phases: Phase[] = [
    { space: true, at: [15, -58], dist: 2.8, sr: 'Arcade Asteroid: a giant arcade cabinet with a drive-in cinema for a screen.', on: () => { type(false); hero.place(P(0, 0, 5.4), new V3(0, 0, 2)); } },
    { who: hero, cam: { up: 0.75, lookUp: 1.5, ahead: 2.5, back: 1.9, side: 0.1, tall: 2.5 }, sr: `The drive-in. Favourite films, with original posters: ${films.map((f) => f.title).join(', ')}.`, on: () => { type(false); hero.place(P(0, 0, 5.4)); hero.go([P(0, 0, 4.4)], () => { hero.face = new V3(0, 0, 2); }); } },
    { who: hero, sr: 'Past the popcorn cart and up the glass lift.', on: () => { type(false); hero.place(P(0, 0, 4.4)); hero.go([P(1.9, 0, 3.4), P(3, 0, 3.1), P(3.45, 0, 2.6), P(3.45, 5.25, 2.6, { ride: true }), P(2.7, 5.25, 1.7), P(2.2, 5.25, 1.6)]); } },
    { who: hero, cam: { yaw: -10, up: 1, lookUp: 0.95, back: 1.9 }, sr: `The arcade. Favourite games, as original pixel art: ${games.map((g) => g.title).join(', ')}.`, on: () => { type(false); hero.place(P(2.2, 5.25, 1.6)); hero.go([P(spots[1]! + 0.1, 5.25, 1.5), P(spots[1]!, 5.25, 1.2)], () => { hero.face = new V3(spots[1]!, 5.25, 0); type(true); }); } },
  ];
  return { main: W, phases };
}
