/**
 * Shared pieces for the planet sections:
 *
 *   CardHost     one glass card at a time in the HUD; swaps with a fade/slide
 *   makeSection  open/close/update plumbing around a set of 3D props + cards
 *   Carousel     items on a tilted ring around the body; drag to spin
 *   lowPoly…     small helpers for flat-shaded props
 */
import * as THREE from 'three';
import { Panel, makeText, palette, syncText, type Pickable } from '../ui/card3d.ts';
import type { Layout, Section, SectionCtx } from './types.ts';

// ---- cards --------------------------------------------------------------------------
type Fill = (p: Panel, L: Layout) => void;

export class CardHost {
  private readonly ctx: SectionCtx;
  private panel: Panel | null = null;
  private fading: Panel[] = [];
  private fill: Fill | null = null;
  private gen = 0;
  private fade = 0;
  active = false;

  constructor(ctx: SectionCtx) { this.ctx = ctx; }

  /** Build a card from `fill` and swap it in. */
  async show(fill: Fill, L: Layout = this.ctx.layout()): Promise<void> {
    this.fill = fill;
    const gen = ++this.gen;
    const p = new Panel(this.ctx, { width: L.card.w, maxHeight: L.card.h });
    fill(p, L);
    await p.build();
    if (gen !== this.gen || !this.active) { p.dispose(); return; }
    if (this.panel) { this.panel.unregister(); this.fading.push(this.panel); }
    this.panel = p;
    this.fade = 0;
    p.setOpacity(0);
    this.place(L);
    this.ctx.hud.add(p.group);
    p.register();
  }

  private place(L: Layout): void {
    const p = this.panel;
    if (!p) return;
    const top = L.landscape ? Math.min(L.card.y, p.height / 2 + 10) : L.card.y;
    p.group.position.set(L.card.x, top, 0);
    p.group.userData.x = L.card.x;
  }

  relayout(L: Layout): void { if (this.fill && this.active) void this.show(this.fill, L); }

  update(dt: number, reducedMotion: boolean): void {
    if (this.panel && this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt * (reducedMotion ? 8 : 3.2));
      const e = 1 - (1 - this.fade) ** 3;
      this.panel.setOpacity(e);
      if (!reducedMotion) this.panel.group.position.x = (this.panel.group.userData.x as number) + (1 - e) * 26;
    }
    for (const f of this.fading) {
      const o = Math.max(0, (f.bg.material.uniforms.uOpacity!.value as number) - dt * 5);
      f.setOpacity(o);
      if (o <= 0) f.dispose();
    }
    this.fading = this.fading.filter((f) => (f.bg.material.uniforms.uOpacity!.value as number) > 0);
  }

  clear(): void {
    this.gen++;
    this.panel?.dispose();
    this.panel = null;
    this.fading.forEach((f) => f.dispose());
    this.fading = [];
  }
}

// ---- props + section plumbing -------------------------------------------------------
export interface Props {
  /** Added to ctx.stage (world units, centred on the body, facing the camera). */
  root: THREE.Object3D;
  /** Taps on 3D things. Registered while the section is open. */
  pickables: Pickable[];
  /** How far props reach sideways, in body radii (used to shrink them on narrow screens). */
  extent?: number;
  update?(dt: number, t: number): void;
  rotate?(dx: number, dy: number): boolean;
  onOpen?(): void;
  onClose?(): void;
  dispose?(): void;
}

export interface SectionSpec {
  props?(): Promise<Props> | Props;
  /** First card to show on open. */
  card(host: CardHost, L: Layout): void | Promise<void>;
}

export function makeSection(ctx: SectionCtx, spec: SectionSpec): Section & { host: CardHost } {
  const host = new CardHost(ctx);
  let props: Props | null = null;
  let intro = 1;
  const fit = (L: Layout) => {
    if (!props) return;
    const avail = L.landscape ? (L.w - L.card.w - 72) / 2 - 16 : L.w / 2 - 10;
    const need = (props.extent ?? 1.8) * L.planet.r;
    props.root.userData.fit = Math.min(1, avail / Math.max(1, need));
  };
  return {
    host,
    async open(L) {
      props ??= await spec.props?.() ?? null;
      host.active = true;
      if (props) {
        ctx.stage.add(props.root);
        props.pickables.forEach((p) => ctx.pick.add(p));
        props.onOpen?.();
        fit(L);
        intro = ctx.reducedMotion ? 1 : 0;
      }
      await spec.card(host, L);
    },
    close() {
      host.active = false;
      host.clear();
      if (props) {
        props.pickables.forEach((p) => ctx.pick.remove(p.object));
        props.onClose?.();
        props.root.removeFromParent();
      }
    },
    update(dt, t) {
      host.update(dt, ctx.reducedMotion);
      if (!props) return;
      intro = Math.min(1, intro + dt * 1.6);
      const e = 1 - (1 - intro) ** 3;
      props.root.scale.setScalar(((props.root.userData.fit as number) ?? 1) * (0.7 + 0.3 * e));
      props.update?.(dt, t);
    },
    relayout(L) { fit(L); host.relayout(L); },
    rotate(dx, dy) { return props?.rotate?.(dx, dy) ?? false; },
    dispose() {
      host.clear();
      props?.dispose?.();
      props?.root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
        if ('dispose' in o && typeof (o as { dispose?: unknown }).dispose === 'function' && !(o instanceof THREE.Mesh)) (o as unknown as { dispose(): void }).dispose();
      });
    },
  };
}

// ---- carousel ---------------------------------------------------------------------------
/**
 * Items on a ring around the body (in stage space, which already faces the
 * camera). Positions are computed, so items always face the viewer.
 */
export class Carousel {
  readonly group = new THREE.Group();
  readonly items: THREE.Object3D[];
  angle = 0;
  vel = 0;
  radius: number;
  tilt: number;
  auto: number;
  /** Ellipse squash: 1 = circle seen from the tilt angle. */
  private readonly e = new THREE.Euler();
  private readonly m = new THREE.Matrix4();
  private target: number | null = null;

  constructor(items: THREE.Object3D[], radius: number, tilt = 0.32, auto = 0.08) {
    this.items = items; this.radius = radius; this.tilt = tilt; this.auto = auto;
    items.forEach((i) => this.group.add(i));
  }

  /** Spin so item `i` comes to the front. */
  bringToFront(i: number): void {
    const step = (Math.PI * 2) / this.items.length;
    let a = Math.PI / 2 - i * step;
    // nearest equivalent angle
    a += Math.round((this.angle - a) / (Math.PI * 2)) * Math.PI * 2;
    this.target = a;
  }

  /** Index of the item nearest the viewer. */
  front(): number {
    const step = (Math.PI * 2) / this.items.length;
    const raw = (Math.PI / 2 - this.angle) / step;
    const n = this.items.length;
    return ((Math.round(raw) % n) + n) % n;
  }

  drag(dx: number): void { this.vel += dx * 0.0035; this.target = null; }

  update(dt: number, reducedMotion: boolean): void {
    if (this.target !== null) {
      const d = this.target - this.angle;
      this.angle += d * Math.min(1, dt * 5);
      if (Math.abs(d) < 0.002) this.target = null;
      this.vel = 0;
    } else {
      this.angle += this.vel + (reducedMotion ? 0 : this.auto * dt);
      this.vel *= Math.pow(0.04, dt);
    }
    this.e.set(this.tilt, 0, 0);
    this.m.makeRotationFromEuler(this.e);
    const step = (Math.PI * 2) / this.items.length;
    this.items.forEach((it, i) => {
      const a = this.angle + i * step;
      it.position.set(Math.cos(a) * this.radius, 0, Math.sin(a) * this.radius).applyMatrix4(this.m);
    });
  }
}

// ---- props helpers ---------------------------------------------------------------------
export const flat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.65, metalness: 0.1, ...o });

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

/** Text that lives among the 3D props (depth tested, lit by nothing). */
export function worldText(str: string, size: number, o: { weight?: 400 | 500 | 600; tone?: 'ink' | 'mute' | 'accent'; anchorX?: string; maxWidth?: number; align?: 'left' | 'center' | 'right' } = {}) {
  const t = makeText(str, { size, weight: o.weight ?? 500, tone: o.tone ?? 'ink', anchorX: o.anchorX ?? 'center', anchorY: 'middle', maxWidth: o.maxWidth, align: o.align ?? 'center' });
  (t.material as THREE.MeshBasicMaterial).depthTest = true;
  t.renderOrder = 0;
  void syncText(t);
  return t;
}

/** Hover feedback for a prop: eases scale and lifts emissive. */
export class Hover {
  private readonly items = new Map<THREE.Object3D, { on: boolean; k: number; base: number }>();
  track(o: THREE.Object3D): (on: boolean) => void {
    this.items.set(o, { on: false, k: 0, base: o.scale.x });
    return (on) => { this.items.get(o)!.on = on; };
  }
  /** Mark an item as selected (stays slightly enlarged). */
  selected: THREE.Object3D | null = null;
  update(dt: number): void {
    for (const [o, s] of this.items) {
      const goal = s.on ? 1 : o === this.selected ? 0.6 : 0;
      s.k += (goal - s.k) * Math.min(1, dt * 10);
      o.scale.setScalar(s.base * (1 + 0.18 * s.k));
    }
  }
}

/** A soft additive glow sprite (accent colour), for beacons and engines. */
export function glowSprite(size: number, color?: THREE.Color): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: color ?? palette().accent, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

/** Object-space point on a body for a latitude/longitude (matches the texture lookup). */
export function latLon(lat: number, lon: number, r: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = ((lon + 180) * Math.PI) / 180, p = (lat * Math.PI) / 180;
  return out.set(-Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)).multiplyScalar(r);
}

/** "Prev / Next" for sections that page through a list. */
export function pager(n: number, i: number, go: (j: number) => void): { label: string; onTap: () => void }[] {
  if (n < 2) return [];
  return [
    { label: 'Previous', onTap: () => go((i - 1 + n) % n) },
    { label: 'Next', onTap: () => go((i + 1) % n) },
  ];
}
