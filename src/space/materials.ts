/**
 * Shared materials and geometry for the faceted planets.
 *
 * Textures are equirectangular, but an icosahedron's own UVs have seams and
 * pinches, so the shader looks the texture up from the object-space position
 * instead (same convention as three's SphereGeometry and scripts/textures.ts).
 */
import * as THREE from 'three';

/** Sun position in view space, updated once per frame by the app. */
export const sunView = { value: new THREE.Vector3() };

export interface HeightMap { data: Float32Array; W: number; H: number }

export async function loadHeight(url: string): Promise<HeightMap> {
  const img = await createImageBitmap(await (await fetch(url)).blob());
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, img.width, img.height).data;
  const data = new Float32Array(img.width * img.height);
  for (let k = 0; k < data.length; k++) data[k] = px[k * 4]! / 255 - 0.5;
  return { data, W: img.width, H: img.height };
}

function sampleHeight(h: HeightMap, v: THREE.Vector3): number {
  const u = ((Math.atan2(v.z, -v.x) / (2 * Math.PI)) % 1 + 1) % 1;
  const w = 0.5 + Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)) / Math.PI;
  const x = u * h.W - 0.5, y = (1 - w) * h.H - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i: number, j: number) => h.data[THREE.MathUtils.clamp(j, 0, h.H - 1) * h.W + ((i % h.W) + h.W) % h.W]!;
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

/** Faceted icosahedron; with a height map its vertices are pushed out/in (mountains, craters). */
export function facetedSphere(r: number, detail: number, height?: HeightMap, relief = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const h = height ? sampleHeight(height, v) * relief * 2 : 0;
    v.multiplyScalar(r * (1 + h));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  // each triangle's centre direction: the material samples ONE colour per facet
  const face = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i).add(b.fromBufferAttribute(p, i + 1)).add(b.fromBufferAttribute(p, i + 2)).normalize();
    for (let j = 0; j < 3; j++) face.set([a.x, a.y, a.z], (i + j) * 3);
  }
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Mip level for one-colour-per-facet sampling: an average over the facet, not one noisy texel. */
const FACET_LOD = '5.0';
const FACET = /* glsl */ `
  vec3 fcd = normalize(vFace);
  vec2 fuv = vec2(fract(atan(fcd.z, -fcd.x) / (2.0 * PI)), 0.5 + asin(clamp(fcd.y, -1.0, 1.0)) / PI);`;
const EQUIRECT = /* glsl */ `
  vec3 eqd = normalize(vObjPos);
  vec2 euv = vec2(atan(eqd.z, -eqd.x) / (2.0 * PI), 0.5 + asin(clamp(eqd.y, -1.0, 1.0)) / PI);
  vec2 euv2 = vec2(fract(euv.x + 0.5) - 0.5, euv.y);
  vec2 gdx = abs(dFdx(euv.x)) < abs(dFdx(euv2.x)) ? dFdx(euv) : dFdx(euv2);
  vec2 gdy = abs(dFdy(euv.x)) < abs(dFdy(euv2.x)) ? dFdy(euv) : dFdy(euv2);
  euv.x = fract(euv.x);`;

export interface PlanetMatOpts {
  map: THREE.Texture;
  night?: THREE.Texture;   // emissive city lights, shown only on the dark side
  cloud?: boolean;         // map.r × map.a is alpha (cloud shells)
  basic?: boolean;         // unlit (the Sun)
  color?: THREE.Color;
  roughness?: number;
}

/** A faceted, equirect-mapped planet material. */
export function planetMaterial(o: PlanetMatOpts): THREE.Material {
  const mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial = o.basic
    ? new THREE.MeshBasicMaterial({ map: o.map, color: o.color ?? new THREE.Color(1, 1, 1) })
    : new THREE.MeshStandardMaterial({ map: o.map, flatShading: true, roughness: o.roughness ?? 0.9, metalness: 0, transparent: !!o.cloud, depthWrite: !o.cloud });
  if (o.night && mat instanceof THREE.MeshStandardMaterial) { mat.emissiveMap = o.night; mat.emissive = new THREE.Color(1, 0.9, 0.7); }
  if (o.basic) mat.toneMapped = false;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunView = sunView;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vFace;\nattribute vec3 aFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;\nvFace = aFace;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vFace;\nuniform vec3 uSunView;')
      .replace('#include <map_fragment>', `${EQUIRECT}${FACET}
        vec4 texel = textureLod(map, fuv, ${FACET_LOD});
        ${o.cloud ? 'diffuseColor.a *= texel.r * texel.a;' : 'diffuseColor *= texel;'}`);
    if (o.night) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `
        vec3 Ls = normalize(uSunView + vViewPosition);
        float dark = smoothstep(0.1, -0.2, dot(normal, Ls));
        totalEmissiveRadiance = textureGrad(emissiveMap, euv, gdx, gdy).rgb * emissive * dark * 2.4;`);
    }
  };
  mat.customProgramCacheKey = () => `planet-${!!o.night}-${!!o.cloud}-${!!o.basic}`;
  return mat;
}

/** Fresnel rim shell. Atmospheres use it permanently; every planet gets one for hover/focus glow. */
export function rimShell(r: number, color: number | THREE.Color, strength: number, scale = 1.07): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uSunView: sunView, uLit: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uStrength; uniform vec3 uSunView; uniform float uLit; varying vec3 vN; varying vec3 vV;
      void main(){
        vec3 V = normalize(-vV);
        float rim = pow(clamp(1.0 - abs(dot(vN, V)), 0.0, 1.0), 2.4);
        float lit = mix(1.0, clamp(dot(vN, normalize(uSunView - vV)) * 0.8 + 0.4, 0.0, 1.0), uLit);
        float a = rim * lit * uStrength;
        gl_FragColor = vec4(uColor * a * 1.5, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
  });
  return new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 10), m);
}

/** A radial glow sprite texture (sun corona, engine flames, city beacons). */
export function glowTexture(stops: [number, string][], size = 128): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!, gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Thin, faint ringlets for Uranus and Neptune (drawn at runtime: a few KB of canvas). */
export function ringletTexture(kind: 'uranus' | 'neptune'): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 2;
  const g = cv.getContext('2d')!;
  for (let q = 0; q < 512; q++) {
    const t = q / 512;
    let a: number;
    if (kind === 'uranus') {
      const rings = [0.06, 0.14, 0.22, 0.32, 0.46, 0.56, 0.64, 0.76, 0.95];
      a = Math.max(...rings.map((r, i) => Math.exp(-(((t - r) / (i === 8 ? 0.016 : 0.006)) ** 2)) * (i === 8 ? 0.8 : 0.5)));
    } else {
      a = Math.max(Math.exp(-(((t - 0.35) / 0.01) ** 2)) * 0.32, Math.exp(-(((t - 0.9) / 0.012) ** 2)) * 0.5, t > 0.4 && t < 0.85 ? 0.05 : 0);
    }
    g.fillStyle = kind === 'uranus' ? `rgba(200,212,218,${a})` : `rgba(176,192,222,${a})`;
    g.fillRect(q, 0, 1, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flat ring with radial UVs (u = inner → outer edge). */
export function ringMesh(r: number, inner: number, outer: number, map: THREE.Texture, brightness = 1.2): THREE.Mesh {
  const g = new THREE.RingGeometry(r * inner, r * outer, 192, 1);
  const uv = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let k = 0; k < uv.count; k++) { v.fromBufferAttribute(p, k); uv.setXY(k, (v.length() - r * inner) / (r * (outer - inner)), 0.5); }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(brightness, brightness * 0.97, brightness * 0.93) }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
