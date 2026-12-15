/**
 * A reel of original artwork around a planet: film posters on Saturn, game
 * cartridges on Neptune. Drag to spin; the piece that comes to the front
 * opens its card. All art is drawn by src/ui/posters.ts (no official art).
 */
import * as THREE from 'three';
import type { Favourite } from '../content/portfolio.ts';
import type { BodyKey } from '../space/bodies.ts';
import { bodyDef } from '../space/bodies.ts';
import { svgTexture, type Panel } from '../ui/card3d.ts';
import { posterSVG } from '../ui/posters.ts';
import { Carousel, flat, Hover, makeSection, mesh, pager } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { Layout, Section, SectionCtx } from './types.ts';

export interface ReelSpec {
  key: BodyKey;
  items: Favourite[];
  kind: 'poster' | 'cartridge';
  eyebrow: string;
  radius: number;
  tilt: number;
  offset: number;
}

function poster(tex: THREE.Texture, h: number): THREE.Group {
  const g = new THREE.Group();
  const w = h * (2 / 3);
  g.add(mesh(new THREE.BoxGeometry(w * 1.05, h * 1.04, h * 0.02), flat(0x15161a)));
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xdcdcdc, toneMapped: false }));
  art.position.z = h * 0.012;
  g.add(art);
  return g;
}

function cartridge(tex: THREE.Texture, h: number, hue: number): THREE.Group {
  const g = new THREE.Group();
  const w = h * 0.9;
  const shell = flat(new THREE.Color().setHSL(hue, 0.08, 0.32), { roughness: 0.6 });
  g.add(mesh(new THREE.BoxGeometry(w, h, h * 0.16), shell));
  g.add(mesh(new THREE.BoxGeometry(w * 0.92, h * 0.1, h * 0.17), flat(0x222326), 0, h * 0.42, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(w * 0.08, h * 0.08, h * 0.04), flat(0xc9a64a, { metalness: 0.8, roughness: 0.3 }), (i - 2.5) * w * 0.13, -h * 0.5, 0));
  // label: the middle of the poster art, square-ish
  const lw = w * 0.78, lh = h * 0.62;
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(1, (lh / lw) * (2 / 3) * 1.0);
  t.offset.set(0, (1 - t.repeat.y) / 2);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), new THREE.MeshBasicMaterial({ map: t, color: 0xdcdcdc, toneMapped: false }));
  label.position.set(0, -h * 0.04, h * 0.081);
  g.add(label);
  return g;
}

export function makeReel(ctx: SectionCtx, spec: ReelSpec): Section {
  const r = bodyDef(spec.key).r;
  const hover = new Hover();
  let carousel: Carousel | null = null;
  let current = 0;
  let shown = -1;

  const fill = (i: number) => (p: Panel) => {
    const f = spec.items[i]!;
    eyebrow(p, spec.eyebrow);
    title(p, f.title, 22);
    if (f.note) p.text(f.note, { size: 13, tone: 'mute', gap: 4 });
    body(p, `Original ${spec.kind === 'poster' ? 'poster' : 'label'} art: ${f.motif}.`, 12);
    eyebrow(p, 'All of them', 18);
    p.chips(spec.items.map((x) => x.title), 8);
    p.buttons(pager(spec.items.length, i, (j) => { void select(j, undefined, true); }), 16);
  };
  function select(i: number, L?: Layout, spin = false): Promise<void> {
    current = i; shown = i;
    if (spin) carousel?.bringToFront(i);
    hover.selected = carousel?.items[i] ?? null;
    return sec.host.show(fill(i), L);
  }

  const sec = makeSection(ctx, {
    async props() {
      const texs = await Promise.all(spec.items.map((f, i) => svgTexture(posterSVG(f, i), 400, 600)));
      const h = r * (spec.kind === 'poster' ? 0.62 : 0.5);
      const items = texs.map((t, i) => (spec.kind === 'poster' ? poster(t, h) : cartridge(t, h, i / texs.length)));
      carousel = new Carousel(items, r * spec.radius, spec.tilt, 0.06);
      carousel.angle = Math.PI / 2;
      const root = new THREE.Group();
      root.add(carousel.group);
      root.position.y = r * spec.offset;
      const pickables = items.map((o, i) => ({ object: o, label: spec.items[i]!.title, onTap: () => { ctx.click(); void select(i, undefined, true); }, onHover: hover.track(o) }));
      let settle = 0;
      return {
        root, pickables, extent: spec.radius + 0.35,
        rotate(dx) { carousel!.drag(dx); settle = 0.5; return true; },
        update(dt) {
          carousel!.update(dt, ctx.reducedMotion);
          hover.update(dt);
          // when a drag comes to rest, open whatever is at the front
          if (settle > 0) {
            settle -= dt;
            if (Math.abs(carousel!.vel) < 0.002) {
              const f = carousel!.front();
              if (f !== shown) { settle = 0; void select(f); carousel!.bringToFront(f); }
            }
          }
        },
        dispose() { texs.forEach((t) => t.dispose()); },
      };
    },
    card(_h, L) { return select(current, L); },
  });
  return sec;
}
