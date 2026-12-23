/**
 * The renderer, shared by the star system and every world:
 *   - one WebGL renderer and camera
 *   - time of day (night by default, morning on toggle), eased every frame
 *   - a key light that follows the camera so the visible side is always lit
 *   - the hand-drawn ink post-process: depth + normal edges, wobble,
 *     varying weight and paper grain. Skinned meshes get their own skinned
 *     normal pass (layer 2) so their outlines follow the pose.
 */
import * as THREE from 'three';
import { breathe } from './breathe.ts';

export type Tod = 'night' | 'morning';
export type ThemeName = 'white' | 'cyan';

interface TodPreset { sky: number; space: number; amb: [number, number]; sun: [number, number]; win: number; lamp: number; ink: [number, number, number] }
const PI = Math.PI;
export const TOD: Record<Tod, TodPreset> = {
  night: { sky: 0x1d2a45, space: 0x070a14, amb: [0x5b6f9c, 0.62], sun: [0x9fb4ff, 0.42], win: 0xffc66e, lamp: 1, ink: [0.04, 0.06, 0.11] },
  morning: { sky: 0x5ec4c0, space: 0x081018, amb: [0xc4d9d3, 0.66], sun: [0xfff0d6, 0.9], win: 0x26323a, lamp: 0, ink: [0.12, 0.15, 0.17] },
};

/** Per-scene registries the renderer and time of day need. */
export interface Reg {
  glows: THREE.Mesh[];
  plights: THREE.PointLight[];
  nopass: THREE.Object3D[];
  skinned: THREE.SkinnedMesh[];
}
export const newReg = (): Reg => ({ glows: [], plights: [], nopass: [], skinned: [] });

/** Shared emissive materials that follow the time of day. */
export const WINM = new THREE.MeshBasicMaterial({ color: 0xffc66e });
export const LAMPM = new THREE.MeshBasicMaterial({ color: 0xffe2a6 });
WINM.name = 'window';
LAMPM.name = 'lamp';

export const env = {
  tod: 'night' as Tod,
  sky: new THREE.Color(TOD.night.sky),
  space: new THREE.Color(TOD.night.space),
  amb: new THREE.Color(TOD.night.amb[0]),
  sun: new THREE.Color(TOD.night.sun[0]),
  ai: TOD.night.amb[1],
  si: TOD.night.sun[1],
  lamp: 1,
  ink: new THREE.Vector3(...TOD.night.ink),
  accent: new THREE.Color(0xffffff),
};

const POST_VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const POST_FS = /* glsl */ `
uniform sampler2D tC,tN,tD;uniform vec2 res,resN;uniform float near,far,tm,fade,inkOn,grain;uniform vec3 ink,fadeCol;varying vec2 vUv;
float L(float d){float z=d*2.-1.;return (2.*near*far)/(far+near-z*(far-near));}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec3 c=texture2D(tC,vUv).rgb;
  if(inkOn>.5){
    vec2 px=1./resN;vec2 cell=floor(vUv*resN/5.);
    vec2 w=(vec2(h(cell),h(cell+3.7))-.5)*px*1.6;vec2 uv=vUv+w;
    float d0=L(texture2D(tD,uv).x);vec3 n0=texture2D(tN,uv).xyz;
    vec2 a=vec2(px.x*1.3,0.),b=vec2(0.,px.y*1.3);
    float d1=L(texture2D(tD,uv+a).x),d2=L(texture2D(tD,uv-a).x),d3=L(texture2D(tD,uv+b).x),d4=L(texture2D(tD,uv-b).x);
    float de=(abs(d1-d0)+abs(d2-d0)+abs(d3-d0)+abs(d4-d0))/max(d0,.05);
    float ne=distance(texture2D(tN,uv+a).xyz,n0)+distance(texture2D(tN,uv-a).xyz,n0)+distance(texture2D(tN,uv+b).xyz,n0)+distance(texture2D(tN,uv-b).xyz,n0);
    float e=clamp(smoothstep(.035,.09,de)+smoothstep(.45,.8,ne)*step(d0,far*.5),0.,1.);
    e*=.72+.28*h(floor(vUv*resN/3.));
    c=mix(c,ink,e*.95);
  }
  c=mix(c,fadeCol,fade);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  float g=h(vUv*res*.73+fract(tm*.37))-.5;gl_FragColor.rgb+=g*grain;
}`;

export interface EngineOptions { maxDpr: number; msaa: number; halfNormals: boolean }

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.05, 1500);
  readonly amb = new THREE.AmbientLight(0xbfd6d2, 0.6 * PI);
  readonly sunL = new THREE.DirectionalLight(0xfff1d8, 0.8 * PI);
  readonly stars: THREE.Points;
  private rt!: THREE.WebGLRenderTarget;
  private rtn!: THREE.WebGLRenderTarget;
  private readonly nmat = new THREE.MeshNormalMaterial();
  private readonly post: THREE.ShaderMaterial;
  private readonly quad: THREE.Scene;
  private readonly qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private opts: EngineOptions;
  dpr = 1;
  width = 1;
  height = 1;
  inkOn = true;
  /** drawing the star system rather than a world */
  space = false;
  fade = 0;
  time = 0;

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions) {
    this.opts = opts;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // once per frame, just before the beauty pass
    this.sunL.castShadow = true;
    this.sunL.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sunL.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 60 });
    this.sunL.shadow.bias = -0.0006;
    this.sunL.shadow.normalBias = 0.03;

    const g = new THREE.BufferGeometry(), n = 2600, a = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(300 + Math.random() * 300);
      a.set([v.x, v.y, v.z], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    for (const o of [this.amb, this.sunL, this.sunL.target, this.stars]) o.userData.shared = true;

    this.post = new THREE.ShaderMaterial({
      uniforms: {
        tC: { value: null }, tN: { value: null }, tD: { value: null },
        res: { value: new THREE.Vector2() }, resN: { value: new THREE.Vector2() },
        near: { value: 0.05 }, far: { value: 1500 }, ink: { value: new THREE.Vector3() }, tm: { value: 0 },
        fade: { value: 0 }, fadeCol: { value: new THREE.Color(0x04050a) }, inkOn: { value: 1 }, grain: { value: 0.035 },
      },
      vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Scene();
    this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
  }

  /** draw calls / triangles of the last beauty pass */
  calls = 0;
  tris = 0;

  /** Shadow map size (0 = no shadows). */
  setShadows(size: number): void {
    this.sunL.castShadow = size > 0;
    if (size) { this.sunL.shadow.mapSize.set(size, size); this.sunL.shadow.map?.dispose(); this.sunL.shadow.map = null; }
  }

  setOptions(o: Partial<EngineOptions>): void { this.opts = { ...this.opts, ...o }; this.resize(this.width, this.height); }

  resize(w: number, h: number): void {
    this.width = w; this.height = h;
    this.dpr = Math.min(devicePixelRatio || 1, this.opts.maxDpr);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 66 : 52;
    this.camera.updateProjectionMatrix();
    const W = Math.floor(w * this.dpr), H = Math.floor(h * this.dpr);
    const k = this.opts.halfNormals ? 0.5 : 1, WN = Math.max(1, Math.floor(W * k)), HN = Math.max(1, Math.floor(H * k));
    this.rt?.dispose();
    this.rtn?.dispose();
    this.rt = new THREE.WebGLRenderTarget(W, H, { samples: this.opts.msaa, type: THREE.HalfFloatType });
    this.rtn = new THREE.WebGLRenderTarget(WN, HN);
    this.rtn.depthTexture = new THREE.DepthTexture(WN, HN);
    this.rtn.depthTexture.type = THREE.UnsignedIntType;
    this.post.uniforms.res!.value.set(W, H);
    this.post.uniforms.resN!.value.set(WN, HN);
  }

  /** Ease the environment toward the chosen time of day (snap = jump). */
  stepTod(dt: number, reg: Reg | null, snap = false): void {
    const t = TOD[env.tod], k = snap ? 1 : 1 - Math.exp(-dt * 3.5);
    env.sky.lerp(tmpC.setHex(t.sky), k);
    env.space.lerp(tmpC.setHex(t.space), k);
    env.amb.lerp(tmpC.setHex(t.amb[0]), k);
    env.sun.lerp(tmpC.setHex(t.sun[0]), k);
    env.ai += (t.amb[1] - env.ai) * k;
    env.si += (t.sun[1] - env.si) * k;
    env.lamp += (t.lamp - env.lamp) * k;
    env.ink.lerp(tmpV.set(...t.ink), k);
    WINM.color.lerp(tmpC.setHex(t.win), k);
    LAMPM.color.lerp(tmpC.setHex(t.lamp ? 0xffe2a6 : 0xd9d4c4), k);
    this.amb.color.copy(env.amb);
    this.amb.intensity = env.ai * PI;
    this.sunL.color.copy(env.sun);
    this.sunL.intensity = env.si * PI;
    if (this.space) {
      // out in space the little worlds are lit like models on a desk, day or night
      this.amb.color.setHex(0xb9c7e0); this.amb.intensity = 0.75 * PI;
      this.sunL.color.setHex(0xfff4e2); this.sunL.intensity = 0.95 * PI;
    }
    if (reg) {
      for (const g of reg.glows) (g.material as THREE.MeshBasicMaterial).opacity = env.lamp * 0.55;
      for (const p of reg.plights) p.intensity = env.lamp * (p.userData.i as number) * 1.1;
    }
  }

  /** Put the key light over the side of a world the camera sees. */
  lightFor(ctr: THREE.Vector3, r: number): void {
    const cam = this.camera;
    const lp = tmpV.copy(cam.position).sub(ctr).normalize();
    const side = tmpV2.crossVectors(lp, cam.up).normalize();
    this.sunL.target.position.copy(ctr).addScaledVector(lp, r);
    this.sunL.position.copy(this.sunL.target.position).addScaledVector(lp, 12).addScaledVector(side, 8).addScaledVector(cam.up, 6);
    this.sunL.target.updateMatrixWorld();
  }

  /** Attach shared lights and stars to the scene about to be drawn. */
  adopt(scene: THREE.Scene): void {
    if (this.amb.parent !== scene) { scene.add(this.amb, this.sunL, this.sunL.target, this.stars); }
  }

  /**
   * Get a scene onto the graphics card before anyone looks at it: shaders are
   * compiled in the background, then geometry and textures go up a few objects
   * per frame, drawn into a tiny target. The first real frame then costs no
   * more than any other. Lights stay on throughout, because their number is
   * part of every shader.
   */
  async warm(scene: THREE.Scene, reg: Reg, onProgress: (f: number) => void): Promise<void> {
    const R = this.renderer, cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500), LAYER = 6;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const lights: THREE.Object3D[] = [], items: THREE.Object3D[] = [], skinned = new Set<THREE.Object3D>(reg.skinned), nopass = new Set(reg.nopass);
    cam.position.set(0, 0, 60);
    cam.updateMatrixWorld();
    cam.layers.set(LAYER);
    const into = (f: () => void) => {
      this.adopt(scene);
      for (const l of lights) l.layers.enable(LAYER);
      R.setRenderTarget(rt);
      f();
      R.setRenderTarget(null);
      // the shared lights belong to whichever scene is on screen
      for (const l of [this.amb, this.sunL]) l.layers.disable(LAYER);
    };
    this.adopt(scene);
    scene.traverse((o) => {
      if ((o as THREE.Light).isLight) lights.push(o);
      else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) { if (o !== this.stars) items.push(o); }
    });
    if (R.extensions.has('KHR_parallel_shader_compile')) {
      let ready: Promise<unknown> = Promise.resolve();
      into(() => { ready = R.compileAsync(scene, cam); });
      await Promise.race([ready, new Promise((r) => setTimeout(r, 6000))]);
    }
    let i = 0, size = 4;
    while (i < items.length) {
      await breathe(true);
      const part = items.slice(i, i + size), t0 = performance.now(), culled = part.map((o) => o.frustumCulled);
      for (const o of part) { o.layers.enable(LAYER); o.frustumCulled = false; }
      into(() => {
        R.shadowMap.needsUpdate = true;
        R.render(scene, cam);
        if (!this.inkOn) return;
        const bg = scene.background, fog = scene.fog, own = part.filter((o) => skinned.has(o)) as THREE.SkinnedMesh[];
        scene.background = null; scene.fog = null;
        for (const o of part) if (nopass.has(o) || skinned.has(o)) o.layers.disable(LAYER);
        scene.overrideMaterial = this.nmat;
        R.render(scene, cam);
        scene.overrideMaterial = null;
        const was = own.map((o) => o.material);
        for (const o of own) { o.layers.enable(LAYER); o.material = o.userData.nm as THREE.Material; }
        if (own.length) R.render(scene, cam);
        own.forEach((o, j) => { o.material = was[j]!; });
        scene.background = bg; scene.fog = fog;
      });
      part.forEach((o, j) => { o.layers.disable(LAYER); o.frustumCulled = culled[j]!; });
      i += part.length;
      const ms = performance.now() - t0;
      size = Math.max(1, Math.min(40, Math.round(size * Math.max(0.4, Math.min(2, 8 / Math.max(ms, 0.5))))));
      onProgress(i / items.length);
    }
    for (const l of lights) l.layers.disable(LAYER);
    rt.dispose();
  }

  render(scene: THREE.Scene, reg: Reg): void {
    const R = this.renderer, cam = this.camera;
    this.adopt(scene);
    const ink = this.inkOn;
    if (ink) {
      const bg = scene.background, fog = scene.fog;
      scene.background = null; scene.fog = null; scene.overrideMaterial = this.nmat;
      for (const o of reg.nopass) { o.userData._v = o.visible; o.visible = false; }
      for (const o of reg.skinned) { o.userData._v = o.visible; o.visible = false; }
      this.stars.visible = false;
      R.setClearColor(0x000000, 1);
      R.setRenderTarget(this.rtn);
      R.render(scene, cam);
      if (reg.skinned.length) {
        scene.overrideMaterial = null;
        const ac = R.autoClear;
        R.autoClear = false;
        for (const o of reg.skinned) { o.userData.m0 = o.material; o.material = o.userData.nm as THREE.Material; o.visible = o.userData._v as boolean; }
        cam.layers.set(2);
        R.render(scene, cam);
        cam.layers.set(0);
        for (const o of reg.skinned) o.material = o.userData.m0 as THREE.Material;
        R.autoClear = ac;
      }
      scene.overrideMaterial = null;
      for (const o of reg.skinned) o.visible = o.userData._v as boolean;
      for (const o of reg.nopass) o.visible = o.userData._v as boolean;
      this.stars.visible = true;
      scene.background = bg; scene.fog = fog;
    }
    R.setRenderTarget(this.rt);
    R.shadowMap.needsUpdate = true;
    R.render(scene, cam);
    this.calls = R.info.render.calls;
    this.tris = R.info.render.triangles;
    R.setRenderTarget(null);
    const u = this.post.uniforms;
    u.tC!.value = this.rt.texture;
    u.tN!.value = this.rtn.texture;
    u.tD!.value = this.rtn.depthTexture;
    u.near!.value = cam.near;
    u.far!.value = cam.far;
    // ink colours are authored in sRGB; the post shader mixes in linear space
    (u.ink!.value as THREE.Vector3).copy(env.ink).set(srgbToLin(env.ink.x), srgbToLin(env.ink.y), srgbToLin(env.ink.z));
    u.tm!.value = this.time;
    u.fade!.value = this.fade;
    (u.fadeCol!.value as THREE.Color).copy(env.space);
    u.inkOn!.value = ink ? 1 : 0;
    R.render(this.quad, this.qcam);
  }

  dispose(): void {
    this.rt?.dispose();
    this.rtn?.dispose();
    this.renderer.dispose();
  }
}

const tmpC = new THREE.Color(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const srgbToLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
