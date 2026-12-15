/**
 * Mars → Projects. Client work lands as rover bases on the surface (no
 * screenshots: they would reveal names); personal projects orbit as
 * satellites carrying their screenshots. Tap one to open its card.
 */
import * as THREE from 'three';
import { bodyDef } from '../space/bodies.ts';
import { featuredProjects } from '../ui/sections.ts';
import type { Panel } from '../ui/card3d.ts';
import { Carousel, flat, glowSprite, Hover, latLon, makeSection, mesh, pager } from './common.ts';
import { projectCard, shot } from './card-bits.ts';
import type { Layout, SectionFactory } from './types.ts';

const SPOTS = [[18, -40], [-12, 20], [30, 80], [-25, 140], [8, -120], [40, 10], [-35, -70]] as const;

function base(s: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(s * 0.55, s * 0.6, s * 0.06, 8), flat(0x8a8f98)));
  const dome = mesh(new THREE.SphereGeometry(s * 0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat(0xe8ecf2, { metalness: 0.2 }), 0, s * 0.03, 0);
  g.add(dome);
  g.add(mesh(new THREE.BoxGeometry(s * 0.22, s * 0.14, s * 0.36), flat(0xc9cdd4), s * 0.4, s * 0.08, 0));
  const mast = mesh(new THREE.CylinderGeometry(s * 0.015, s * 0.015, s * 0.5, 4), flat(0xcccccc), -s * 0.3, s * 0.25, 0);
  g.add(mast);
  const light = glowSprite(s * 0.45);
  light.position.set(-s * 0.3, s * 0.52, 0);
  g.add(light);
  g.userData.light = light;
  return g;
}

function sat(s: number, tex: THREE.Texture | null): THREE.Group {
  const g = new THREE.Group();
  const frame = flat(0xdfe3ea, { metalness: 0.4 });
  if (tex) {
    const w = s * 1.6, h = w * 9 / 16;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8, toneMapped: false }));
    screen.position.z = s * 0.06;
    g.add(mesh(new THREE.BoxGeometry(w + s * 0.08, h + s * 0.08, s * 0.08), frame), screen);
  } else {
    g.add(mesh(new THREE.BoxGeometry(s * 0.5, s * 0.5, s * 0.5), frame));
  }
  const pm = flat(0x34507f, { metalness: 0.5, roughness: 0.3, emissive: 0x0a1428 });
  g.add(mesh(new THREE.BoxGeometry(s * 0.7, s * 0.02, s * 0.3), pm, s * 1.25, 0, -s * 0.05), mesh(new THREE.BoxGeometry(s * 0.7, s * 0.02, s * 0.3), pm, -s * 1.25, 0, -s * 0.05));
  return g;
}

const mars: SectionFactory = (ctx) => {
  const r = bodyDef('mars').r;
  const list = featuredProjects();
  const texs = new Map<string, THREE.Texture>();
  const hover = new Hover();
  const things: THREE.Object3D[] = [];
  let current = 0;
  let carousel: Carousel | null = null;
  const personal = list.map((p, i) => ({ p, i })).filter((x) => x.p.kind === 'personal');

  const fill = (i: number) => (p: Panel) => {
    const pr = list[i]!;
    projectCard(p, pr, texs.get(pr.id) ?? null, pager(list.length, i, (j) => { void select(j); }));
  };
  function select(i: number, L?: Layout): Promise<void> {
    current = i;
    hover.selected = things[i] ?? null;
    const ci = personal.findIndex((x) => x.i === i);
    if (ci >= 0) carousel?.bringToFront(ci);
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    async props() {
      await Promise.all(list.filter((p) => p.images[0]).map(async (p) => texs.set(p.id, await shot(ctx.base, p.images[0]!))));
      const root = new THREE.Group();
      const bases: THREE.Group[] = [];
      const pickables = list.map((pr, i) => {
        let obj: THREE.Group;
        if (pr.kind === 'work') {
          obj = base(0.3);
          const [lat, lon] = SPOTS[bases.length % SPOTS.length]!;
          latLon(lat, lon, r * 0.99, obj.position);
          obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), obj.position.clone().normalize());
          bases.push(obj);
        } else {
          obj = sat(0.36, texs.get(pr.id) ?? null);
        }
        things[i] = obj;
        return { object: obj, label: pr.title, onTap: () => { ctx.click(); void select(i); }, onHover: hover.track(obj) };
      });
      carousel = new Carousel(personal.map((x) => things[x.i]!), r * 2.05, 0.3, 0.12);
      root.add(carousel.group);
      return {
        root, pickables, extent: 2.7,
        onOpen() { bases.forEach((b) => ctx.body!.spin.add(b)); },
        onClose() { bases.forEach((b) => b.removeFromParent()); },
        rotate(dx) { carousel!.drag(dx); return true; },
        update(dt, t) {
          carousel!.update(dt, ctx.reducedMotion);
          hover.update(dt);
          bases.forEach((b, k) => { (b.userData.light as THREE.Sprite).material.opacity = 0.5 + 0.5 * Math.sin(t * 3 + k); });
        },
      };
    },
    card(_h, L) { return select(current, L); },
  });
  return sec;
};
export default mars;
