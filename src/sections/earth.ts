/**
 * Earth → Experience. City lights over India (a beacon at Ahmedabad), a space
 * station for the current role and a small satellite for freelance work. Tap
 * one to open its card. Earth turns to show India when the section opens.
 */
import * as THREE from 'three';
import { experience } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { palette, type Panel } from '../ui/card3d.ts';
import { flat, glowSprite, Hover, latLon, makeSection, mesh } from './common.ts';
import { bullet, eyebrow, title } from './card-bits.ts';
import type { Layout, SectionFactory } from './types.ts';

const AHMEDABAD = { lat: 23.03, lon: 72.58 };
const short = (c: string) => c.replace(/\s+Pvt\.?\s*Ltd\.?$/i, '');

function station(s: number): THREE.Group {
  const g = new THREE.Group();
  const white = flat(0xe9ebef, { metalness: 0.3 });
  const panel = flat(0x2b3d66, { metalness: 0.6, roughness: 0.3, emissive: 0x0b1530 });
  const truss = mesh(new THREE.BoxGeometry(s * 1.6, s * 0.06, s * 0.06), white);
  g.add(truss);
  for (const x of [-0.7, -0.45, 0.45, 0.7]) g.add(mesh(new THREE.BoxGeometry(s * 0.2, s * 0.02, s * 0.62), panel, x * s, 0, 0));
  const core = mesh(new THREE.CylinderGeometry(s * 0.09, s * 0.09, s * 0.6, 8), white);
  core.rotation.x = Math.PI / 2;
  g.add(core);
  g.add(mesh(new THREE.SphereGeometry(s * 0.12, 8, 6), white));
  const blink = glowSprite(s * 0.5);
  blink.position.set(0, s * 0.1, s * 0.3);
  g.add(blink);
  g.userData.blink = blink;
  return g;
}

function satellite(s: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(s * 0.3, s * 0.3, s * 0.42), flat(0xd8a640, { metalness: 0.6, roughness: 0.35 })));
  const pm = flat(0x34507f, { metalness: 0.5, roughness: 0.3, emissive: 0x0a1428 });
  g.add(mesh(new THREE.BoxGeometry(s * 0.9, s * 0.02, s * 0.28), pm, s * 0.62, 0, 0), mesh(new THREE.BoxGeometry(s * 0.9, s * 0.02, s * 0.28), pm, -s * 0.62, 0, 0));
  const dish = mesh(new THREE.ConeGeometry(s * 0.16, s * 0.1, 8, 1, true), flat(0xffffff, { side: THREE.DoubleSide }), 0, 0, s * 0.27);
  dish.rotation.x = -Math.PI / 2;
  g.add(dish);
  return g;
}

const earth: SectionFactory = (ctx) => {
  const r = bodyDef('earth').r;
  const body = ctx.body!;
  let current = 0;
  let align = 0;
  const hover = new Hover();
  const things: THREE.Object3D[] = [];

  const fill = (i: number) => (p: Panel) => {
    p.buttons(experience.map((e, j) => ({ label: j === 0 && e.end === 'Present' ? 'Now' : short(e.company).split(' ')[0]!, primary: j === i, onTap: () => select(j) })), 0);
    const job = experience[i]!;
    eyebrow(p, `${job.start} – ${job.end}${job.location ? ` · ${job.location}` : ''}`, 18);
    title(p, job.role, 22);
    p.text(short(job.company), { size: 15, weight: 500, tone: 'mute', gap: 4 });
    for (const g of job.groups) {
      if (g.label) p.text(g.label, { size: 13, weight: 600, tone: 'accent', gap: 16, lineHeight: 1.35 });
      g.highlights.forEach((h) => bullet(p, h));
    }
    p.chips(job.stack, 16);
  };
  function select(i: number, L?: Layout): Promise<void> {
    current = i;
    hover.selected = things[i] ?? null;
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    props() {
      const root = new THREE.Group();
      // beacon on the surface (rides Earth's spin)
      const beacon = new THREE.Group();
      latLon(AHMEDABAD.lat, AHMEDABAD.lon, r * 1.005, beacon.position);
      const glow = glowSprite(0.42, new THREE.Color(1.6, 1.25, 0.7));
      const core = glowSprite(0.12, new THREE.Color(2, 1.8, 1.4));
      beacon.add(glow, core);
      const beaconHit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      beacon.add(beaconHit);
      // station + satellite on their own little orbits
      const st = station(0.42);
      const sat = satellite(0.3);
      root.add(st, sat);
      things.push(st, beacon, sat);
      const hs = hover.track(st), hb = hover.track(glow), hsat = hover.track(sat);
      hover.selected = st;
      const tmp = new THREE.Vector3(), axis = new THREE.Vector3(), cw = new THREE.Vector3(), q = new THREE.Quaternion();
      return {
        root, extent: 2.1,
        pickables: [
          { object: st, label: experience[0]!.role, onTap: () => { ctx.click(); void select(0); }, onHover: hs },
          { object: beaconHit, label: short(experience[1]!.company), onTap: () => { ctx.click(); void select(1); }, onHover: hb },
          { object: sat, label: experience[2]!.company, onTap: () => { ctx.click(); void select(2); }, onHover: hsat },
        ],
        onOpen() { body.spin.add(beacon); align = 3; },
        onClose() { beacon.removeFromParent(); },
        rotate(dx) { align = 0; body.spinOffset += dx * 0.008; return true; },
        update(dt, t) {
          hover.update(dt);
          const a1 = t * 0.32, a2 = -t * 0.21 + 2;
          st.position.set(Math.cos(a1) * r * 1.55, Math.sin(a1) * r * 0.5, Math.sin(a1) * r * 1.2);
          st.rotation.set(0.3, a1, 0.2);
          sat.position.set(Math.cos(a2) * r * 1.85, -0.35 * r + Math.sin(a2) * r * 0.25, Math.sin(a2) * r * 1.3);
          sat.rotation.y = a2;
          (st.userData.blink as THREE.Sprite).material.opacity = Math.sin(t * 5) > 0.6 ? 1 : 0.15;
          glow.material.opacity = 0.75 + 0.25 * Math.sin(t * 2.4);
          core.material.color.set(2, 1.8, 1.4);
          void palette;
          // turn Earth so India faces the camera (until the visitor spins it)
          if (align > 0) {
            align -= dt;
            const c = ctx.stage.position;
            beacon.getWorldPosition(tmp).sub(c);
            body.tilt.getWorldQuaternion(q);
            axis.set(0, 1, 0).applyQuaternion(q);
            cw.copy(ctx.camera.position).sub(c);
            tmp.addScaledVector(axis, -tmp.dot(axis));
            cw.addScaledVector(axis, -cw.dot(axis));
            const ang = Math.atan2(axis.dot(tmp.clone().cross(cw)), tmp.dot(cw));
            body.spinOffset += ang * Math.min(1, dt * (ctx.reducedMotion ? 30 : 2.2));
          }
        },
      };
    },
    card(_host, L) { return select(current, L); },
  });
  return sec;
};
export default earth;
