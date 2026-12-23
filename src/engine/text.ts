/**
 * World text: crisp SDF glyphs (troika-three-text) for signs built into the
 * worlds in Space Grotesk. Gujarati needs real script shaping (matras,
 * conjuncts), so those lines are shaped by the browser with Noto Sans
 * Gujarati and drawn from a high-resolution texture.
 * Text never takes part in the ink pass (its quads would outline as boxes).
 */
import * as THREE from 'three';
import { Text } from 'troika-three-text';

let BASE = '/';
export function setFontBase(base: string): void { BASE = base; }
const GUJ = /[\u0A80-\u0AFF]/;
const GUJ_FAMILY = 'Noto Sans Gujarati Signs';
let gujarati: Promise<void> | null = null;
/** Load the Gujarati face; await this before building a world that uses it. */
export function loadGujarati(): Promise<void> {
  gujarati ??= new FontFace(GUJ_FAMILY, `url(${BASE}fonts/noto-gujarati-700.woff2)`, { weight: '700' }).load().then((f) => { document.fonts.add(f); }).catch(() => undefined);
  return gujarati;
}
function gujaratiText(str: string, size: number, o: TextOpts & { fitW?: number }): THREE.Mesh {
  const px = 160, c = document.createElement('canvas'), g = c.getContext('2d')!, font = `700 ${px}px "${GUJ_FAMILY}", sans-serif`;
  g.font = font;
  const b = g.measureText(str), up = Math.ceil(b.actualBoundingBoxAscent) + 8, h = up + Math.ceil(b.actualBoundingBoxDescent) + 8;
  const w = Math.ceil(b.width) + 24;
  c.width = w; c.height = h;
  g.font = font;
  g.fillStyle = `#${new THREE.Color(o.color ?? '#2b3236').getHexString()}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(str, w / 2, up);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const k = Math.min(size / h, (o.fitW ?? Infinity) / w);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.renderOrder = 2;
  m.userData.lettering = true;
  return m;
}

export interface TextOpts {
  color?: string | number;
  anchorX?: 'left' | 'center' | 'right';
  anchorY?: 'top' | 'middle' | 'bottom';
  maxWidth?: number;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  outline?: number;
  outlineColor?: string | number;
}

/** A single line of SDF text, `size` world units tall. Fits itself into `fitW` if given. */
export function text(str: string, size: number, o: TextOpts & { fitW?: number } = {}): THREE.Object3D {
  if (GUJ.test(str)) return gujaratiText(str, size, o);
  const t = new Text();
  t.text = str;
  t.font = `${BASE}fonts/space-grotesk-700.ttf`;
  t.fontSize = size;
  t.color = o.color ?? '#2b3236';
  t.anchorX = o.anchorX ?? 'center';
  t.anchorY = o.anchorY ?? 'middle';
  if (o.maxWidth) t.maxWidth = o.maxWidth;
  t.textAlign = o.align ?? 'center';
  t.lineHeight = o.lineHeight ?? 1.15;
  t.letterSpacing = o.letterSpacing ?? 0;
  if (o.outline) { t.outlineWidth = o.outline; t.outlineColor = o.outlineColor ?? '#000000'; }
  (t.material as THREE.Material).depthWrite = false;
  t.renderOrder = 2;
  t.sync(() => {
    if (!o.fitW) return;
    const bb = t.textRenderInfo?.blockBounds;
    if (!bb) return;
    const w = bb[2] - bb[0];
    if (w > o.fitW) t.scale.setScalar(o.fitW / w);
  });
  return t;
}

/** Wait until every text under `root` has finished laying out. */
export function textsReady(root: THREE.Object3D, timeout = 4000): Promise<void> {
  const ts: Text[] = [];
  root.traverse((o) => { if (o instanceof Text) ts.push(o); });
  const t0 = performance.now();
  return new Promise((res) => {
    const poll = () => {
      if (ts.every((t) => t.textRenderInfo) || performance.now() - t0 > timeout) res();
      else setTimeout(poll, 50);
    };
    poll();
  });
}
