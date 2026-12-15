/**
 * Small original low-poly models, built from primitives (flat shading, a
 * few colours each). Every model is about 1 unit tall/wide with its base
 * at y = 0, so callers scale it to the scene.
 */
import * as THREE from 'three';
import { flat, glowMat, mesh } from './kit.ts';

const WHITE = 0xeef0f3, DARK = 0x23262d;

/** Industry → model. Matches the start of an experience group's label or a project's industry. */
export type Industry = 'healthcare' | 'mobility' | 'restaurant' | 'real-estate' | 'fintech' | 'education' | 'ai' | 'ecommerce' | 'laptop';
export function industryOf(label: string | undefined): Industry {
  const l = (label ?? '').toLowerCase();
  if (l.startsWith('health')) return 'healthcare';
  if (l.startsWith('mobility')) return 'mobility';
  if (l.startsWith('restaurant')) return 'restaurant';
  if (l.startsWith('real estate')) return 'real-estate';
  if (l.startsWith('fintech')) return 'fintech';
  if (l.startsWith('education')) return 'education';
  if (l.startsWith('generative') || l.startsWith('ai')) return 'ai';
  if (l.startsWith('e-commerce') || l.startsWith('ecommerce')) return 'ecommerce';
  return 'laptop';
}

export function industryModel(k: Industry): THREE.Group {
  switch (k) {
    case 'healthcare': return hospital();
    case 'mobility': return car(0xf2b316);
    case 'restaurant': return restaurant();
    case 'real-estate': return houses();
    case 'fintech': return coins();
    case 'education': return gradCap();
    case 'ai': return aiCore();
    case 'ecommerce': return shopBag();
    case 'laptop': return laptop();
  }
}

export function hospital(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1, 0.55, 0.6), flat(WHITE), 0, 0.275, 0));
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.85, 0.5), flat(0xdfe6ea), 0, 0.425, 0.02));
  const red = glowMat(0xe8424a, 1.2);
  g.add(mesh(new THREE.BoxGeometry(0.26, 0.08, 0.04), red, 0, 0.66, 0.28));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.26, 0.04), red, 0, 0.66, 0.28));
  for (const x of [-0.36, -0.22, 0.22, 0.36]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.1, 0.02), flat(0x7fb6d9, { emissive: 0x16324a }), x, 0.32, 0.31));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.02), flat(0x5aa86f), 0, 0.1, 0.31));
  return g;
}

export function car(color: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1, 0.26, 0.5), flat(color), 0, 0.2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.22, 0.46), flat(0x2b3442, { emissive: 0x0c1520 }), -0.05, 0.42, 0));
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.06, 0.12), flat(0x111111), -0.05, 0.56, 0));
  const wheel = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8); wheel.rotateX(Math.PI / 2);
  for (const [x, z] of [[0.32, 0.26], [0.32, -0.26], [-0.32, 0.26], [-0.32, -0.26]] as const) g.add(mesh(wheel, flat(DARK), x, 0.12, z));
  for (const z of [0.16, -0.16]) g.add(mesh(new THREE.BoxGeometry(0.03, 0.05, 0.08), glowMat(0xfff2c0), 0.5, 0.22, z));
  return g;
}

export function restaurant(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), flat(0xf1e4cc), 0, 0.25, 0));
  g.add(mesh(new THREE.BoxGeometry(0.96, 0.06, 0.64), flat(0x8a4b2a), 0, 0.53, 0));
  // striped awning
  for (let i = 0; i < 6; i++) {
    const a = mesh(new THREE.BoxGeometry(0.15, 0.03, 0.22), flat(i % 2 ? 0xffffff : 0xd8343f), -0.375 + i * 0.15, 0.42, 0.38);
    a.rotation.x = 0.5;
    g.add(a);
  }
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.28, 0.02), flat(0x6b3b22), 0, 0.14, 0.31));
  for (const x of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.18, 0.14, 0.02), flat(0xffd27a, { emissive: 0x6b4a10 }), x, 0.24, 0.31));
  // a plate with a cloche on the roof
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), flat(WHITE), 0, 0.57, 0));
  g.add(mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat(0xc9ced6, { metalness: 0.6, roughness: 0.3 }), 0, 0.58, 0));
  return g;
}

export function house(roof: THREE.ColorRepresentation, wall: THREE.ColorRepresentation = WHITE): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.36), flat(wall), 0, 0.15, 0));
  const r = new THREE.CylinderGeometry(0.01, 0.3, 0.2, 4, 1); r.rotateY(Math.PI / 4); r.scale(1, 1, 0.9);
  g.add(mesh(r, flat(roof), 0, 0.4, 0));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.14, 0.02), flat(0x7a4a2c), 0, 0.07, 0.19));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), flat(0xffd27a, { emissive: 0x6b4a10 }), 0.12, 0.18, 0.19));
  return g;
}

export function houses(): THREE.Group {
  const g = new THREE.Group();
  const a = house(0xc0503a); a.position.set(-0.3, 0, 0); a.scale.setScalar(1.1);
  const b = house(0x3a6ea5, 0xf4ead8); b.position.set(0.22, 0, -0.1); b.scale.setScalar(1.4);
  const c = house(0x4c8a4a); c.position.set(0.05, 0, 0.32); c.scale.setScalar(0.9);
  g.add(a, b, c);
  // a little "sold" signpost (no words: a flag shape)
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), flat(0x8a6a4a), -0.55, 0.15, 0.25));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.1, 0.02), flat(0xf2b316), -0.47, 0.25, 0.25));
  return g;
}

export function coins(): THREE.Group {
  const g = new THREE.Group();
  const gold = flat(0xf2c14e, { metalness: 0.7, roughness: 0.3, emissive: 0x3a2a00 });
  const coin = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10);
  for (let i = 0; i < 6; i++) g.add(mesh(coin, gold, -0.25 + (i % 2) * 0.01, 0.025 + i * 0.055, 0));
  for (let i = 0; i < 3; i++) g.add(mesh(coin, gold, 0.05, 0.025 + i * 0.055, 0.15));
  // rising bar chart
  const bars = [0.25, 0.45, 0.7];
  bars.forEach((h, i) => g.add(mesh(new THREE.BoxGeometry(0.1, h, 0.1), flat(0x3fbf8a, { emissive: 0x0d3a26 }), 0.25 + i * 0.13, h / 2, -0.1)));
  return g;
}

export function gradCap(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.18, 8), flat(0x2a2f3a), 0, 0.09, 0));
  const board = mesh(new THREE.BoxGeometry(0.6, 0.04, 0.6), flat(0x1e222b), 0, 0.2, 0);
  board.rotation.y = Math.PI / 4;
  g.add(board);
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.24, 0.02), flat(0xf2c14e), 0.24, 0.1, 0.0));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), flat(0xf2c14e), 0.24, -0.02, 0));
  // a stack of books
  const cols = [0xd8343f, 0x3a6ea5, 0x4c8a4a];
  cols.forEach((c, i) => g.add(mesh(new THREE.BoxGeometry(0.4, 0.07, 0.28), flat(c), -0.45 + i * 0.02, 0.035 + i * 0.07, 0.2)));
  return g;
}

export function aiCore(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.12, 6), flat(0x2a2f3a), 0, 0.06, 0));
  const core = mesh(new THREE.IcosahedronGeometry(0.22, 0), glowMat(0x9b7bff, 1.4), 0, 0.42, 0);
  core.name = 'spin';
  g.add(core);
  for (let i = 0; i < 3; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.32, 0.012, 4, 24), glowMat(0x4fe3ff, 1.2), 0, 0.42, 0);
    ring.rotation.set(i * 1.05, i * 0.6, 0);
    g.add(ring);
  }
  return g;
}

export function shopBag(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.45, 0.22), flat(0xe0803a), 0, 0.225, 0));
  const handle = mesh(new THREE.TorusGeometry(0.1, 0.02, 4, 10, Math.PI), flat(0x6b3b22), 0, 0.45, 0);
  g.add(handle);
  // a parcel
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), flat(0xc89a62), 0.38, 0.11, 0.05));
  g.add(mesh(new THREE.BoxGeometry(0.31, 0.03, 0.06), flat(0xe8e0d0), 0.38, 0.22, 0.05));
  return g;
}

export function laptop(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.04, 0.48), flat(0xb8bec8, { metalness: 0.5, roughness: 0.35 }), 0, 0.02, 0.1));
  const lid = new THREE.Group();
  lid.position.set(0, 0.04, -0.14);
  lid.rotation.x = -0.25;
  lid.add(mesh(new THREE.BoxGeometry(0.7, 0.46, 0.03), flat(0xb8bec8, { metalness: 0.5, roughness: 0.35 }), 0, 0.23, 0));
  const scr = mesh(new THREE.PlaneGeometry(0.62, 0.38), glowMat(0x3a7bd5, 1.1), 0, 0.23, 0.017);
  lid.add(scr);
  // code lines on the screen
  for (let i = 0; i < 5; i++) lid.add(mesh(new THREE.PlaneGeometry(0.15 + ((i * 37) % 30) / 100, 0.025), glowMat(i % 2 ? 0x9effa8 : 0xffffff, 1.2), -0.2 + ((i * 37) % 30) / 200, 0.36 - i * 0.06, 0.019));
  g.add(lid);
  return g;
}

/** A six-wheeled rover with a mast and a little dish. Faces +X. */
export function rover(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 0.45), flat(0xe9ebef, { metalness: 0.3 }), 0, 0.3, 0));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.02, 0.5), flat(0x2b3d66, { metalness: 0.6, roughness: 0.3, emissive: 0x0b1530 }), -0.05, 0.4, 0));
  g.add(mesh(new THREE.BoxGeometry(0.04, 0.3, 0.04), flat(0xbfc4cc), 0.25, 0.55, 0.1));
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.08, 0.1), flat(0xbfc4cc), 0.27, 0.72, 0.1));
  g.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), glowMat(0x7fd1ff, 1.6), 0.35, 0.72, 0.1));
  const wheel = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8); wheel.rotateX(Math.PI / 2);
  for (const x of [-0.28, 0, 0.28]) for (const z of [0.27, -0.27]) g.add(mesh(wheel, flat(DARK), x, 0.1, z));
  return g;
}

/** An original open-wheel race car (no real team, livery or logo). Faces +X. */
export function raceCar(): THREE.Group {
  const g = new THREE.Group();
  const paint = flat(0xe6e8ec, { metalness: 0.3, roughness: 0.4 });
  const accent = flat(0x4fe3ff, { emissive: 0x0b3a44 });
  const dark = flat(0x1d1f24, { roughness: 0.8 });
  const nose = new THREE.ConeGeometry(0.12, 0.9, 4);
  nose.rotateZ(-Math.PI / 2); nose.rotateX(Math.PI / 4); nose.scale(1, 0.7, 1);
  g.add(mesh(nose, paint, 0.65, 0.16, 0));
  g.add(mesh(new THREE.BoxGeometry(0.8, 0.16, 0.3), paint, -0.05, 0.18, 0));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.14, 0.52), accent, -0.1, 0.16, 0));
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14), dark, 0.12, 0.29, 0));
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.75), dark, 1.08, 0.12, 0));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.04, 0.6), accent, -0.62, 0.4, 0));
  g.add(mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), dark, -0.6, 0.28, 0));
  const wheel = new THREE.CylinderGeometry(0.14, 0.14, 0.13, 10);
  wheel.rotateX(Math.PI / 2);
  for (const [x, z, k] of [[0.62, 0.33, 0.9], [0.62, -0.33, 0.9], [-0.45, 0.36, 1.1], [-0.45, -0.36, 1.1]] as const) {
    const w = mesh(wheel, dark, x, 0.14 * k, z);
    w.scale.set(k, k, 1);
    g.add(w);
  }
  for (const z of [0.1, -0.1]) g.add(mesh(new THREE.BoxGeometry(0.03, 0.04, 0.06), glowMat(0xff3b3b, 2), -0.7, 0.3, z));
  return g;
}

/**
 * A billboard on two legs: a dark panel, a thin frame. Content goes on the
 * returned `face` group (local z = front surface, centred). Base at y = 0.
 */
export function billboard(w: number, h: number, legs: number, frame: THREE.ColorRepresentation = 0x9aa3ad): { group: THREE.Group; face: THREE.Group; panel: THREE.Mesh } {
  const group = new THREE.Group();
  const d = Math.min(w, h) * 0.06;
  const legMat = flat(0x5d636d, { metalness: 0.4 });
  for (const x of [-w * 0.32, w * 0.32]) group.add(mesh(new THREE.BoxGeometry(d * 0.8, legs, d * 0.8), legMat, x, legs / 2, -d));
  group.add(mesh(new THREE.BoxGeometry(w + d * 1.2, h + d * 1.2, d), flat(frame, { metalness: 0.3 }), 0, legs + h / 2, -d * 0.6));
  const panel = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0c0f14, toneMapped: false }), 0, legs + h / 2, -d * 0.05);
  group.add(panel);
  const face = new THREE.Group();
  face.position.set(0, legs + h / 2, 0.001);
  group.add(face);
  // a few lamps on top
  for (const x of [-w * 0.3, 0, w * 0.3]) group.add(mesh(new THREE.BoxGeometry(d * 1.2, d * 0.6, d * 1.6), glowMat(0xfff2c0, 1.3), x, legs + h + d * 0.9, d * 0.4));
  return { group, face, panel };
}
