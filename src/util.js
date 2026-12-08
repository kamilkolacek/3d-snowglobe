import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// Deterministic random + value noise (so every run and every capture is identical)
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rng = mulberry32(1225);

function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2(x, y, oct = 4, seed = 0) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * valueNoise2(x * f, y * f, seed + i * 17);
    f *= 2;
    amp *= 0.5;
  }
  return s;
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------------------------------------------------------------------------
// GLSL noise shared by custom shaders
// ---------------------------------------------------------------------------
export const GLSL_NOISE = /* glsl */ `
float dHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float dNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i + vec3(0,0,0)), dHash(i + vec3(1,0,0)), f.x),
                 mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x),
                 mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float dFbm(vec3 p) {
  return 0.55 * dNoise(p) + 0.3 * dNoise(p * 2.03 + 3.1) + 0.15 * dNoise(p * 4.01 + 7.7);
}
`;

// ---------------------------------------------------------------------------
// Dissolve: patches built-in materials so a whole scene can melt away into
// glowing noise while the next one condenses out of the swirling snow.
// uniform value 0 = fully visible, 1 = fully gone.
// ---------------------------------------------------------------------------
export function applyDissolve(root, uniform) {
  root.traverse((o) => {
    if (!o.material || o.userData.noDissolve) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => patchMaterial(m, uniform));
  });
}

export function patchMaterial(m, uniform) {
  if (m.userData.dissolvePatched) return;
  if (m.isShaderMaterial) {
    // custom shaders read uDissolve directly
    if (m.uniforms.uDissolve) m.uniforms.uDissolve = uniform;
    m.userData.dissolvePatched = true;
    return;
  }
  m.userData.dissolvePatched = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.uniforms.uDissolve = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDissPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vDissPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vDissPos = transformed;
        #endif
        vDissPos = (modelMatrix * vec4(vDissPos, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDissPos;
        uniform float uDissolve;
        ${GLSL_NOISE}`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dN = dFbm(vDissPos * 13.0);
        float dT = uDissolve * 1.12 - 0.06;
        if (dN < dT) discard;
        float dEdge = (uDissolve > 0.001 && uDissolve < 0.999) ? 1.0 - smoothstep(0.0, 0.03, dN - dT) : 0.0;`
      )
      .replace(
        '#include <dithering_fragment>',
        `gl_FragColor.rgb += dEdge * vec3(1.0, 0.85, 0.6) * 0.9;
        #include <dithering_fragment>`
      );
  };
  // distinct cache key so patched / unpatched variants never share a program
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prevKey() + '|dissolve';
  m.needsUpdate = true;
}

export function setShadows(root, cast = true, receive = true) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

// Materials are shared within a "scope" (one scene) so identical ones can be
// merged into a single draw call. Each scene gets its own scope because the
// dissolve uniform lives on the material.
let matCache = new Map();
export function newMaterialScope() {
  matCache = new Map();
}
export function std(color, roughness = 0.6, metalness = 0, extra = {}) {
  const simple = Object.values(extra).every((v) => v === null || ['number', 'boolean', 'string'].includes(typeof v) || v?.isColor);
  const key = simple ? JSON.stringify([color, roughness, metalness, Object.entries(extra).map(([k, v]) => [k, v?.isColor ? v.getHex() : v])]) : null;
  if (key && matCache.has(key)) return matCache.get(key);
  const m = makeStd(color, roughness, metalness, extra);
  if (key) matCache.set(key, m);
  return m;
}
function makeStd(color, roughness, metalness, extra) {
  const physical = ['sheen', 'sheenColor', 'clearcoat', 'clearcoatRoughness', 'transmission', 'iridescence'].some((k) => k in extra);
  const M = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return new M({ color, roughness, metalness, ...extra });
}

// ---------------------------------------------------------------------------
// Draw-call diet: bake every static mesh under `root` into one mesh per
// material (transforms baked relative to root). Subtrees flagged with
// userData.dynamic (animated characters, etc.) are left untouched.
// ---------------------------------------------------------------------------

export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const remove = [];
  const nested = [];
  const visit = (o) => {
    if (o !== root && (o.userData.dynamic || o.userData.moving)) {
      nested.push(o); // animated part: merged on its own, keeps its transform
      return;
    }
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.isShaderMaterial && !o.userData.keep && o.visible) {
      const key = o.material.uuid + '|' + o.castShadow + '|' + o.receiveShadow;
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, items: [] });
      buckets.get(key).items.push(o);
      remove.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  const m = new THREE.Matrix4();
  for (const b of buckets.values()) {
    if (b.items.length < 2) {
      remove.splice(remove.indexOf(b.items[0]), 1);
      continue;
    }
    let geos = b.items.map((o) => {
      m.multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone();
      g.applyMatrix4(m);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      g.morphAttributes = {};
      return g;
    });
    const hasColor = geos.some((g) => g.attributes.color);
    if (hasColor) geos.forEach((g) => !g.attributes.color && g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)));
    if (geos.some((g) => !g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(geos, false);
    if (!merged) {
      b.items.forEach((o) => remove.splice(remove.indexOf(o), 1));
      continue;
    }
    for (const name of ['position', 'normal', 'uv']) {
      const a = merged.attributes[name].array;
      let bad = 0;
      for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { a[i] = name === 'normal' && i % 3 === 1 ? 1 : 0; bad++; }
      if (bad) console.warn('mergeStatic: fixed', bad, 'non-finite', name, 'values in', b.items.map((o) => o.geometry.type).join(','));
    }
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    root.add(mesh);
  }
  for (const o of remove) o.parent && o.parent.remove(o);
  for (const n of nested) mergeStatic(n);
  return root;
}
