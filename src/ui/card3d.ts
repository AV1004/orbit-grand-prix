/**
 * Glass / hologram cards that live in 3D, with crisp SDF text (troika).
 *
 * Cards are authored in "pixels": the app scales the HUD group so one unit
 * is one CSS pixel at the planet's depth, so type stays readable on a phone
 * and on a 4K screen alike. Cards never become flat HTML panels.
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
export interface UIEnv {
  pick: { add(p: Pickable): void; remove(o: THREE.Object3D): void };
  click(): void;
  openUrl(url: string, download?: boolean): void;
}

// ---- buttons ------------------------------------------------------------------------
export interface ButtonSpec { label: string; onTap?: () => void; href?: string; download?: boolean; primary?: boolean }

export class Button3D {
  readonly group = new THREE.Group();
  readonly bg: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly text: Text;
  readonly spec: ButtonSpec;
  width = 0;
  readonly height = 40;
  private hovered = false;
  private readonly env: UIEnv;

  constructor(spec: ButtonSpec, env: UIEnv) {
    this.spec = spec; this.env = env;
    this.text = makeText(spec.label, { size: 14, weight: 500, tone: spec.primary ? 'onAccent' : 'ink', anchorX: 'center', anchorY: 'middle' });
    this.bg = roundedRect(10, this.height, 20);
    this.bg.renderOrder = 2;
    this.group.add(this.bg, this.text);
  }
  async build(): Promise<void> {
    await syncText(this.text);
    this.width = Math.max(96, textWidth(this.text) + 36);
    this.bg.scale.set(this.width, this.height, 1);
    this.bg.material.uniforms.uSize!.value.set(this.width, this.height);
    this.bg.position.set(this.width / 2, -this.height / 2, 0);
    this.text.position.set(this.width / 2, -this.height / 2 + 1, 0.1);
    this.applyTheme();
  }
  applyTheme(): void {
    const p = palette(), u = this.bg.material.uniforms;
    u.uFill!.value.copy(this.spec.primary ? p.accent : p.btn);
    u.uFillA!.value = this.spec.primary ? 0.95 : p.btnA + (this.hovered ? 0.12 : 0);
    u.uBorder!.value.copy(p.border);
    u.uBorderA!.value = this.spec.primary ? 0 : p.borderA + (this.hovered ? 0.3 : 0);
    u.uGlow!.value = this.hovered ? 1 : 0;
    this.text.color = p[this.spec.primary ? 'onAccent' : 'ink'];
  }
  register(): void {
    this.env.pick.add({
      object: this.bg,
      label: this.spec.label,
      onTap: () => {
        this.env.click();
        if (this.spec.href) this.env.openUrl(this.spec.href, this.spec.download);
        this.spec.onTap?.();
      },
      onHover: (on) => { this.hovered = on; this.applyTheme(); },
    });
  }
  unregister(): void { this.env.pick.remove(this.bg); }
  setOpacity(o: number): void {
    this.bg.material.uniforms.uOpacity!.value = o;
    this.text.fillOpacity = o;
  }
  dispose(): void { this.unregister(); this.bg.geometry.dispose(); this.bg.material.dispose(); this.text.dispose(); }
}

// ---- panel --------------------------------------------------------------------------
type Item =
  | { kind: 'text'; text: Text; gap: number }
  | { kind: 'image'; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; w: number; h: number; gap: number }
  | { kind: 'buttons'; buttons: Button3D[]; gap: number }
  | { kind: 'chips'; group: THREE.Group; parts: { bg: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; text: Text }[]; h: number; gap: number }
  | { kind: 'space'; h: number };

export interface PanelOpts { width: number; maxHeight?: number; padding?: number }

/**
 * A card: glass background + a vertical stack of text, images, chip rows and
 * buttons. Content taller than maxHeight scrolls (drag or wheel).
 */
export class Panel {
  readonly group = new THREE.Group();
  readonly bg: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly content = new THREE.Group();
  readonly width: number;
  height = 0;
  contentHeight = 0;
  scroll = 0;
  private readonly maxHeight: number;
  private readonly pad: number;
  private readonly items: Item[] = [];
  private readonly env: UIEnv;
  private opacity = 1;
  private readonly unTheme: () => void;

  constructor(env: UIEnv, o: PanelOpts) {
    this.env = env;
    this.width = o.width;
    this.maxHeight = o.maxHeight ?? 10000;
    this.pad = o.padding ?? 22;
    this.bg = roundedRect(o.width, 100, 18);
    this.bg.renderOrder = 1;
    this.group.add(this.bg, this.content);
    this.unTheme = onUITheme(() => this.applyTheme());
  }

  get innerWidth(): number { return this.width - this.pad * 2; }

  text(str: string, o: TextOpts & { gap?: number } = {}): this {
    const t = makeText(str, { maxWidth: this.innerWidth, ...o });
    this.items.push({ kind: 'text', text: t, gap: o.gap ?? 10 });
    this.content.add(t);
    return this;
  }
  image(tex: THREE.Texture, aspect: number, o: { width?: number; gap?: number; radius?: number } = {}): this {
    const w = o.width ?? this.innerWidth, h = w / aspect;
    const mesh = roundedRect(w, h, o.radius ?? 10);
    mesh.material.uniforms.uMap!.value = tex;
    mesh.material.uniforms.uUseMap!.value = 1;
    mesh.material.uniforms.uBorderA!.value = 0;
    mesh.renderOrder = 2;
    this.items.push({ kind: 'image', mesh, w, h, gap: o.gap ?? 12 });
    this.content.add(mesh);
    return this;
  }
  buttons(specs: ButtonSpec[], gap = 14): this {
    const buttons = specs.map((s) => new Button3D(s, this.env));
    for (const b of buttons) this.content.add(b.group);
    this.items.push({ kind: 'buttons', buttons, gap });
    return this;
  }
  chips(labels: string[], gap = 10): this {
    const group = new THREE.Group();
    const parts = labels.map((l) => {
      const text = makeText(l, { size: 12.5, weight: 500, tone: 'ink', anchorX: 'center', anchorY: 'middle' });
      const bg = roundedRect(10, 26, 13);
      bg.renderOrder = 2;
      group.add(bg, text);
      return { bg, text };
    });
    this.content.add(group);
    this.items.push({ kind: 'chips', group, parts, h: 0, gap });
    return this;
  }
  space(h: number): this { this.items.push({ kind: 'space', h }); return this; }

  /** Measure text, stack items, size the glass. Call once after adding items. */
  async build(): Promise<this> {
    await Promise.all(this.items.map(async (it) => {
      if (it.kind === 'text') await syncText(it.text);
      if (it.kind === 'buttons') await Promise.all(it.buttons.map((b) => b.build()));
      if (it.kind === 'chips') await Promise.all(it.parts.map((p) => syncText(p.text)));
    }));
    let y = -this.pad;
    this.items.forEach((it, i) => {
      if (i > 0 && it.kind !== 'space') y -= it.gap;
      if (it.kind === 'text') { it.text.position.set(this.pad, y, 0.1); y -= textHeight(it.text); }
      else if (it.kind === 'image') { it.mesh.position.set(this.pad + it.w / 2, y - it.h / 2, 0.05); y -= it.h; }
      else if (it.kind === 'buttons') {
        let x = this.pad, rowY = y;
        for (const b of it.buttons) {
          if (x + b.width > this.width - this.pad + 0.5 && x > this.pad) { x = this.pad; rowY -= b.height + 10; }
          b.group.position.set(x, rowY, 0.1);
          x += b.width + 10;
        }
        y = rowY - 40;
      } else if (it.kind === 'chips') {
        let x = this.pad, rowY = y;
        for (const p of it.parts) {
          const w = textWidth(p.text) + 22;
          if (x + w > this.width - this.pad && x > this.pad) { x = this.pad; rowY -= 34; }
          p.bg.scale.set(w, 26, 1);
          p.bg.material.uniforms.uSize!.value.set(w, 26);
          p.bg.position.set(x + w / 2, rowY - 13, 0.05);
          p.text.position.set(x + w / 2, rowY - 12, 0.1);
          x += w + 8;
        }
        y = rowY - 26;
      } else if (it.kind === 'space') y -= it.h;
    });
    this.contentHeight = -y + this.pad;
    this.height = Math.min(this.contentHeight, this.maxHeight);
    this.bg.scale.set(this.width, this.height, 1);
    this.bg.material.uniforms.uSize!.value.set(this.width, this.height);
    this.bg.position.set(this.width / 2, -this.height / 2, 0);
    this.applyTheme();
    this.applyScroll();
    return this;
  }

  get scrollable(): boolean { return this.contentHeight > this.height + 1; }

  scrollBy(dy: number): void {
    if (!this.scrollable) return;
    this.scroll = THREE.MathUtils.clamp(this.scroll + dy, 0, this.contentHeight - this.height);
    this.applyScroll();
  }

  private applyScroll(): void {
    this.content.position.y = this.scroll;
    const top = -this.scroll, bottom = -this.scroll - this.height;
    // panel-local clip, expressed in each text's local space
    for (const it of this.items) {
      if (it.kind === 'text') {
        const ty = it.text.position.y;
        it.text.clipRect = this.scrollable ? [-1e4, bottom - ty + 4, 1e4, top - ty - 4] : null;
      } else if (it.kind === 'image') {
        const vis = it.mesh.position.y + it.h / 2 <= top + 2 && it.mesh.position.y - it.h / 2 >= bottom - 2;
        it.mesh.visible = vis;
      } else if (it.kind === 'buttons') {
        for (const b of it.buttons) b.group.visible = b.group.position.y <= top + 2 && b.group.position.y - b.height >= bottom - 2;
      } else if (it.kind === 'chips') {
        for (const p of it.parts) { const v = p.bg.position.y + 13 <= top + 2 && p.bg.position.y - 13 >= bottom - 2; p.bg.visible = v; p.text.visible = v; }
      }
    }
  }

  applyTheme(): void {
    const p = palette(), u = this.bg.material.uniforms;
    u.uFill!.value.copy(p.glass); u.uFillA!.value = p.glassA;
    u.uBorder!.value.copy(p.border); u.uBorderA!.value = p.borderA;
    for (const it of this.items) {
      if (it.kind === 'text') it.text.color = p[(it.text.userData.tone as Tone) ?? 'ink'];
      if (it.kind === 'buttons') it.buttons.forEach((b) => b.applyTheme());
      if (it.kind === 'chips') for (const c of it.parts) {
        const cu = c.bg.material.uniforms;
        cu.uFill!.value.copy(p.btn); cu.uFillA!.value = p.btnA; cu.uBorder!.value.copy(p.border); cu.uBorderA!.value = p.borderA * 0.8;
        c.text.color = p.ink;
      }
    }
    this.setOpacity(this.opacity);
  }

  /** Register buttons with the picker (and the panel itself, for scrolling). */
  register(): void {
    for (const it of this.items) if (it.kind === 'buttons') it.buttons.forEach((b) => b.register());
    this.bg.userData.panel = this;
  }
  unregister(): void {
    for (const it of this.items) if (it.kind === 'buttons') it.buttons.forEach((b) => b.unregister());
  }
  /** Every button label + action, for the keyboard mirror. */
  get buttonList(): Button3D[] {
    return this.items.flatMap((it) => (it.kind === 'buttons' ? it.buttons : []));
  }

  setOpacity(o: number): void {
    this.opacity = o;
    this.bg.material.uniforms.uOpacity!.value = o;
    for (const it of this.items) {
      if (it.kind === 'text') it.text.fillOpacity = o;
      if (it.kind === 'image') it.mesh.material.uniforms.uOpacity!.value = o;
      if (it.kind === 'buttons') it.buttons.forEach((b) => b.setOpacity(o));
      if (it.kind === 'chips') it.parts.forEach((c) => { c.bg.material.uniforms.uOpacity!.value = o; c.text.fillOpacity = o; });
    }
  }

  dispose(): void {
    this.unTheme();
    this.unregister();
    this.bg.geometry.dispose(); this.bg.material.dispose();
    for (const it of this.items) {
      if (it.kind === 'text') it.text.dispose();
      if (it.kind === 'image') { it.mesh.geometry.dispose(); it.mesh.material.dispose(); }
      if (it.kind === 'buttons') it.buttons.forEach((b) => b.dispose());
      if (it.kind === 'chips') it.parts.forEach((c) => { c.text.dispose(); c.bg.geometry.dispose(); c.bg.material.dispose(); });
    }
    this.group.removeFromParent();
  }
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
