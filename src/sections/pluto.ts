/**
 * Pluto → Food and fun facts. A thali and a samosa float beside the dwarf
 * planet (tap the samosa); facts drift around it like ice crystals, tap one
 * to read it.
 */
import * as THREE from 'three';
import { favourites } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import type { Panel } from '../ui/card3d.ts';
import { flat, Hover, makeSection, mesh } from './common.ts';
import { body, bullet, eyebrow, title } from './card-bits.ts';
import type { Layout, SectionFactory } from './types.ts';

function thali(s: number): THREE.Group {
  const g = new THREE.Group();
  const steel = flat(0xc9ced6, { metalness: 0.85, roughness: 0.25, flatShading: false });
  g.add(mesh(new THREE.CylinderGeometry(s, s * 0.96, s * 0.05, 32), steel));
  const rim = mesh(new THREE.TorusGeometry(s, s * 0.035, 6, 40), steel, 0, s * 0.03, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const bowls: [number, number, number][] = [[0xe3b23c, -0.5, 0.35], [0x6c9a3a, 0, 0.55], [0xf1e3b8, 0.5, 0.35], [0xb5372b, 0.62, -0.15]];
  for (const [c, x, z] of bowls) {
    g.add(mesh(new THREE.CylinderGeometry(s * 0.2, s * 0.16, s * 0.12, 16), steel, x * s, s * 0.08, -z * s));
    g.add(mesh(new THREE.CylinderGeometry(s * 0.17, s * 0.17, s * 0.02, 16), flat(c, { flatShading: false }), x * s, s * 0.13, -z * s));
  }
  const rice = mesh(new THREE.SphereGeometry(s * 0.26, 10, 6), flat(0xf6f3ea), -0.25 * s, s * 0.04, s * 0.35);
  rice.scale.y = 0.45;
  g.add(rice);
  for (let i = 0; i < 2; i++) g.add(mesh(new THREE.CylinderGeometry(s * 0.24, s * 0.24, s * 0.02, 20), flat(0xd9a566), 0.3 * s + i * 0.04 * s, s * 0.05 + i * s * 0.022, s * 0.3));
  return g;
}

function samosa(s: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(s, s * 1.15, 3, 1);
  geo.scale(1, 1, 0.62);
  const m = mesh(geo, flat(0xd8913a, { roughness: 0.75 }));
  m.rotation.set(0.25, 0.4, 0.1);
  return m;
}

const pluto: SectionFactory = (ctx) => {
  const r = bodyDef('pluto').r;
  const hover = new Hover();
  const facts = favourites.facts;
  let fact = -1;
  let party = 0;
  const minis: THREE.Mesh[] = [];

  const fill = () => (p: Panel) => {
    if (fact >= 0) {
      eyebrow(p, `Ice crystal ${fact + 1} of ${facts.length}`);
      title(p, 'Did you know?', 22);
      p.text(facts[fact]!, { size: 16, lineHeight: 1.5, gap: 12 });
      p.buttons([{ label: 'Another fact', onTap: () => { fact = (fact + 1) % facts.length; void show(); } }, { label: 'Food', onTap: () => { fact = -1; void show(); } }], 18);
      return;
    }
    eyebrow(p, 'Food');
    title(p, party > 0 ? 'Samosa, always samosa.' : 'What fuels the code', 22);
    favourites.food.forEach((f) => bullet(p, f));
    body(p, 'Tap an ice crystal around Pluto for a space or F1 fact.', 16);
    p.buttons([{ label: 'Show me a fact', onTap: () => { fact = Math.floor(Math.random() * facts.length); void show(); } }], 14);
  };
  const show = (L?: Layout) => sec.host.show(fill(), L);

  const sec = makeSection(ctx, {
    props() {
      const root = new THREE.Group();
      const plate = thali(r * 0.95);
      plate.position.set(-r * 2.1, -r * 0.55, 0);
      plate.rotation.set(0.85, 0.2, 0);
      const sm = samosa(r * 0.38);
      sm.position.set(r * 1.9, -r * 0.75, r * 0.2);
      root.add(plate, sm);
      // ice crystals: one per fact
      const ice = new THREE.MeshStandardMaterial({ color: 0xbfe9ff, emissive: 0x3a7fa8, emissiveIntensity: 0.9, metalness: 0.1, roughness: 0.15, flatShading: true, transparent: true, opacity: 0.88 });
      const crystals = facts.map((_, i) => {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.16, 0), ice);
        m.scale.y = 1.6;
        m.userData.a = (i / facts.length) * Math.PI * 2;
        root.add(m);
        return m;
      });
      for (let i = 0; i < 6; i++) {
        const m = samosa(r * 0.14);
        m.visible = false;
        root.add(m);
        minis.push(m);
      }
      const pickables = [
        { object: sm, label: 'Samosa', onTap: () => { ctx.click(); party = 4; fact = -1; void show(); }, onHover: hover.track(sm) },
        { object: plate, label: 'Thali', onTap: () => { ctx.click(); fact = -1; void show(); }, onHover: hover.track(plate) },
        ...crystals.map((c, i) => ({ object: c, label: `Fact ${i + 1}`, onTap: () => { ctx.click(); fact = i; void show(); }, onHover: hover.track(c) })),
      ];
      return {
        root, pickables, extent: 2.7,
        update(dt, t) {
          hover.update(dt);
          const drift = ctx.reducedMotion ? 0 : t * 0.12;
          crystals.forEach((c, i) => {
            const a = (c.userData.a as number) + drift;
            const rr = r * (1.75 + 0.25 * Math.sin(i * 1.7));
            c.position.set(Math.cos(a) * rr, Math.sin(a) * rr * 0.75 + Math.sin(t * 0.8 + i) * r * 0.08, Math.sin(a * 2) * r * 0.4);
            c.rotation.y += dt * (0.5 + (i % 3) * 0.2);
          });
          sm.rotation.y += dt * 0.5;
          // samosa party: little samosas burst out, circle and fade back
          party = Math.max(0, party - dt);
          minis.forEach((m, i) => {
            m.visible = party > 0;
            if (!m.visible) return;
            const k = Math.min(1, (4 - party) * 1.5) * Math.min(1, party);
            const a = (i / minis.length) * Math.PI * 2 + t * 2;
            m.position.set(sm.position.x + Math.cos(a) * r * 0.9 * k, sm.position.y + Math.sin(a) * r * 0.9 * k, sm.position.z);
            m.rotation.z += dt * 4;
          });
        },
      };
    },
    card(_h, L) { return show(L); },
  });
  return sec;
};
export default pluto;
