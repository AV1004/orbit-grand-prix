/**
 * Pointer input → intentions.
 *
 *   tap                         pick (screen-space, generous margins), else
 *                               report where it landed (left third / right two-thirds)
 *   long press                  held still ~0.6 s
 *   one-finger / mouse drag     orbit the camera, or spin the open content
 *                               when the drag starts on it
 *   two-finger drag             spin the open content
 *   pinch / wheel               zoom
 *   mouse hover                 rim glow + pointer cursor
 */
import * as THREE from 'three';

export type DragTarget = 'camera' | 'content';

export interface InputHandlers {
  /** Ray-pick under a screen point. */
  hitTest(ndc: THREE.Vector2): { onTap?: () => void; hover?: (on: boolean) => void; drag: DragTarget; key?: unknown } | null;
  /** A tap that hit nothing pickable; x01/y01 are 0..1 across the canvas. */
  onTapEmpty(x01: number, y01: number): void;
  /** Finger or mouse held still (~0.6 s). */
  onLongPress(): void;
  /** Any tap (used to skip flights and the intro). Return true to swallow it. */
  onAnyTap(): boolean;
  orbit(dx: number, dy: number): void;
  rotate(dx: number, dy: number): void;
  zoom(factor: number): void;
  onInteract(): void;
}

export class Input {
  private readonly el: HTMLElement;
  private readonly h: InputHandlers;
  private readonly pointers = new Map<number, { x: number; y: number; sx: number; sy: number; t: number }>();
  private dragTarget: DragTarget = 'camera';
  private moved = false;
  private pinchDist = 0;
  private pinchMid = new THREE.Vector2();
  private hovered: { hover?: (on: boolean) => void; key?: unknown } | null = null;
  private readonly ndc = new THREE.Vector2();
  private lastMove: PointerEvent | null = null;
  private pressTimer = 0;
  private longFired = false;

  constructor(el: HTMLElement, h: InputHandlers) {
    this.el = el; this.h = h;
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.cancel);
    el.addEventListener('pointerleave', this.leave);
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', this.noMenu);
  }

  private toNdc(x: number, y: number): THREE.Vector2 {
    const r = this.el.getBoundingClientRect();
    return this.ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  private readonly down = (e: PointerEvent) => {
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    this.h.onInteract();
    if (this.pointers.size === 1) {
      this.moved = false;
      this.longFired = false;
      window.clearTimeout(this.pressTimer);
      this.pressTimer = window.setTimeout(() => {
        if (!this.moved && this.pointers.size === 1) { this.longFired = true; this.h.onLongPress(); }
      }, 600);
      this.dragTarget = this.h.hitTest(this.toNdc(e.clientX, e.clientY))?.drag ?? 'camera';
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      this.pinchMid.set((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      this.moved = true;
    }
  };

  private readonly move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') this.lastMove = e; // hover is resolved once per frame
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.sx, p.y - p.sy) > 7) { this.moved = true; window.clearTimeout(this.pressTimer); }
    if (this.pointers.size === 1 && this.moved) {
      const t = this.dragTarget;
      if (t === 'camera') this.h.orbit(dx, dy);
      else this.h.rotate(dx, dy);
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (this.pinchDist > 0) this.h.zoom(this.pinchDist / d);
      this.pinchDist = d;
      const mx = (a!.x + b!.x) / 2, my = (a!.y + b!.y) / 2;
      this.h.rotate(mx - this.pinchMid.x, my - this.pinchMid.y);
      this.pinchMid.set(mx, my);
    }
  };

  private readonly up = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    window.clearTimeout(this.pressTimer);
    if (!p) return;
    if (this.pointers.size === 0 && !this.moved && !this.longFired) {
      if (this.h.onAnyTap()) return;
      const hit = this.h.hitTest(this.toNdc(e.clientX, e.clientY));
      if (hit?.onTap) hit.onTap();
      else {
        const r = this.el.getBoundingClientRect();
        this.h.onTapEmpty((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }
    }
    if (this.pointers.size < 2) this.pinchDist = 0;
  };

  private readonly noMenu = (e: Event) => { e.preventDefault(); };
  private readonly cancel = (e: PointerEvent) => { this.pointers.delete(e.pointerId); window.clearTimeout(this.pressTimer); };
  private readonly leave = () => { this.lastMove = null; this.setHover(null); };

  private readonly wheel = (e: WheelEvent) => {
    e.preventDefault();
    this.h.onInteract();
    this.h.zoom(Math.exp(e.deltaY * 0.0012));
  };

  private setHover(next: { hover?: (on: boolean) => void; key?: unknown } | null): void {
    if (this.hovered?.key === next?.key && this.hovered?.hover === next?.hover) return;
    this.hovered?.hover?.(false);
    this.hovered = next;
    next?.hover?.(true);
    this.el.style.cursor = next?.hover ? 'pointer' : '';
  }

  /** Once per frame: resolve mouse hover (bodies move under a still cursor too). */
  frame(): void {
    if (this.pointers.size || !this.lastMove) return;
    const hit = this.h.hitTest(this.toNdc(this.lastMove.clientX, this.lastMove.clientY));
    this.setHover(hit?.hover ? hit : null);
  }

  clearHover(): void { this.setHover(null); }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.down);
    this.el.removeEventListener('pointermove', this.move);
    this.el.removeEventListener('pointerup', this.up);
    this.el.removeEventListener('pointercancel', this.cancel);
    this.el.removeEventListener('pointerleave', this.leave);
    this.el.removeEventListener('wheel', this.wheel);
    this.el.removeEventListener('contextmenu', this.noMenu);
    window.clearTimeout(this.pressTimer);
  }
}
