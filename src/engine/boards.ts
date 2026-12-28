/**
 * Boards: tap a building and it lights up floor by floor while a board rises
 * out of its sign with two or three short lines on it. The camera then takes a
 * straight look at the board, as close as the screen allows (`CamRig.read`).
 * A board is part of the world: posts, a frame, a row of bulbs along the top.
 */
import * as THREE from 'three';
import { LAMPM } from './core.ts';
import { V3, type Kit } from './kit.ts';
import { text } from './text.ts';

export interface BoardOpts {
  /** width of the board */
  w?: number;
  /** height of its lower edge, and how far in front of the building it stands */
  y: number; z: number;
  /** also in the reading shot: this much of the sign below the board */
  below?: number;
  /** parts that light up, lowest first */
  lit?: (add: (w: number, h: number, d: number, x: number, y: number, z: number) => void) => void;
}

const SIZE = 0.088, PAD = 0.1, MARK = 0.12, GAP = 0.07;
type Laid = THREE.Object3D & { textRenderInfo?: { blockBounds: [number, number, number, number] } | null };

export class Board {
  readonly g: THREE.Group;
  /** the words, for screen readers */
  readonly words: string;
  /** middle and size of the reading shot (in the board's own space) */
  readonly mid = new V3();
  readonly w: number;
  h = 1;
  open = false;
  /** has been read: its glint stays off */
  seen = false;
  private k = 0;
  private laid = false;
  private readonly panel: THREE.Group;
  private readonly rows: { t: Laid; mark: THREE.Mesh }[] = [];
  private readonly frame: THREE.Mesh;
  private readonly face: THREE.Mesh;
  private readonly posts: THREE.Mesh[] = [];
  private readonly bulbs: THREE.Object3D;
  private readonly lamps: THREE.Mesh[] = [];
  private readonly o: BoardOpts;

  /** `host` is the building, already standing in its place. */
  constructor(k: Kit, host: THREE.Object3D, title: string, lines: string[], o: BoardOpts) {
    this.o = o;
    const W = (this.w = o.w ?? 1.9);
    this.words = `${title}: ${lines.join('. ')}.`;
    const g = (this.g = k.dyn(k.G(host.parent)));
    g.position.copy(host.position);
    g.quaternion.copy(host.quaternion);
    const p = (this.panel = k.G(g));
    p.position.set(0, o.y, o.z);
    this.frame = k.B(W + 0.06, 1, 0.05, 0x7d5a3c, 0, 0, 0, p);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(W, 1), k.neon('#f3eddc'));
    this.face.position.z = 0.029;
    p.add(this.face);
    for (const x of [-W * 0.42, W * 0.42]) this.posts.push(k.B(0.05, 1, 0.05, 0x4a5257, x, 0, -0.05, p));
    const ink = k.neon('#2b8a7e');
    for (const l of lines) {
      const t = text(l, SIZE, { color: '#26323a', anchorX: 'left', anchorY: 'top', align: 'left', maxWidth: W - PAD * 2 - MARK, lineHeight: 1.18 }) as Laid;
      p.add(t);
      k.nopass(t);
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.055), ink);
      p.add(mark);
      this.rows.push({ t, mark });
    }
    this.bulbs = k.G(p);
    for (let i = 0, n = Math.round(W / 0.19); i < n; i++) k.Sp(0.03, LAMPM, (i / (n - 1) - 0.5) * W, 0.05, 0, this.bulbs, 1);
    const glow = k.basic(0xffd98a);
    o.lit?.((w, h, d, x, y, z) => { const m = k.B(w, h, d, glow, x, y, z, g); m.castShadow = false; this.lamps.push(m); });
    k.tappable(host, title, undefined, () => k.actions.board?.(this));
    k.boards.push(this);
  }

  /** Lines wrap to the board's width, and the board is as tall as its lines. */
  private lay(): void {
    if (this.laid || !this.rows.every((r) => r.t.textRenderInfo)) return;
    this.laid = true;
    const hs = this.rows.map((r) => { const b = r.t.textRenderInfo!.blockBounds; return b[3] - b[1]; });
    const H = hs.reduce((a, b) => a + b, 0) + GAP * (hs.length - 1) + PAD * 2;
    let y = H - PAD;
    this.rows.forEach((r, i) => {
      r.t.position.set(-this.w / 2 + PAD + MARK, y, 0.034);
      r.mark.position.set(-this.w / 2 + PAD + 0.03, y - SIZE * 0.62, 0.034);
      y -= hs[i]! + GAP;
    });
    this.frame.scale.y = H + 0.06; this.frame.position.y = H / 2;
    this.face.scale.y = H; this.face.position.y = H / 2;
    for (const p of this.posts) { p.scale.y = H; p.position.y = H / 2; }
    this.bulbs.position.y = H;
    const below = this.o.below ?? 0;
    this.h = H + below + 0.12;
    this.mid.set(0, this.o.y - below + this.h / 2, this.o.z);
  }

  step(dt: number, cut: boolean): void {
    this.lay();
    const to = this.open ? 1 : 0;
    this.k = cut ? to : to > this.k ? Math.min(1, this.k + dt / 0.75) : Math.max(0, this.k - dt / 0.35);
    const k = this.k, up = Math.min(1, k * 1.35) - 1;
    this.panel.visible = k > 0;
    // rises a touch too far, then settles
    this.panel.scale.y = Math.max(0.001, this.open ? 1 + 2.2 * up * up * up + 1.2 * up * up : k * k);
    this.lamps.forEach((m, i) => { m.visible = k * (this.lamps.length + 1) > i + 1; });
  }
}
