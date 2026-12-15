/**
 * Mars → Projects. A ring of small dome stations, one per featured project.
 * On its phase a dome lights up, a rover drives out, and the screen beside
 * it shows the project's name, tagline and screenshot (client work shows
 * its industry model instead: no names, no screenshots). Signs on the
 * antenna open the live site or the code.
 */
import * as THREE from 'three';
import { projects, type Project } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { loadTexture } from '../ui/card3d.ts';
import { approach, disposeTree, easeInOut, flat, glowSprite, mesh, surfaceFrame, tapTarget, worldText, type Anchor, type SceneFactory } from './kit.ts';
import { industryModel, industryOf, rover } from './models.ts';

const SW = 0.24, SH = 0.15, LEGS = 0.03;

const mars: SceneFactory = (ctx) => {
  const r = bodyDef('mars').r;
  const body = ctx.body!;
  const root = new THREE.Group();
  body.spin.add(root);
  const featured = projects.filter((p) => p.featured);
  const n = featured.length;
  const CENTER = { lat: 8, lon: -20 };

  interface Station { anchor: THREE.Object3D; domeMat: THREE.MeshStandardMaterial; light: THREE.Sprite; rover: THREE.Group; t: number; lit: number; signs: THREE.Object3D[] }
  const stations: Station[] = [];

  function sign(label: string, x: number, y: number, url: string, parent: THREE.Object3D): THREE.Object3D {
    const g = new THREE.Group();
    g.position.set(x, y, 0.012);
    const plate = mesh(new THREE.BoxGeometry(0.07, 0.026, 0.006), flat(0x4fe3ff, { emissive: 0x0f5563 }));
    g.add(plate);
    const t = worldText(label, 0.0145, { weight: 600, color: 0x02141a });
    t.position.z = 0.004;
    g.add(t);
    const hit = tapTarget(0.05);
    g.add(hit);
    parent.add(g);
    ctx.pick.add({ object: g, label: `${label}: opens in a new tab`, onTap: () => ctx.openUrl(url), onHover: (on) => g.scale.setScalar(on ? 1.15 : 1) });
    return g;
  }

  featured.forEach((p: Project, i) => {
    // stations stand in a ring, facing out, so each has its own view
    const a = (i / n) * Math.PI * 2;
    const lat = CENTER.lat + Math.sin(a) * 26, lon = CENTER.lon + Math.cos(a) * 30;
    const frame = surfaceFrame(lat, lon, r * 0.995, (a * 180) / Math.PI * -1 + 90);
    root.add(frame);

    // pad + dome
    frame.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.012, 10), flat(0x8a5a44), 0.06, 0.006, -0.04));
    const domeMat = flat(0xcfe8f2, { transparent: true, opacity: 0.55, emissive: 0x000000, roughness: 0.2, metalness: 0.1 });
    const dome = mesh(new THREE.IcosahedronGeometry(0.075, 1), domeMat, 0.06, 0.0, -0.04);
    dome.scale.y = 0.85;
    frame.add(dome);
    frame.add(mesh(new THREE.TorusGeometry(0.076, 0.006, 4, 16), flat(0xdde2e8), 0.06, 0.004, -0.04).rotateX(Math.PI / 2));
    const light = glowSprite(0.18, new THREE.Color(0.6, 0.9, 1));
    light.position.set(0.06, 0.04, -0.04);
    light.material.opacity = 0;
    frame.add(light);

    // the rover waits in the dome
    const rv = rover();
    rv.scale.setScalar(0.06);
    rv.position.set(0.06, 0.005, -0.04);
    rv.rotation.y = -Math.PI / 2; // faces +Z (toward the camera side)
    frame.add(rv);

    // screen on legs, left of the dome
    const screen = new THREE.Group();
    screen.position.set(-0.07, 0, 0.0);
    screen.rotation.y = 0.25;
    frame.add(screen);
    for (const x of [-SW * 0.3, SW * 0.3]) screen.add(mesh(new THREE.BoxGeometry(0.008, LEGS, 0.008), flat(0x5d636d), x, LEGS / 2, -0.004));
    screen.add(mesh(new THREE.BoxGeometry(SW + 0.012, SH + 0.012, 0.008), flat(0xb9c0c8, { metalness: 0.4 }), 0, LEGS + SH / 2, -0.006));
    const face = new THREE.Group();
    face.position.set(0, LEGS + SH / 2, 0);
    screen.add(face);
    face.add(mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ color: 0x0a0d12, toneMapped: false })));
    const title = worldText(p.title, 0.021, { weight: 600, color: 0xffffff, maxWidth: SW - 0.02 });
    title.position.set(0, SH / 2 - 0.02, 0.001);
    face.add(title);
    const tag = worldText(p.tagline, 0.0125, { color: 0xc9d4de, maxWidth: SW - 0.024, lineHeight: 1.25, anchorY: 'bottom' });
    tag.position.set(0, -SH / 2 + 0.01, 0.001);
    face.add(tag);
    const shotPath = p.images[0];
    if (shotPath) {
      const iw = SW * 0.62, ih = iw * 9 / 16;
      const img = mesh(new THREE.PlaneGeometry(iw, ih), new THREE.MeshBasicMaterial({ color: 0x223040, toneMapped: false }), 0, 0.004, 0.001);
      face.add(img);
      void loadTexture(ctx.base + shotPath.replace(/^\//, '')).then((t) => {
        const m = img.material as THREE.MeshBasicMaterial;
        m.map = t; m.color.set(0xffffff); m.needsUpdate = true;
      });
    } else {
      const kind = p.kind === 'work' ? `Client work  ·  ${p.industry ?? ''}` : 'Personal project';
      const k = worldText(kind, 0.0135, { weight: 500, color: 0xffc46b, maxWidth: SW - 0.02 });
      k.position.set(0, 0.014, 0.001);
      face.add(k);
    }
    // client work: its industry stands beside the dome (no names, no screenshots)
    if (p.kind === 'work') {
      const m = industryModel(industryOf(p.industry));
      m.scale.setScalar(0.07);
      m.position.set(0.15, 0, 0.03);
      m.rotation.y = -0.6;
      frame.add(m);
    }

    // antenna with link signs
    const mast = new THREE.Group();
    mast.position.set(0.15, 0, -0.08);
    frame.add(mast);
    mast.add(mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.16, 5), flat(0xc9ced6), 0, 0.08, 0));
    const tip = glowSprite(0.035, new THREE.Color(1, 0.35, 0.3));
    tip.position.y = 0.165;
    mast.add(tip);
    const signs: THREE.Object3D[] = [];
    if (p.live) signs.push(sign('Live', 0, 0.11, p.live, mast));
    if (p.github) signs.push(sign('GitHub', 0, p.live ? 0.078 : 0.11, p.github, mast));

    const anchor = new THREE.Object3D();
    anchor.position.set(0.01, LEGS + SH * 0.5, 0);
    frame.add(anchor);
    stations.push({ anchor, domeMat, light, rover: rv, t: -1, lit: 0, signs });
  });

  let active = -1;
  const glowCol = new THREE.Color(0.55, 0.85, 1);

  return {
    holdSpin: true,
    anchor(i: number): Anchor | null {
      const s = stations[i];
      return s ? { obj: s.anchor, w: 0.36, h: 0.25, el: 14 } : null;
    },
    enter(i) {
      active = i;
      const s = stations[i];
      if (s) s.t = 0;
    },
    leave() { active = -1; },
    update(dt, t, near) {
      stations.forEach((s, i) => {
        // domes glow faintly from afar (ambient hint), fully while their project is on
        s.lit = approach(s.lit, i === active ? 1 : 0.15 + near * 0.15, 3, dt);
        s.domeMat.emissive.copy(glowCol).multiplyScalar(s.lit * 0.9);
        s.light.material.opacity = s.lit * (0.7 + 0.15 * Math.sin(t * 3 + i));
        // the rover drives out on its phase, then idles on the pad
        if (s.t >= 0) {
          s.t += dt;
          const k = easeInOut(s.t / 2.2);
          s.rover.position.set(0.06 + Math.sin(k * 1.4) * 0.03, 0.005, -0.04 + k * 0.13);
          s.rover.rotation.y = -Math.PI / 2 - k * 0.6;
          if (s.t > 2.2) s.t = -1;
        }
      });
    },
    dispose() {
      for (const s of stations) for (const g of s.signs) ctx.pick.remove(g);
      disposeTree(root);
    },
  };
};

export default mars;
