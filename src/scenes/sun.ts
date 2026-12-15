/**
 * The Sun → home. Phase 1: solar flares arc out of the Sun and my name forms
 * from them as glowing letters. Phase 2: my role circles the Sun as a ring
 * of light. Phase 3: the camera rides behind the ship, ready to launch.
 */
import * as THREE from 'three';
import type { Text } from 'troika-three-text';
import { profile } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { approach, clamp01, disposeTree, whenSynced, worldText, type Anchor, type SceneFactory } from './kit.ts';

const sun: SceneFactory = async (ctx) => {
  const R = bodyDef('sun').r;
  const root = new THREE.Group();
  ctx.system.root.add(root);
  // face the side the camera is arriving from
  root.rotation.y = Math.atan2(ctx.camera.position.x, ctx.camera.position.z);

  const WARM = new THREE.Color(1.0, 0.86, 0.62).multiplyScalar(1.7);

  // ---- phase 1: the name, letter by letter, out of flares ------------------------------
  const nameGroup = new THREE.Group();
  nameGroup.position.set(0, R + 3.1, 1.5);
  root.add(nameGroup);
  const SIZE = 1.7;
  const chars = [...profile.name];
  const letters: { t: Text; x: number }[] = [];
  for (const c of chars) {
    if (c === ' ') { letters.push({ t: null as unknown as Text, x: 0 }); continue; }
    const t = worldText(c, SIZE, { weight: 600, color: WARM });
    (t.material as THREE.MeshBasicMaterial).depthTest = false;
    t.renderOrder = 3;
    letters.push({ t, x: 0 });
  }
  await Promise.all(letters.filter((l) => l.t).map((l) => whenSynced(l.t)));
  // lay out by measured advance
  let x = 0;
  const widths = letters.map((l) => (l.t ? (l.t.textRenderInfo!.blockBounds[2] - l.t.textRenderInfo!.blockBounds[0]) : SIZE * 0.32));
  widths.forEach((w, i) => { letters[i]!.x = x + w / 2; x += w + SIZE * 0.06; });
  const total = x - SIZE * 0.06;
  for (const l of letters) if (l.t) { l.t.position.x = l.x - total / 2; l.t.scale.setScalar(0.0001); nameGroup.add(l.t); }

  // flares: a tube from the surface to each letter, drawn on over time
  const flareMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.2).multiplyScalar(2), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flares = letters.map((l, i) => {
    if (!l.t) return null;
    const end = new THREE.Vector3(l.x - total / 2, nameGroup.position.y - SIZE * 0.45, nameGroup.position.z);
    const start = new THREE.Vector3(end.x * 0.35, 0, 0).setY(R * 0.75).setZ(R * 0.55).normalize().multiplyScalar(R * 0.98);
    const mid = start.clone().lerp(end, 0.5).multiplyScalar(1.25).add(new THREE.Vector3(0, 0, 1.5 + (i % 3) * 0.6));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const geo = new THREE.TubeGeometry(curve, 24, 0.07 + (i % 2) * 0.03, 5, false);
    const m = new THREE.Mesh(geo, flareMat.clone());
    geo.setDrawRange(0, 0);
    root.add(m);
    return m;
  });

  // ---- phase 2: the role, as a ring of light around the Sun -----------------------------------
  const ring = new THREE.Group();
  ring.position.set(0, 0, 0.5);
  root.add(ring);
  const ringText = `${profile.role.toUpperCase()}   ·   ${profile.location.split(',')[0]!.toUpperCase()}   ·   `;
  const RR = R * 1.42;
  const ringChars: Text[] = [];
  const ringStr = ringText.repeat(2);
  const step = (Math.PI * 2) / ringStr.length;
  [...ringStr].forEach((c, i) => {
    if (c === ' ') return;
    const t = worldText(c, 0.95, { weight: 500, color: new THREE.Color(1, 0.92, 0.75).multiplyScalar(1.5) });
    (t.material as THREE.MeshBasicMaterial).depthTest = false;
    t.renderOrder = 3;
    const a = Math.PI / 2 - i * step;
    t.position.set(Math.cos(a) * RR, Math.sin(a) * RR, 0);
    t.rotation.z = a - Math.PI / 2;
    t.fillOpacity = 0;
    ring.add(t);
    ringChars.push(t);
  });

  // ---- anchors ---------------------------------------------------------------------------------
  const nameAnchor = new THREE.Object3D();
  nameAnchor.position.copy(nameGroup.position).add(new THREE.Vector3(0, -1.6, 0));
  root.add(nameAnchor);
  const ringAnchor = new THREE.Object3D();
  root.add(ringAnchor);

  let active = -1;
  let nameT = -1; // seconds since the name started forming (-1 = not yet)
  let ringFade = 0, nameFade = 0;

  return {
    holdSpin: false,
    anchor(i: number): Anchor | null {
      if (i === 0) return { obj: nameAnchor, w: total + 2, h: R * 2.2 + 4, el: 6 };
      if (i === 1) return { obj: ringAnchor, w: RR * 2 + 3, h: RR * 2 + 3, el: 4 };
      // phase 3: ride behind the ship (its nose is −Z, so +Z is behind it)
      return { obj: ctx.ship.group, w: 1.6, h: 1.0, el: 14 };
    },
    enter(i) {
      active = i;
      if (i === 0 && nameT < 0) nameT = 0;
      if (i === 0 && nameT > 4) nameT = 0; // replay on revisits
    },
    leave() { active = -1; },
    update(dt, t) {
      const here = active >= 0;
      nameFade = approach(nameFade, here && active === 0 ? 1 : 0, 2.5, dt);
      ringFade = approach(ringFade, here && active >= 1 ? 1 : 0, 2, dt);
      root.visible = nameFade > 0.01 || ringFade > 0.01;
      if (!root.visible) return;
      if (nameT >= 0) nameT += dt;
      letters.forEach((l, i) => {
        const f = flares[i];
        if (!l.t || !f) return;
        const t0 = 0.25 + i * 0.12;
        const grow = clamp01((nameT - t0) / 0.6);
        const idx = (f.geometry.index?.count ?? 0);
        f.geometry.setDrawRange(0, Math.floor(idx * grow / 6) * 6);
        const pop = clamp01((nameT - t0 - 0.5) / 0.45);
        (f.material as THREE.MeshBasicMaterial).opacity = (pop > 0 ? 0.9 * (1 - pop) + 0.12 : 0.9) * nameFade;
        const s = pop > 0 ? 1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2 : 0.0001;
        l.t.scale.setScalar(Math.max(0.0001, s));
        l.t.position.y = Math.sin(t * 1.4 + i * 0.5) * 0.06;
        l.t.fillOpacity = nameFade;
      });
      ring.rotation.z += dt * 0.08;
      for (const c of ringChars) c.fillOpacity = ringFade * (0.85 + 0.15 * Math.sin(t * 2 + c.position.x));
    },
    dispose() { disposeTree(root); },
  };
};

export default sun;
