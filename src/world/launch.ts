/**
 * Contact → "Launch": the rocket on the launch pad lifts off, climbs out of
 * sight, then flies back down and lands on its legs again (a reusable booster).
 *
 * The rocket group has matrixAutoUpdate off and sits at the pad frame; we
 * move it along the pad's local +Y and give it an additive flame cone.
 */
import {
  AdditiveBlending,
  Box3,
  ConeGeometry,
  Group,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';

const IGNITE = 1.4; // s on the pad with the engine lit
const CLIMB = 6.5; // s of climbing
const COAST = 2.5; // s out of sight
const DESCEND = 6.5; // s back to the pad
const DROP_FROM = 70; // height the landing starts from

export class RocketLaunch {
  readonly worldPos = new Vector3();
  private readonly base: Matrix4;
  private readonly flame: Mesh;
  private readonly flameMat: ShaderMaterial;
  private t = -1;
  /** Called once the rocket is back on the pad. */
  onLanded: (() => void) | null = null;

  private readonly rocket: Group;

  constructor(rocket: Group) {
    this.rocket = rocket;
    this.base = rocket.matrix.clone();
    const box = new Box3().setFromObject(rocket.children[0]!);
    this.flameMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying float vH;
        void main() { vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uPower, uTime;
        varying float vH;
        void main() {
          float h = 1.0 - vH; // 1 at the nozzle, 0 at the tip
          float flick = 0.85 + 0.15 * sin(uTime * 60.0 + h * 20.0);
          vec3 col = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.95, 0.7), h);
          gl_FragColor = vec4(col * pow(h, 1.3) * uPower * flick * 1.6, 1.0);
        }`,
    });
    // ConeGeometry's tip points +Y (uv.y = 1 there): flip it so the tip points down.
    const geo = new ConeGeometry(0.55, 3.2, 16, 1, true);
    geo.rotateX(Math.PI);
    geo.translate(0, box.min.y - 1.6, 0);
    this.flame = new Mesh(geo, this.flameMat);
    this.flame.visible = false;
    this.flame.renderOrder = 3;
    rocket.add(this.flame);
    this.worldPos.setFromMatrixPosition(this.base);
  }

  get running(): boolean {
    return this.t >= 0;
  }

  start(): void {
    if (this.running) return;
    this.t = 0;
  }

  update(dt: number, time: number): void {
    this.flameMat.uniforms.uTime!.value = time;
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    let y = 0, power = 0, visible = true;
    if (t < IGNITE) {
      power = t / IGNITE;
    } else if (t < IGNITE + CLIMB) {
      const c = t - IGNITE;
      y = 0.5 * 6 * c * c;
      power = 1;
    } else if (t < IGNITE + CLIMB + COAST) {
      visible = false;
    } else if (t < IGNITE + CLIMB + COAST + DESCEND) {
      const k = (t - IGNITE - CLIMB - COAST) / DESCEND; // 0 → 1
      y = DROP_FROM * (1 - k) * (1 - k); // slows down as it lands
      power = 0.55 + 0.45 * (1 - k);
    } else {
      this.t = -1;
      this.onLanded?.();
    }
    const shake = power > 0 && y < 2 ? Math.sin(time * 70) * 0.03 * power : 0;
    this.rocket.visible = visible;
    this.rocket.matrix.copy(this.base).multiply(new Matrix4().makeTranslation(shake, y, 0));
    this.rocket.matrixWorldNeedsUpdate = true;
    this.flame.visible = power > 0.01;
    this.flameMat.uniforms.uPower!.value = power;
    this.worldPos.setFromMatrixPosition(this.rocket.matrix);
  }
}
