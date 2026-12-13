/**
 * Greybox sky: background colour + a starfield. Phase 3 adds the nebula,
 * ringed gas giant, sun disc and day/night.
 */
import { BufferAttribute, BufferGeometry, Color, Points, PointsMaterial, Scene } from 'three';
import { mulberry32 } from '../utils/noise.ts';

export function createStarfield(count = 2200, radius = 700): Points {
  const rand = mulberry32(42);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const c = new Color();
  for (let i = 0; i < count; i++) {
    // Uniform on a sphere: z uniform in [−1, 1], angle uniform.
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    positions.set([Math.cos(a) * r * radius, z * radius, Math.sin(a) * r * radius], i * 3);
    c.setHSL(0.08 + rand() * 0.55, 0.5, 0.75 + rand() * 0.25);
    c.toArray(colors, i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('color', new BufferAttribute(colors, 3));
  const points = new Points(g, new PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  points.name = 'stars';
  points.frustumCulled = false;
  return points;
}

export function applySky(scene: Scene): void {
  scene.background = new Color('#141a3a');
}
