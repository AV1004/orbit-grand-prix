/** Mercury → Contact. A beacon dish on the surface; "Send signal" opens an email. */
import * as THREE from 'three';
import { contact } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { palette } from '../ui/card3d.ts';
import { flat, glowSprite, makeSection, mesh } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { SectionFactory } from './types.ts';

const mercury: SectionFactory = (ctx) => {
  const r = bodyDef('mercury').r;
  let burst = 0;
  return makeSection(ctx, {
    props() {
      const root = new THREE.Group();
      // dish on a short mast, standing on the planet's top edge and tipped toward the viewer
      const dish = new THREE.Group();
      const metal = flat(0xd9dce2, { metalness: 0.4, roughness: 0.4 });
      dish.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.32, 6), metal, 0, 0.16, 0));
      const bowl = mesh(new THREE.SphereGeometry(0.26, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.38), flat(0xeeeeee, { side: THREE.DoubleSide }), 0, 0.42, 0);
      bowl.rotation.x = Math.PI; bowl.scale.y = 0.6;
      dish.add(bowl);
      dish.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 4), metal, 0, 0.36, 0));
      const tip = glowSprite(0.22);
      tip.position.set(0, 0.48, 0);
      dish.add(tip);
      dish.position.set(0, r * 0.97, 0);
      dish.rotation.x = 0.5;
      root.add(dish);
      // signal rings travelling up and out
      const rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 4, 40), new THREE.MeshBasicMaterial({ color: palette().accent, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        ring.rotation.x = Math.PI / 2 - 0.5;
        root.add(ring);
        rings.push(ring);
      }
      return {
        root, pickables: [], extent: 1.4,
        update(dt, t) {
          burst = Math.max(0, burst - dt * 0.6);
          const speed = 0.35 + burst * 1.4;
          rings.forEach((ring, i) => {
            const k = ((t * speed + i / rings.length) % 1);
            ring.position.set(0, r * 0.97 + 0.5 + k * 1.6, k * 0.8);
            ring.scale.setScalar(0.4 + k * (2.2 + burst * 2));
            ring.material.opacity = (1 - k) * (0.55 + burst * 0.45);
            ring.material.color.copy(palette().accent);
          });
          tip.material.color.copy(palette().accent);
          tip.scale.setScalar(0.2 + Math.sin(t * 4) * 0.03 + burst * 0.25);
        },
      };
    },
    card(host) {
      return host.show((p) => {
        eyebrow(p, 'Open channel');
        title(p, "Let's build something.");
        body(p, 'Roles, freelance work or a good idea: send a signal and I will get back to you.', 10);
        p.text(contact.email, { size: 15, weight: 500, gap: 14 });
        p.text(contact.phone, { size: 15, weight: 500, gap: 4 });
        p.buttons([
          { label: 'Send signal', primary: true, onTap: () => { burst = 1; ctx.openUrl(`mailto:${contact.email}?subject=${encodeURIComponent('Hello from valay.orbit')}`); } },
          { label: 'Call', href: contact.phoneHref },
        ], 18);
        p.buttons([
          { label: 'GitHub', href: contact.github },
          { label: 'LinkedIn', href: contact.linkedin },
          { label: 'Instagram', href: contact.instagram },
        ], 10);
      });
    },
  });
};
export default mercury;
