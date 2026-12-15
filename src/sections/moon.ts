/** Moon → Education + résumé. An engraved monument beside the Moon; the lunar lander carries the PDF. */
import * as THREE from 'three';
import { contact, education } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { flat, glowSprite, Hover, makeSection, mesh, worldText } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { SectionFactory } from './types.ts';

const moon: SectionFactory = (ctx) => {
  const r = bodyDef('moon').r;
  const pdf = ctx.base + contact.resume.replace(/^\//, '');
  const download = () => { ctx.click(); ctx.openUrl(pdf, true); };
  return makeSection(ctx, {
    props() {
      const root = new THREE.Group();
      const hover = new Hover();
      // monument: a dark stone slab on a plinth, engraved with the degree
      const slab = new THREE.Group();
      const stone = flat(0x3a3d44, { roughness: 0.9 });
      slab.add(mesh(new THREE.BoxGeometry(r * 1.5, r * 0.12, r * 0.5), stone, 0, -r * 0.06, 0));
      const face = mesh(new THREE.BoxGeometry(r * 1.2, r * 1.5, r * 0.16), flat(0x50545c, { roughness: 0.85 }), 0, r * 0.75, 0);
      slab.add(face);
      const ed = education[0]!;
      const t1 = worldText(ed.degree, r * 0.085, { weight: 600, maxWidth: r * 1.05 });
      t1.position.set(0, r * 1.05, r * 0.085);
      const t2 = worldText(ed.institution, r * 0.07, { tone: 'mute', maxWidth: r * 1.05 });
      t2.position.set(0, r * 0.6, r * 0.085);
      slab.add(t1, t2);
      slab.position.set(-r * 2.1, -r * 0.8, 0);
      slab.rotation.y = 0.35;
      root.add(slab);
      // lander: gold body, four legs, a dish; tap to download the résumé
      const lander = new THREE.Group();
      const gold = flat(0xd9a640, { metalness: 0.6, roughness: 0.35 });
      const grey = flat(0xbfc3ca, { metalness: 0.3 });
      lander.add(mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.36, r * 0.36, 8), gold, 0, r * 0.5, 0));
      lander.add(mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.3, r * 0.22, 6), grey, 0, r * 0.8, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = mesh(new THREE.CylinderGeometry(r * 0.02, r * 0.02, r * 0.55, 4), grey, Math.cos(a) * r * 0.42, r * 0.22, Math.sin(a) * r * 0.42);
        leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        lander.add(leg, mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.07, r * 0.02, 6), grey, Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55));
      }
      const dish = mesh(new THREE.ConeGeometry(r * 0.16, r * 0.08, 8, 1, true), flat(0xffffff, { side: THREE.DoubleSide }), r * 0.12, r * 1.02, 0);
      dish.rotation.z = 0.6;
      lander.add(dish);
      const light = glowSprite(r * 0.4);
      light.position.set(0, r * 0.95, 0);
      lander.add(light);
      lander.position.set(r * 2.1, -r * 0.9, 0);
      lander.rotation.y = -0.4;
      root.add(lander);
      const onHover = hover.track(lander);
      return {
        root, extent: 2.8,
        pickables: [{ object: lander, label: 'Download résumé (PDF)', onTap: download, onHover }],
        update(dt, t) {
          hover.update(dt);
          light.material.opacity = 0.6 + 0.4 * Math.sin(t * 3);
        },
      };
    },
    card(host) {
      return host.show((p) => {
        const ed = education[0]!;
        eyebrow(p, 'Education');
        title(p, ed.degree, 21);
        body(p, ed.institution, 8);
        eyebrow(p, 'Résumé', 22);
        body(p, 'One page with my experience, projects and skills. Tap the lander or the button to download it.', 8);
        p.buttons([{ label: 'Download résumé (PDF)', primary: true, href: pdf, download: true }], 16);
      });
    },
  });
};
export default moon;
