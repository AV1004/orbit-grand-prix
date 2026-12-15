/**
 * Background: a starfield, a faint teal nebula (Hologram theme only) and the
 * occasional shooting star.
 */
import * as THREE from 'three';
import { glowTexture } from './materials.ts';
import { mulberry32 } from '../utils/noise.ts';

export interface Sky {
  root: THREE.Group;
  update(dt: number, t: number, reducedMotion: boolean): void;
  setTheme(holo: boolean): void;
  dispose(): void;
}

export function buildSky(count: number): Sky {
  const root = new THREE.Group();
  const rnd = mulberry32(3);

  // stars: a few warm, a few blue, most white; brightness varies
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    v.set(s * Math.cos(a), z, s * Math.sin(a)).multiplyScalar(900 + rnd() * 500);
    pos.set([v.x, v.y, v.z], i * 3);
    const t = rnd();
    c.setHSL(t < 0.15 ? 0.6 : t < 0.27 ? 0.09 : 0, t < 0.27 ? 0.6 : 0, 0.45 + rnd() ** 2 * 0.55);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sm = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
  root.add(new THREE.Points(sg, sm));

  // nebula (hologram theme)
  const nebTex = [glowTexture([[0, 'rgba(6,65,77,1)'], [0.45, 'rgba(6,65,77,.4)'], [1, 'rgba(0,0,0,0)']], 128), glowTexture([[0, 'rgba(11,34,56,1)'], [0.45, 'rgba(11,34,56,.4)'], [1, 'rgba(0,0,0,0)']], 128)];
  const neb: THREE.Sprite[] = [];
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex[i % 2], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    const a = (i / 7) * Math.PI * 2;
    s.position.set(Math.cos(a) * 700, (rnd() - 0.4) * 380, Math.sin(a) * 700);
    const k = 520 + rnd() * 420;
    s.scale.set(k, k, 1);
    s.visible = false;
    root.add(s); neb.push(s);
  }

  // shooting star: one reusable streak
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0, 0, 0]), 3));
  const streakMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const streak = new THREE.Line(streakGeo, streakMat);
  streak.frustumCulled = false;
  streak.visible = false;
  root.add(streak);
  let next = 6, life = 0;
  const from = new THREE.Vector3(), dir = new THREE.Vector3();

  return {
    root,
    update(dt, t, rm) {
      if (rm) { streak.visible = false; return; }
      if (!streak.visible && t > next) {
        const a = rnd() * Math.PI * 2;
        from.set(Math.cos(a) * 500, 120 + rnd() * 200, Math.sin(a) * 500);
        dir.set(-Math.cos(a) + (rnd() - 0.5), -0.35, -Math.sin(a) + (rnd() - 0.5)).normalize();
        life = 0; streak.visible = true;
      }
      if (streak.visible) {
        life += dt;
        const head = from.clone().addScaledVector(dir, life * 520), tail = head.clone().addScaledVector(dir, -60 * Math.min(1, life * 4));
        const p = streakGeo.attributes.position as THREE.BufferAttribute;
        p.setXYZ(0, head.x, head.y, head.z); p.setXYZ(1, tail.x, tail.y, tail.z); p.needsUpdate = true;
        streakMat.opacity = Math.sin(Math.min(1, life / 0.9) * Math.PI);
        if (life > 0.9) { streak.visible = false; next = t + 8 + rnd() * 14; }
      }
    },
    setTheme(holo) {
      for (const s of neb) s.visible = holo;
      sm.color.set(holo ? 0xbff6ff : 0xffffff);
    },
    dispose() {
      sg.dispose(); sm.dispose(); streakGeo.dispose(); streakMat.dispose();
      for (const t of nebTex) t.dispose();
      for (const s of neb) s.material.dispose();
    },
  };
}
