/**
 * Post-processing: bloom + vignette + tone mapping, merged by the
 * postprocessing library into a SINGLE full-screen effect pass (plus the
 * bloom's own small mip-chain blur). Not created at all on the low tier.
 *
 * When post is on, tone mapping happens here (ACES), so the renderer's own
 * tone mapping is switched off to avoid applying it twice.
 */
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { ACESFilmicToneMapping, HalfFloatType, NoToneMapping, type Camera, type Scene, type WebGLRenderer } from 'three';
import { lerp } from '../utils/noise.ts';

export class Post {
  private readonly composer: EffectComposer;
  private readonly bloom: BloomEffect;
  private readonly renderer: WebGLRenderer;
  enabled = true;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, msaa: number) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: msaa });
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.82, luminanceSmoothing: 0.25, intensity: 0.55, radius: 0.7 });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.42 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(camera, this.bloom, vignette, tone));
    renderer.toneMapping = NoToneMapping;
  }

  setNight(n: number): void {
    this.bloom.intensity = lerp(0.55, 1.1, n);
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  /** Permanently fall back to direct rendering (FPS watchdog). */
  disable(): void {
    if (!this.enabled) return;
    this.enabled = false;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.composer.dispose();
  }

  dispose(): void {
    this.disable();
  }
}
