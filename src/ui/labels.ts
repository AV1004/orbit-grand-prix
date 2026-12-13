/**
 * Floating labels for zones and moons: real <button>s positioned over the
 * canvas each frame. They are clickable, keyboard-focusable and readable by
 * screen readers, unlike text drawn into WebGL.
 *
 * A label hides when its point is behind the camera, too far away, or behind
 * the planet (ray from the camera to the point passes through the sphere).
 */
import type { PerspectiveCamera, Vector3 } from 'three';
import { Vector3 as V3 } from 'three';

export interface LabelSpec {
  key: string;
  text: string;
  sub?: string;
  className?: string;
  /** World position, read every frame (it may move, e.g. a moon). */
  at: Vector3;
  maxDistance: number;
  onClick(): void;
}

const _p = new V3();
const _d = new V3();

export class Labels {
  readonly root: HTMLElement;
  private readonly items: { spec: LabelSpec; el: HTMLButtonElement; shown: boolean }[] = [];
  /** Radius used for planet occlusion (a little under the ground). */
  occluderRadius = 58;
  enabled = true;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('nav');
    this.root.className = 'labels';
    this.root.setAttribute('aria-label', 'Places on the planet');
    parent.appendChild(this.root);
  }

  add(spec: LabelSpec): void {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `label ${spec.className ?? ''}`;
    el.innerHTML = `<span class="label-text"></span>${spec.sub ? '<span class="label-sub"></span>' : ''}`;
    el.querySelector('.label-text')!.textContent = spec.text;
    if (spec.sub) el.querySelector('.label-sub')!.textContent = spec.sub;
    el.addEventListener('click', () => spec.onClick());
    el.hidden = true;
    this.root.appendChild(el);
    this.items.push({ spec, el, shown: false });
  }

  update(camera: PerspectiveCamera, width: number, height: number): void {
    const cam = camera.position;
    for (const it of this.items) {
      let show = this.enabled;
      if (show) {
        const dist = cam.distanceTo(it.spec.at);
        show = dist < it.spec.maxDistance && !occluded(cam, it.spec.at, this.occluderRadius);
        if (show) {
          _p.copy(it.spec.at).project(camera);
          show = _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1;
          if (show) {
            const x = (_p.x * 0.5 + 0.5) * width, y = (-_p.y * 0.5 + 0.5) * height;
            it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
            it.el.style.opacity = String(Math.min(1, (it.spec.maxDistance - dist) / 20));
          }
        }
      }
      if (show !== it.shown) {
        it.shown = show;
        it.el.hidden = !show;
      }
    }
  }

  dispose(): void {
    this.root.remove();
  }
}

/** Does the segment camera→point pass through the sphere of radius r at the origin? */
function occluded(cam: Vector3, point: Vector3, r: number): boolean {
  _d.subVectors(point, cam);
  const len = _d.length();
  _d.divideScalar(len);
  const b = cam.dot(_d);
  const c = cam.lengthSq() - r * r;
  const disc = b * b - c;
  if (disc < 0) return false;
  const t = -b - Math.sqrt(disc);
  return t > 0 && t < len - 0.5;
}
