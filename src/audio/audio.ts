/**
 * Sound, via Howler. OFF by default; the choice is remembered. Sounds are
 * synthesised by scripts/audio.ts (original, no licences).
 *
 *   engine    loop, pitch follows speed, louder on throttle
 *   ambience  waves + breeze loop
 *   honk      H key
 *   click     UI buttons and panels
 *   rocket    launch rumble
 *
 * Howler (and the files) are only fetched when sound is first switched on.
 */
import type { Howl as HowlType } from 'howler';

const KEY = 'ogp.sound';

export class Audio {
  enabled = false;
  private loaded: Promise<void> | null = null;
  private engine: HowlType | null = null;
  private ambience: HowlType | null = null;
  private honkS: HowlType | null = null;
  private clickS: HowlType | null = null;
  private rocketS: HowlType | null = null;
  private readonly base: string;

  constructor(base: string) {
    this.base = base;
    try { this.enabled = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  }

  private load(): Promise<void> {
    this.loaded ??= import('howler').then(({ Howl }) => {
      const src = (n: string) => [`${this.base}audio/${n}.wav`];
      this.engine = new Howl({ src: src('engine'), loop: true, volume: 0 });
      this.ambience = new Howl({ src: src('ambience'), loop: true, volume: 0.22 });
      this.honkS = new Howl({ src: src('honk'), volume: 0.5 });
      this.clickS = new Howl({ src: src('click'), volume: 0.35 });
      this.rocketS = new Howl({ src: src('rocket'), loop: true, volume: 0 });
    });
    return this.loaded;
  }

  /** Call from a user gesture (Start button / sound toggle) so browsers allow playback. */
  async setEnabled(on: boolean): Promise<void> {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
    if (on) {
      await this.load();
      if (!this.enabled) return;
      if (!this.engine!.playing()) this.engine!.play();
      if (!this.ambience!.playing()) this.ambience!.play();
    } else {
      this.engine?.pause();
      this.ambience?.pause();
      this.rocketS?.stop();
    }
  }

  /** Per frame: engine pitch and volume from the car. */
  update(speed: number, throttle: number, paused: boolean): void {
    if (!this.enabled || !this.engine) return;
    const s = Math.min(1, Math.abs(speed) / 34);
    this.engine.rate(0.55 + s * 1.25);
    this.engine.volume(paused ? 0.04 : 0.1 + s * 0.12 + throttle * 0.08);
  }

  honk(): void {
    if (this.enabled) this.honkS?.play();
  }

  click(): void {
    if (this.enabled) this.clickS?.play();
  }

  rocket(on: boolean): void {
    if (!this.enabled || !this.rocketS) return;
    if (on) {
      this.rocketS.volume(0);
      this.rocketS.play();
      this.rocketS.fade(0, 0.6, 800);
    } else {
      this.rocketS.fade(this.rocketS.volume(), 0, 1200);
      window.setTimeout(() => this.rocketS?.stop(), 1300);
    }
  }

  dispose(): void {
    for (const h of [this.engine, this.ambience, this.honkS, this.clickS, this.rocketS]) h?.unload();
  }
}
