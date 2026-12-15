/**
 * World text and surfaces for the 3D scenes: crisp SDF text (troika) for
 * signposts, billboards and screens built into objects, rounded screen
 * shapes, textures and the Real/Hologram palette. There are no cards.
 */
import * as THREE from 'three';
import { Text } from 'troika-three-text';
import type { Theme } from '../utils/prefs.ts';

// ---- theme --------------------------------------------------------------------------
export interface Palette { ink: THREE.Color; mute: THREE.Color; accent: THREE.Color; glass: THREE.Color; glassA: number; border: THREE.Color; borderA: number; btn: THREE.Color; btnA: number; onAccent: THREE.Color }
const PALETTES: Record<Theme, Palette> = {
  real: { ink: new THREE.Color(0xf4f4f6), mute: new THREE.Color(0xaab0bb), accent: new THREE.Color(0xffffff), glass: new THREE.Color(0x0b0c10), glassA: 0.74, border: new THREE.Color(0xffffff), borderA: 0.22, btn: new THREE.Color(0xffffff), btnA: 0.09, onAccent: new THREE.Color(0x0b0c10) },
  holo: { ink: new THREE.Color(0xdffaff), mute: new THREE.Color(0x86c3cf), accent: new THREE.Color(0x4fe3ff), glass: new THREE.Color(0x021a22), glassA: 0.7, border: new THREE.Color(0x4fe3ff), borderA: 0.55, btn: new THREE.Color(0x4fe3ff), btnA: 0.12, onAccent: new THREE.Color(0x001318) },
};
let theme: Theme = 'real';
const themeListeners = new Set<() => void>();
export const palette = (): Palette => PALETTES[theme];
export function setUITheme(t: Theme): void { theme = t; themeListeners.forEach((f) => f()); }
export function onUITheme(f: () => void): () => void { themeListeners.add(f); return () => themeListeners.delete(f); }

// ---- fonts --------------------------------------------------------------------------
let fontBase = '/';
export function setFontBase(base: string): void { fontBase = base; }
export const font = (w: 400 | 500 | 600 = 400): string => `${fontBase}fonts/space-grotesk-latin-${w}-normal.woff`;

// ---- shapes -------------------------------------------------------------------------
/** Rounded-rectangle glass: SDF box, soft vertical gradient, thin border, optional texture. */
export function roundedMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSize: { value: new THREE.Vector2(100, 100) }, uRadius: { value: 14 },
      uFill: { value: new THREE.Color() }, uFillA: { value: 0.7 },
      uBorder: { value: new THREE.Color() }, uBorderA: { value: 0.2 }, uBorderW: { value: 1.2 },
      uMap: { value: null }, uUseMap: { value: 0 }, uOpacity: { value: 1 }, uGlow: { value: 0 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uSize; uniform float uRadius; uniform vec3 uFill; uniform float uFillA;
      uniform vec3 uBorder; uniform float uBorderA; uniform float uBorderW;
      uniform sampler2D uMap; uniform float uUseMap; uniform float uOpacity; uniform float uGlow;
      varying vec2 vUv;
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 p = (vUv - 0.5) * uSize;
        float d = box(p, uSize * 0.5, uRadius);
        float aa = fwidth(d);
        float inside = 1.0 - smoothstep(-aa, aa, d);
        float border = 1.0 - smoothstep(uBorderW - aa, uBorderW + aa, abs(d + uBorderW * 0.5));
        vec3 fill = uFill * (1.0 + (vUv.y - 0.5) * 0.25);
        vec4 col = vec4(fill, uFillA);
        if (uUseMap > 0.5) col = texture2D(uMap, vUv);
        col.rgb = mix(col.rgb, uBorder, border * uBorderA);
        col.a = max(col.a, border * uBorderA);
        col.rgb += uBorder * uGlow * 0.25;
        gl_FragColor = vec4(col.rgb, col.a * inside * uOpacity);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
}

export function roundedRect(w: number, h: number, radius: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), roundedMaterial());
  m.scale.set(w, h, 1);
  m.material.uniforms.uSize!.value.set(w, h);
  m.material.uniforms.uRadius!.value = radius;
  return m;
}

// ---- text ---------------------------------------------------------------------------
export type Tone = 'ink' | 'mute' | 'accent' | 'onAccent';
export interface TextOpts { size?: number; weight?: 400 | 500 | 600; tone?: Tone; maxWidth?: number; align?: 'left' | 'center' | 'right'; lineHeight?: number; anchorX?: string; anchorY?: string; letterSpacing?: number }

/**
 * Space Grotesk has no arrows or emoji, and troika would try to fetch a
 * fallback font from a CDN for them (and draw nothing if that fails). Keep
 * text inside the font.
 */
export const fontSafe = (s: string): string =>
  s.replace(/\s*\u2192\s*/g, ' to ').replace(/[\u2190-\u21ff]/g, '').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim();

export function makeText(str: string, o: TextOpts = {}): Text {
  const t = new Text();
  t.text = fontSafe(str);
  t.font = font(o.weight ?? 400);
  t.fontSize = o.size ?? 15;
  t.lineHeight = o.lineHeight ?? 1.4;
  t.letterSpacing = o.letterSpacing ?? 0;
  t.maxWidth = o.maxWidth ?? Infinity;
  t.textAlign = o.align ?? 'left';
  t.anchorX = o.anchorX ?? 'left';
  t.anchorY = o.anchorY ?? 'top';
  t.material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  t.color = palette()[o.tone ?? 'ink'];
  t.userData.tone = o.tone ?? 'ink';
  t.renderOrder = 3;
  return t;
}
export const syncText = (t: Text): Promise<void> => new Promise((res) => t.sync(() => res()));
export function textHeight(t: Text): number {
  const b = t.textRenderInfo?.blockBounds;
  return b ? b[3] - b[1] : 0;
}
export function textWidth(t: Text): number {
  const b = t.textRenderInfo?.blockBounds;
  return b ? b[2] - b[0] : 0;
}

// ---- interaction contract (implemented by the app's picker) -----------------------
export interface Pickable {
  object: THREE.Object3D;
  onTap(): void;
  onHover?(on: boolean): void;
  /** Accessible name, used by the keyboard/screen-reader mirror. */
  label?: string;
}
/** Load an image URL as a texture (sRGB). */
export function loadTexture(url: string): Promise<THREE.Texture> {
  return new THREE.TextureLoader().loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
}

/** Rasterise an SVG string (posters, cartridges) to a texture. */
export async function svgTexture(svg: string, w: number, h: number): Promise<THREE.Texture> {
  const src = svg.replace(/^<svg /, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `);
  const img = new Image();
  img.decoding = 'async';
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
