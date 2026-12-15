/**
 * Asteroid belt → More projects. A loose cluster of rocks drifts in front of
 * the belt; tap one and it is pulled close while its card opens.
 */
import * as THREE from 'three';
import { moreProjects } from '../ui/sections.ts';
import type { Panel } from '../ui/card3d.ts';
import { flat, Hover, makeSection, pager } from './common.ts';
import { projectCard, shot } from './card-bits.ts';
import { mulberry32 } from '../utils/noise.ts';
import type { Layout, SectionFactory } from './types.ts';

function rock(seed: number, s: number): THREE.Mesh {
  const rnd = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(s, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const bumps = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = bumps.get(key);
    if (k === undefined) { k = 0.75 + rnd() * 0.45; bumps.set(key, k); }
    v.multiplyScalar(k);
    v.y *= 0.8;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const shade = 0.42 + rnd() * 0.2;
  return new THREE.Mesh(g, flat(new THREE.Color(shade, shade * 0.95, shade * 0.9), { roughness: 0.95 }));
}

const belt: SectionFactory = (ctx) => {
  const list = moreProjects();
  const texs = new Map<string, THREE.Texture>();
  const hover = new Hover();
  const rocks: THREE.Mesh[] = [];
  const home: THREE.Vector3[] = [];
  let current = 0;

  const fill = (i: number) => (p: Panel) => {
    projectCard(p, list[i]!, texs.get(list[i]!.id) ?? null, pager(list.length, i, (j) => { void select(j); }));
  };
  function select(i: number, L?: Layout): Promise<void> {
    current = i;
    hover.selected = rocks[i] ?? null;
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    async props() {
      await Promise.all(list.filter((p) => p.images[0]).map(async (p) => texs.set(p.id, await shot(ctx.base, p.images[0]!))));
      const root = new THREE.Group();
      const n = list.length;
      const pickables = list.map((pr, i) => {
        const m = rock(31 + i * 17, 0.28 + (i % 3) * 0.06);
        const a = (i / n) * Math.PI * 2;
        const p = new THREE.Vector3(Math.cos(a) * 1.7, Math.sin(a) * 1.25, Math.sin(a * 2) * 0.4);
        home.push(p);
        m.position.copy(p);
        m.rotation.set(i, i * 2, 0);
        root.add(m);
        rocks.push(m);
        return { object: m, label: pr.title, onTap: () => { ctx.click(); void select(i); }, onHover: hover.track(m) };
      });
      let spin = 0;
      return {
        root, pickables, extent: 1.6,
        rotate(dx) { spin += dx * 0.004; return true; },
        update(dt, t) {
          hover.update(dt);
          spin *= Math.pow(0.05, dt);
          root.rotation.z += spin + (ctx.reducedMotion ? 0 : dt * 0.03);
          rocks.forEach((m, i) => {
            const goal = i === current ? new THREE.Vector3(0, 0, 1.6).applyAxisAngle(new THREE.Vector3(0, 0, 1), -root.rotation.z) : home[i]!;
            m.position.lerp(goal, Math.min(1, dt * 3));
            m.rotation.x += dt * (0.2 + (i % 4) * 0.05);
            m.rotation.y += dt * 0.15;
            m.position.y += Math.sin(t + i) * 0.0008;
          });
        },
      };
    },
    card(_h, L) { return select(current, L); },
  });
  return sec;
};
export default belt;
