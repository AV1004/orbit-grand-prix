/**
 * Jupiter → Skills. Each cloud band stands for a skill group: pick a group and
 * its band lights up while its skills lift off as chips and orbit the planet.
 * Drag to spin them.
 */
import * as THREE from 'three';
import { skills } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { palette, roundedRect, type Panel } from '../ui/card3d.ts';
import { Carousel, makeSection, worldText } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { Layout, SectionFactory } from './types.ts';

const jupiter: SectionFactory = (ctx) => {
  const r = bodyDef('jupiter').r;
  let current = 0;
  let carousel: Carousel | null = null;
  let lift = 0;
  let root: THREE.Group | null = null;
  const bandMat = new THREE.MeshBasicMaterial({ color: palette().accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 96), bandMat);
  band.rotation.x = Math.PI / 2;
  const latOf = (i: number) => (60 - (120 * i) / Math.max(1, skills.length - 1)) * (Math.PI / 180);

  function chip(label: string): THREE.Group {
    const g = new THREE.Group();
    const size = 0.34;
    const w = label.length * size * 0.56 + size * 1.4, h = size * 2;
    const bg = roundedRect(w, h, h / 2);
    const u = bg.material.uniforms;
    bg.material.depthTest = true;
    u.uBorderW!.value = 0.03;
    u.uFill!.value.copy(palette().glass); u.uFillA!.value = 0.85;
    u.uBorder!.value.copy(palette().accent); u.uBorderA!.value = 0.7;
    bg.renderOrder = 1;
    const t = worldText(label, size, { weight: 500 });
    t.position.z = 0.01;
    t.renderOrder = 2;
    g.add(bg, t);
    return g;
  }

  function buildChips(i: number): void {
    if (!root) return;
    if (carousel) {
      carousel.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); (o as { dispose?: () => void }).dispose?.(); });
      carousel.group.removeFromParent();
    }
    const items = skills[i]!.items.map(chip);
    carousel = new Carousel(items, r * 1.5, 0.28, 0.1);
    root.add(carousel.group);
    lift = ctx.reducedMotion ? 1 : 0;
  }

  const fill = (i: number) => (p: Panel) => {
    eyebrow(p, 'Skills');
    title(p, skills[i]!.group, 22);
    p.chips(skills[i]!.items, 10);
    body(p, 'Pick a band:', 18);
    p.buttons(skills.map((s, j) => ({ label: s.group, primary: j === i, onTap: () => { void select(j); } })), 8);
  };
  function select(i: number, L?: Layout): Promise<void> {
    current = i;
    buildChips(i);
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    props() {
      root = new THREE.Group();
      return {
        root, pickables: [], extent: 2.05,
        onOpen() { ctx.body!.tilt.add(band); },
        onClose() { band.removeFromParent(); bandMat.opacity = 0; },
        rotate(dx) { carousel?.drag(dx); return true; },
        update(dt, t) {
          lift = Math.min(1, lift + dt * 1.4);
          const e = 1 - (1 - lift) ** 3;
          if (carousel) {
            carousel.radius = r * (0.95 + 0.55 * e);
            carousel.update(dt, ctx.reducedMotion);
            carousel.items.forEach((it) => it.scale.setScalar(0.4 + 0.6 * e));
          }
          const lat = latOf(current);
          band.position.y = Math.sin(lat) * r;
          band.scale.setScalar(Math.cos(lat) * r * 1.012);
          bandMat.color.copy(palette().accent);
          bandMat.opacity = 0.55 + 0.25 * Math.sin(t * 2.5);
        },
        dispose() { band.geometry.dispose(); bandMat.dispose(); },
      };
    },
    card(_h, L) { return select(current, L); },
  });
  return sec;
};
export default jupiter;
