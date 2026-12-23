/**
 * Sound, via Howler. OFF by default; the choice is remembered. Sounds are
 * synthesised by scripts/audio.ts (original, no licences).
 *
 *   ambience  deep space drone (loop)
 *   click     taps on worlds and buttons
 *   hover     soft blip when a world lights up
 *   whoosh    a flight between worlds
 *
 * Each world adds its own quiet soundscape (ambient.ts)
 *
 * Howler (and the files) are only fetched when sound is first switched on.
 */
import type { Howl as HowlType } from 'howler';
import { Ambient } from './ambient.ts';

const KEY = 'vo.sound';

export class Audio {
  enabled = false;
  private world: string | null = null;
  private ambient: Ambient | null = null;
  private loaded: Promise<void> | null = null;
  private ambience: HowlType | null = null;
  private clickS: HowlType | null = null;
  private hoverS: HowlType | null = null;
  private whooshS: HowlType | null = null;
  private readonly base: string;
  private lastHover = 0;

  constructor(base: string) {
    this.base = base;
    try { this.enabled = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  }

  private load(): Promise<void> {
    this.loaded ??= import('howler').then(({ Howl, Howler }) => {
      const src = (n: string) => [`${this.base}audio/${n}.wav`];
      this.ambience = new Howl({ src: src('ambience'), loop: true, volume: 0 });
      if (Howler.ctx) this.ambient = new Ambient(Howler.ctx);
      this.clickS = new Howl({ src: src('click'), volume: 0.3 });
      this.hoverS = new Howl({ src: src('hover'), volume: 0.12 });
      this.whooshS = new Howl({ src: src('whoosh'), volume: 0.35 });
    });
    return this.loaded;
  }

  /** Call from a user gesture (Launch / sound toggle) so browsers allow playback. */
  async setEnabled(on: boolean): Promise<void> {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
    if (on) {
      await this.load();
      if (!this.enabled) return;
      if (!this.ambience!.playing()) { this.ambience!.play(); this.ambience!.fade(0, this.level, 1500); }
      this.ambient?.set(this.world);
    } else {
      this.ambience?.pause();
      this.ambient?.set(null);
    }
  }

  private get level(): number { return this.world ? 0.1 : 0.3; }

  /** Entering a world (its id) or going back to space (null). */
  setWorld(id: string | null): void {
    if (id === this.world) return;
    const from = this.level;
    this.world = id;
    if (!this.enabled) return;
    this.ambience?.fade(from, this.level, 1000);
    this.ambient?.set(id);
  }

  click(): void { if (this.enabled) this.clickS?.play(); }

  hover(on: boolean): void {
    if (!on || !this.enabled) return;
    const now = performance.now();
    if (now - this.lastHover < 120) return;
    this.lastHover = now;
    this.hoverS?.play();
  }

  whoosh(): void { if (this.enabled) this.whooshS?.play(); }

  dispose(): void {
    this.ambient?.set(null);
    for (const h of [this.ambience, this.clickS, this.hoverS, this.whooshS]) h?.unload();
  }
}
