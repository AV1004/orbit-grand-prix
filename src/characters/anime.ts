/**
 * Little-me and the neighbours: one skinned model ("Cute Anime Boy" from
 * CGTrader, edited: black hair, black full-length pants), cloned for every
 * character. NPCs differ by hue-shifted hoodies, height and pace.
 *
 * The rig is Rigify-style; three.js drops the dots from bone names
 * (thighL, shinL, upper_armL, forearmL, Head ...). Rest pose is an A-pose,
 * so each upper arm turns a further ARMDOWN (≈35°) toward the body.
 * Bones are driven procedurally from the proxy joints in rig.ts, applying
 * each rotation in model space:
 *   q_local = parentWorld⁻¹ · (M·Δ·M⁻¹) · parentWorld · rest
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { env } from '../engine/core.ts';
import { gradientMap, type Kit } from '../engine/kit.ts';
import { newRig, type Rig } from './rig.ts';

export const ARMDOWN = 0.62;
const LEGK = 1;
/** Inner model scale inside a 0.5-unit character group (≈0.5 units tall). */
const INNER = 0.224;

let BOY: THREE.Object3D | null = null;
/** the same model at ~1/6 the triangles, for the neighbours */
let BOY_LO: THREE.Object3D | null = null;
let loading: Promise<void> | null = null;

export function loadLittleMe(base: string, onProgress?: (f: number) => void): Promise<void> {
  loading ??= (async () => {
    const ld = new GLTFLoader();
    ld.setMeshoptDecoder(MeshoptDecoder);
    const [hi, lo] = await Promise.all([
      ld.loadAsync(`${base}models/little-me.glb`, (e) => { if (e.total) onProgress?.(e.loaded / e.total); }),
      ld.loadAsync(`${base}models/neighbour.glb`),
    ]);
    BOY = hi.scene;
    BOY_LO = lo.scene;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
export const littleMeReady = () => !!BOY;

const HUE = new Map<string, THREE.Texture>();
function hueTex(tex: THREE.Texture, deg: number, sat: number): THREE.Texture {
  const key = `${tex.uuid}:${deg}:${sat}`;
  let t = HUE.get(key);
  if (t) return t;
  const im = tex.image as CanvasImageSource & { width: number; height: number };
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.filter = `hue-rotate(${deg}deg) saturate(${sat})`;
  x.drawImage(im, 0, 0, 512, 512);
  t = new THREE.CanvasTexture(c);
  t.flipY = tex.flipY;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = tex.wrapS;
  t.wrapT = tex.wrapT;
  t.userData.shared = true;
  HUE.set(key, t);
  return t;
}
const MATS = new Map<string, THREE.MeshToonMaterial>();

/** How strongly little-me's own soft light shows: 0 by day, 1 at night. */
const NIGHT = { value: 0 };
/**
 * Little-me's night light: his own colours a little brighter, and a warm edge
 * round hair and shoulders so he never sinks into the dark. The model and its
 * textures stay exactly as they are, and by day nothing changes.
 */
function nightLight(m: THREE.MeshToonMaterial): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float uNight;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        // (some of the model's faces point inwards, hence abs)
        float edge = 1. - abs(dot(normalize(vViewPosition), normalize(normal)));
        outgoingLight += (diffuseColor.rgb * .2 + vec3(1., .8, .52) * smoothstep(.5, 1., edge) * .3) * uNight;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'little-me';
}

export interface BoyOpts {
  /** hoodie hue shift in degrees (null = little-me's own red) */
  hue?: number | null;
  sat?: number;
  /** character group scale: 0.5 = adult next to 1.5-unit houses */
  scale?: number;
  /** walk cadence */
  pace?: number;
  /** slight height variation (1 = little-me) */
  tall?: number;
}

/** Hoodie hue shift for a wanted top colour (the base hoodie is red). */
export const hueFor = (hex: number) => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(hex).getHSL(h); return Math.round(h.h * 360); };

export function animeBoy(k: Kit, o: BoyOpts = {}): THREE.Group {
  if (!BOY || !BOY_LO) throw new Error('little-me not loaded');
  const lo = o.hue != null;
  const inner = SkeletonUtils.clone(lo ? BOY_LO : BOY);
  const hue = o.hue ?? null, sat = o.sat ?? 1;
  inner.traverse((x) => {
    const m0 = (x as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!(x as THREE.Mesh).isMesh || !m0) return;
    x.castShadow = true;
    x.receiveShadow = true;
    x.frustumCulled = false;
    let map = m0.map || null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const tint = hue != null && m0.name === 'Clothes';
    if (map && tint) map = hueTex(map, hue, sat);
    const key = `${lo ? 'lo' : 'hi'}:${m0.name}:${tint ? hue + ':' + sat : ''}:${(x as THREE.SkinnedMesh).isSkinnedMesh ? 1 : 0}`;
    let m = MATS.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ map, color: map ? 0xffffff : m0.color.getHex(), gradientMap, side: THREE.DoubleSide });
      m.userData.shared = true;
      if (!lo) nightLight(m);
      MATS.set(key, m);
    }
    (x as THREE.Mesh).material = m;
    if ((x as THREE.SkinnedMesh).isSkinnedMesh) {
      const sk = x as THREE.SkinnedMesh;
      sk.userData.nm = NM;
      sk.layers.enable(2);
      k.reg.skinned.push(sk);
    }
  });
  const g = new THREE.Group();
  g.add(inner);
  inner.scale.setScalar(INNER * (o.tall ?? 1));
  g.scale.setScalar(o.scale ?? 0.5);
  const bone = (n: string) => inner.getObjectByName(n) as THREE.Bone | undefined;
  const rig: Rig = newRig();
  rig.pace = o.pace ?? 1;
  type Key = 'legL' | 'legR' | 'shinL' | 'shinR' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'head';
  const map: [Key, string][] = [
    ['legL', 'thighL'], ['legR', 'thighR'], ['shinL', 'shinL'], ['shinR', 'shinR'],
    ['armL', 'upper_armL'], ['armR', 'upper_armR'], ['foreL', 'forearmL'], ['foreR', 'forearmR'], ['head', 'Head'],
  ];
  const bones = map.map(([key, n]) => ({ key, b: bone(n) })).filter((x): x is { key: Key; b: THREE.Bone } => !!x.b);
  const rest = new Map(bones.map(({ b }) => [b, b.quaternion.clone()]));
  g.userData.rig = rig;
  g.userData.inner = inner;
  g.userData.bones = { hand: bone('handR') ?? bone('hand_ikR'), handL: bone('handL'), head: bone('Head') };
  k.dyn(g);
  const M = new THREE.Quaternion(), Mi = new THREE.Quaternion(), Pw = new THREE.Quaternion(), Pwi = new THREE.Quaternion(), D = new THREE.Quaternion(), e = new THREE.Euler();
  k.late.push(() => {
    if (!g.visible || !g.parent) return;
    NIGHT.value = env.lamp;
    inner.position.y = rig.body.position.y;
    inner.getWorldQuaternion(M);
    Mi.copy(M).invert();
    for (const { key, b } of bones) {
      const p = rig[key];
      if (key === 'armL') e.set(p.rotation.x * 0.8, 0, -ARMDOWN - p.rotation.z);
      else if (key === 'armR') e.set(p.rotation.x * 0.8, 0, ARMDOWN - p.rotation.z);
      else if (key === 'foreL' || key === 'foreR') e.set(-p.rotation.x, 0, 0);
      else if (key === 'head') e.set(p.rotation.x, p.rotation.y, 0);
      else if (key === 'shinL' || key === 'shinR') e.set(p.rotation.x, 0, 0);
      else e.set(-p.rotation.x * LEGK, 0, 0);
      D.setFromEuler(e);
      b.parent!.getWorldQuaternion(Pw);
      Pwi.copy(Pw).invert();
      b.quaternion.copy(Pwi).multiply(M).multiply(D).multiply(Mi).multiply(Pw).multiply(rest.get(b)!);
      b.updateMatrixWorld(true);
    }
  });
  return g;
}
const NM = new THREE.MeshNormalMaterial();

/**
 * Put a prop in a character's hand (or on the head). The prop is authored
 * in character units (1 = character height / 0.5 at scale 0.5); this keeps
 * that size whatever the bone scale is.
 */
export function holdItem(k: Kit, p: THREE.Group, item: THREE.Object3D, where: 'hand' | 'handL' | 'head' = 'hand', offset = new THREE.Vector3()): void {
  const b = (p.userData.bones as Record<string, THREE.Bone | undefined>)[where];
  if (!b) { p.add(item); return; }
  b.add(item);
  let fixed = false;
  k.late.push(() => {
    if (fixed || !p.parent) return;
    const sb = new THREE.Vector3(), sp = new THREE.Vector3();
    b.getWorldScale(sb);
    p.getWorldScale(sp);
    item.scale.multiplyScalar(sp.x / sb.x);
    item.position.copy(offset).multiplyScalar(sp.x / sb.x);
    fixed = true;
  });
}
