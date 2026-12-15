/**
 * Uranus → Sports. Small objects orbit the tilted giant: a generic open-wheel
 * race car (plain, no team livery), a snooker ball, a pool ball and a bowling
 * pin. Driver names appear as plain text only.
 */
import * as THREE from 'three';
import { sports } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import type { Panel } from '../ui/card3d.ts';
import { Carousel, flat, Hover, makeSection, mesh, pager } from './common.ts';
import { body, bullet, eyebrow, title } from './card-bits.ts';
import type { Layout, SectionFactory } from './types.ts';

function raceCar(s: number): THREE.Group {
  const g = new THREE.Group();
  const paint = flat(0xe6e8ec, { metalness: 0.3, roughness: 0.4 });
  const dark = flat(0x1d1f24, { roughness: 0.8 });
  const nose = new THREE.ConeGeometry(s * 0.12, s * 0.9, 4);
  nose.rotateZ(-Math.PI / 2); nose.rotateX(Math.PI / 4); nose.scale(1, 0.7, 1);
  g.add(mesh(nose, paint, s * 0.65, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.8, s * 0.16, s * 0.3), paint, -0.05 * s, 0.02 * s, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.5, s * 0.14, s * 0.52), paint, -0.1 * s, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.12, s * 0.1, s * 0.14), dark, 0.12 * s, 0.13 * s, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.1, s * 0.03, s * 0.75), dark, 1.08 * s, -0.04 * s, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.16, s * 0.04, s * 0.6), dark, -0.62 * s, 0.24 * s, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 0.04, s * 0.22, s * 0.04), dark, -0.6 * s, 0.12 * s, 0));
  const wheel = new THREE.CylinderGeometry(s * 0.14, s * 0.14, s * 0.13, 10);
  wheel.rotateX(Math.PI / 2);
  for (const [x, z, k] of [[0.62, 0.33, 0.9], [0.62, -0.33, 0.9], [-0.45, 0.36, 1.1], [-0.45, -0.36, 1.1]] as const) {
    const w = mesh(wheel, dark, x * s, 0, z * s);
    w.scale.set(k, k, 1);
    g.add(w);
  }
  g.rotation.y = -0.5;
  return g;
}

function snooker(s: number): THREE.Mesh {
  return mesh(new THREE.IcosahedronGeometry(s * 0.3, 2), flat(0xb3121b, { roughness: 0.25, metalness: 0.1, flatShading: false }));
}

function poolBall(s: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(s * 0.3, 20, 14), flat(0xf3efe6, { roughness: 0.25, flatShading: false })));
  g.add(mesh(new THREE.SphereGeometry(s * 0.302, 20, 14, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.4), flat(0xf2b316, { roughness: 0.25, flatShading: false })));
  g.rotation.set(0.4, 0, 0.3);
  return g;
}

function bowlingPin(s: number): THREE.Group {
  const pts = [[0, 0], [0.1, 0], [0.16, 0.1], [0.2, 0.3], [0.15, 0.55], [0.08, 0.7], [0.075, 0.78], [0.11, 0.9], [0.09, 1.0], [0, 1.04]].map(([x, y]) => new THREE.Vector2(x! * s, y! * s));
  const g = new THREE.Group();
  const pin = mesh(new THREE.LatheGeometry(pts, 14), flat(0xf4f2ee, { roughness: 0.3, flatShading: false }), 0, -0.5 * s, 0);
  g.add(pin);
  for (const y of [0.66, 0.72]) g.add(mesh(new THREE.CylinderGeometry(s * 0.083, s * 0.09, s * 0.025, 14), flat(0xc0192a), 0, (y - 0.5) * s, 0));
  g.rotation.z = 0.25;
  return g;
}

const ITEMS = [{ name: 'Formula 1', line: sports.f1.line }, ...sports.others];

const uranus: SectionFactory = (ctx) => {
  const r = bodyDef('uranus').r;
  const hover = new Hover();
  let carousel: Carousel | null = null;
  let current = 0;

  const fill = (i: number) => (p: Panel) => {
    const it = ITEMS[i]!;
    eyebrow(p, 'Sports I follow');
    title(p, it.name, 24);
    body(p, it.line, 10);
    if (i === 0) {
      eyebrow(p, 'Drivers I follow', 18);
      sports.f1.drivers.forEach((d) => bullet(p, d));
    }
    p.buttons(pager(ITEMS.length, i, (j) => { void select(j); }), 18);
  };
  function select(i: number, L?: Layout): Promise<void> {
    current = i;
    carousel?.bringToFront(i);
    hover.selected = carousel?.items[i] ?? null;
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    props() {
      const s = r * 0.55;
      const objs: THREE.Object3D[] = [raceCar(s * 1.1), snooker(s), poolBall(s), bowlingPin(s * 1.1)];
      carousel = new Carousel(objs, r * 1.65, 0.35, 0.1);
      carousel.angle = Math.PI / 2;
      const root = new THREE.Group();
      root.add(carousel.group);
      return {
        root, extent: 2.1,
        pickables: objs.map((o, i) => ({ object: o, label: ITEMS[i]!.name, onTap: () => { ctx.click(); void select(i); }, onHover: hover.track(o) })),
        rotate(dx) { carousel!.drag(dx); return true; },
        update(dt) {
          carousel!.update(dt, ctx.reducedMotion);
          hover.update(dt);
          objs.forEach((o, i) => { if (i > 0) o.rotation.y += dt * 0.6; });
        },
      };
    },
    card(_h, L) { return select(current, L); },
  });
  return sec;
};
export default uranus;
