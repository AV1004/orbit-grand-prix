/**
 * Saturn → F1 and films. An original open-wheel car laps the rings nonstop,
 * trailing light. Billboards stand on the rings: a trackside board with the
 * drivers (plain text: names and numbers only), then the favourite films
 * on original illustrated posters, two per board. Each phase is one board;
 * the car keeps passing in front of it.
 */
import * as THREE from 'three';
import { favourites, sports } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { svgTexture } from '../ui/card3d.ts';
import { posterSVG } from '../ui/posters.ts';
import { disposeTree, glowSprite, mesh, worldText, type Anchor, type SceneFactory } from './kit.ts';
import { billboard, raceCar } from './models.ts';

const saturn: SceneFactory = (ctx) => {
  const def = bodyDef('saturn');
  const r = def.r;
  const body = ctx.body!;
  const root = new THREE.Group();
  body.tilt.add(root); // the ring plane: tilt-local XZ

  const BOARD_R = r * 1.55;   // boards stand on the inner ring
  const TRACK_R = r * 1.85;   // the car runs outside them
  const BW = 1.5, BH = 0.95, LEGS = 0.2;

  // ---- boards --------------------------------------------------------------------------
  interface Board { anchor: THREE.Object3D }
  const boards: Board[] = [];
  const films = favourites.films;
  const pages = Math.ceil(films.length / 2);
  const angles = Array.from({ length: 1 + pages }, (_, i) => 0.6 + i * 0.55);

  function standAt(angle: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(Math.cos(angle) * BOARD_R, 0.01, Math.sin(angle) * BOARD_R);
    g.rotation.y = Math.PI / 2 - angle; // +Z points outward
    root.add(g);
    return g;
  }

  // P1: the trackside board with the drivers
  {
    const g = standAt(angles[0]!);
    const bb = billboard(BW, BH, LEGS);
    g.add(bb.group);
    const head = worldText('DRIVERS', 0.085, { weight: 600, color: 0xffc46b, letterSpacing: 0.2 });
    head.position.set(0, BH / 2 - 0.13, 0);
    bb.face.add(head);
    sports.f1.drivers.forEach((d, i) => {
      const y = BH / 2 - 0.33 - i * 0.2;
      const num = worldText(String(d.number), 0.13, { weight: 600, color: 0x4fe3ff, anchorX: 'right', glow: true });
      num.position.set(-BW / 2 + 0.36, y, 0);
      const name = worldText(d.name, 0.09, { weight: 500, color: 0xffffff, anchorX: 'left', align: 'left' });
      name.position.set(-BW / 2 + 0.45, y, 0);
      bb.face.add(num, name);
    });
    // a chequered strip under the board
    for (let k = 0; k < 12; k++) bb.face.add(mesh(new THREE.PlaneGeometry(BW / 12, 0.05), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffffff : 0x111111, toneMapped: false }), -BW / 2 + BW / 24 + (k * BW) / 12, -BH / 2 + 0.025, 0.001));
    const anchor = new THREE.Object3D();
    anchor.position.set(0, LEGS + BH / 2, 0);
    g.add(anchor);
    boards.push({ anchor });
  }

  // P2..: film billboards, two posters each, title under each poster
  const posterTex: Promise<THREE.Texture>[] = films.map((f, i) => svgTexture(posterSVG(f, i), 400, 600));
  for (let p = 0; p < pages; p++) {
    const g = standAt(angles[p + 1]!);
    const bb = billboard(BW, BH + 0.25, LEGS, 0x7d6a55);
    g.add(bb.group);
    const pair = films.slice(p * 2, p * 2 + 2);
    pair.forEach((f, j) => {
      const x = pair.length === 1 ? 0 : (j === 0 ? -1 : 1) * BW * 0.24;
      const ph = 0.82, pw = ph * (2 / 3);
      const poster = mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ color: 0x333333, toneMapped: false }), x, 0.1, 0.002);
      bb.face.add(poster);
      void posterTex[p * 2 + j]!.then((t) => { const m = poster.material as THREE.MeshBasicMaterial; m.map = t; m.color.set(0xe6e6e6); m.needsUpdate = true; });
      const title = worldText(f.title, 0.062, { weight: 500, color: 0xffffff, maxWidth: BW * 0.46, lineHeight: 1.1, anchorY: 'top' });
      title.position.set(x, 0.1 - ph / 2 - 0.035, 0.002);
      bb.face.add(title);
    });
    const anchor = new THREE.Object3D();
    anchor.position.set(0, LEGS + (BH + 0.25) / 2, 0);
    g.add(anchor);
    boards.push({ anchor });
  }

  // ---- the car and its light trails -------------------------------------------------------------
  const car = raceCar();
  car.scale.setScalar(0.42);
  root.add(car);
  const TRAIL = 48, TRAIL_ARC = 0.7;
  const trails = [-0.07, 0.07].map(() => {
    const pos = new Float32Array(TRAIL * 3), col = new Float32Array(TRAIL * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    line.frustumCulled = false;
    root.add(line);
    return { pos, col, g };
  });
  const headGlow = glowSprite(0.5, new THREE.Color(0.6, 0.95, 1));
  root.add(headGlow);
  let carA = angles[0]! - 0.9;
  const LAP_W = 0.42; // rad/s: a lap in ~15 s

  let active = -1;

  return {
    holdSpin: false,
    anchor(i: number): Anchor | null {
      const b = boards[i];
      return b ? { obj: b.anchor, w: BW + 0.5, h: BH + 0.7, el: 16 } : null;
    },
    enter(i) { active = i; },
    leave() { active = -1; },
    update(dt, _t, near) {
      // ease off while passing the board in view, so the car crosses the shot
      let slow = 1;
      if (active >= 0) {
        const d = Math.abs(Math.atan2(Math.sin(carA - angles[active]!), Math.cos(carA - angles[active]!)));
        slow = 0.3 + 0.7 * Math.min(1, Math.max(0, (d - 0.12) / 0.5));
      }
      carA += dt * LAP_W * slow * (ctx.reducedMotion ? 0.4 : 1);
      const y = 0.012;
      car.position.set(Math.cos(carA) * TRACK_R, y, Math.sin(carA) * TRACK_R);
      car.rotation.y = -carA - Math.PI / 2; // nose (+X) along the direction of travel
      headGlow.position.copy(car.position).setY(0.15);
      headGlow.material.opacity = 0.35 + near * 0.3;
      trails.forEach((tr, side) => {
        const off = (side ? 1 : -1) * 0.07;
        for (let k = 0; k < TRAIL; k++) {
          const a = carA - 0.04 - (k / (TRAIL - 1)) * TRAIL_ARC;
          const rr = TRACK_R + off;
          tr.pos.set([Math.cos(a) * rr, y + 0.1, Math.sin(a) * rr], k * 3);
          const f = (1 - k / TRAIL) ** 1.6 * (0.6 + 0.4 * near);
          tr.col.set([1.6 * f, 0.25 * f, 0.25 * f], k * 3);
        }
        tr.g.attributes.position!.needsUpdate = true;
        tr.g.attributes.color!.needsUpdate = true;
      });
    },
    dispose() { disposeTree(root); },
  };
};

export default saturn;
