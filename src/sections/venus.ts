/** Venus → About. The cloud deck parts down the middle to reveal a photo; the bio sits beside it. */
import * as THREE from 'three';
import { favourites, profile } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { loadTexture, palette, roundedRect } from '../ui/card3d.ts';
import { makeSection } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { SectionFactory } from './types.ts';

const venus: SectionFactory = (ctx) => {
  const r = bodyDef('venus').r;
  const clouds = ctx.system.venusClouds;
  const mat = clouds.material as THREE.Material;
  const planeA = new THREE.Plane(), planeB = new THREE.Plane();
  const right = new THREE.Vector3();
  let open = 0, target = 0;

  return makeSection(ctx, {
    async props() {
      const root = new THREE.Group();
      const tex = await loadTexture(ctx.base + profile.photo.replace(/^\//, ''));
      const size = r * 1.18;
      const photo = roundedRect(size, size, size / 2);
      photo.material.uniforms.uMap!.value = tex;
      photo.material.uniforms.uUseMap!.value = 1;
      photo.material.uniforms.uBorderW!.value = 0.025;
      photo.renderOrder = 5;
      photo.position.z = r * 1.15;
      root.add(photo);
      return {
        root, pickables: [], extent: 1.2,
        onOpen() {
          target = 1;
          mat.clippingPlanes = [planeA, planeB];
          mat.clipIntersection = true;
          mat.needsUpdate = true;
        },
        onClose() {
          target = 0; open = 0;
          mat.clippingPlanes = null;
          mat.needsUpdate = true;
        },
        update(dt) {
          open += (target - open) * Math.min(1, dt * (ctx.reducedMotion ? 20 : 1.6));
          const e = open * open * (3 - 2 * open);
          const g = r * 0.7 * e + 1e-4;
          const c = ctx.stage.position;
          right.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion);
          planeA.normal.copy(right); planeA.constant = -right.dot(c) - g;
          planeB.normal.copy(right).negate(); planeB.constant = right.dot(c) - g;
          const k = THREE.MathUtils.clamp((e - 0.35) / 0.65, 0, 1);
          photo.scale.set(size * (0.6 + 0.4 * k), size * (0.6 + 0.4 * k), 1);
          const u = photo.material.uniforms;
          u.uOpacity!.value = k;
          u.uBorder!.value.copy(palette().border);
          u.uBorderA!.value = 0.6;
        },
      };
    },
    card(host) {
      return host.show((p) => {
        eyebrow(p, profile.location);
        title(p, `Hi, I'm ${profile.name.split(' ')[0]}.`, 26);
        profile.bio.forEach((para, i) => body(p, para, i ? 10 : 12));
        eyebrow(p, 'Things I love', 18);
        p.chips(favourites.loves, 10);
      });
    },
  });
};
export default venus;
