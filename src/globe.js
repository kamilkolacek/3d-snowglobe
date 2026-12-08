import * as THREE from 'three';
import { std, mulberry32 } from './util.js';
import { woodTexture } from './textures.js';

export const GLOBE_R = 1.0;
export const BASE_H = 0.5;
export const CENTER_Y = BASE_H + 0.42; // sphere centre above the table top
export const FLOOR_Y = -0.42; // interior ground, relative to the sphere centre

// ---------------------------------------------------------------------------
// The glass dome: physically based transmission (refraction through a thick
// water-filled sphere) + an additive Fresnel rim so the silhouette always
// catches the light, the way real glass does.
// ---------------------------------------------------------------------------
function makeGlass() {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(GLOBE_R, 128, 96, 0, Math.PI * 2, 0, Math.acos(FLOOR_Y - 0.01));
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 1.1,
    ior: 1.34, // water-filled
    attenuationColor: new THREE.Color(0xeef6ff),
    attenuationDistance: 6,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    envMapIntensity: 1.6,
    transparent: false,
    depthWrite: false,
  });
  const sphere = new THREE.Mesh(geo, glass);
  sphere.renderOrder = 2;
  sphere.userData.noDissolve = true;
  group.add(sphere);

  // Fresnel rim + soft caustic-ish sheen
  const rimMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xdfeaff) }, uStrength: { value: 0.55 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
        float rim = pow(f, 4.0) * uStrength + pow(f, 12.0) * 0.6;
        gl_FragColor = vec4(uColor * rim, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rim = new THREE.Mesh(geo, rimMat);
  rim.renderOrder = 3;
  group.add(rim);
  return { group, glass, rimMat };
}

// ---------------------------------------------------------------------------
// Turned walnut base with brass rings
// ---------------------------------------------------------------------------
function makeBase() {
  const g = new THREE.Group();
  const wood = woodTexture({ size: 512, planks: 1, hue: 18, sat: 50, light: 20, seed: 11, vertical: true, gap: 0 });
  wood.map.wrapS = wood.map.wrapT = THREE.RepeatWrapping;
  wood.map.repeat.set(3, 1);
  const walnut = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wood.map,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const brass = std(0xd9a94a, 0.22, 1);
  const prof = [
    [0, 0], [1.17, 0], [1.2, 0.02], [1.2, 0.06], [1.16, 0.09], [1.1, 0.11], [1.07, 0.16], [1.05, 0.26],
    [1.06, 0.33], [1.03, 0.4], [0.99, 0.44], [0.96, 0.47], [0.93, 0.49], [0.9, 0.5],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const base = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), walnut);
  base.castShadow = base.receiveShadow = true;
  g.add(base);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.115, 0.018, 12, 128), brass);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 0.105;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.925, 0.022, 12, 128), brass);
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 0.49;
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.01, 8, 128), brass);
  ring3.rotation.x = Math.PI / 2;
  ring3.position.y = 0.3;
  for (const r of [ring1, ring2, ring3]) {
    r.castShadow = true;
    g.add(r);
  }
  // felt underside
  const felt = new THREE.Mesh(new THREE.CircleGeometry(1.17, 64), std(0x0d2b1a, 1));
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = 0.001;
  g.add(felt);
  return g;
}

// ---------------------------------------------------------------------------
// Snow: GPU particles whose motion is an analytic function of time, so the
// fall is perfectly periodic (seamless loop) and costs nothing on the CPU.
// Each particle falls at H*n/20 units/s (n = 1..3) so it repeats every 20 s.
// A shake blends every flake into a swirling vortex cloud, which then
// relaxes back into the gentle fall: that relaxation reads as settling snow.
// ---------------------------------------------------------------------------
function makeSnow(count = 2600) {
  const r = mulberry32(77);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seed[i * 4] = r();
    seed[i * 4 + 1] = r();
    seed[i * 4 + 2] = r();
    seed[i * 4 + 3] = 1 + Math.floor(r() * 3);
    const big = r();
    size[i] = 0.007 + Math.pow(big, 4) * 0.018;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSwirl: { value: 0 },
      uSwirlT: { value: 0 },
      uScale: { value: 800 },
      uFloor: { value: FLOOR_Y },
      uLoop: { value: 20 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute float aSize;
      uniform float uTime, uSwirl, uSwirlT, uScale, uFloor, uLoop;
      varying float vAlpha; varying float vSpark;
      const float TAU = 6.2831853;
      void main(){
        float top = 0.97;
        float H = top - uFloor;
        float speed = H * aSeed.w / uLoop;
        float fall = mod(uTime * speed + aSeed.z * H, H);
        float y = top - fall;
        float a = aSeed.x * TAU + sin(uTime * TAU / uLoop * 2.0 + aSeed.z * 9.0) * 0.35;
        float rr = sqrt(aSeed.y);
        float rMax = sqrt(max(0.0, 1.0 - y * y)) * 0.93;
        vec3 p = vec3(cos(a) * rr * rMax, y, sin(a) * rr * rMax);
        // flutter
        p.x += sin(uTime * TAU / uLoop * 7.0 + aSeed.x * 40.0) * 0.012;
        p.z += cos(uTime * TAU / uLoop * 6.0 + aSeed.y * 40.0) * 0.012;

        // vortex cloud during shake
        float ang = aSeed.x * TAU + uSwirlT * (2.6 + aSeed.y * 2.4) * (0.4 + 0.6 * rr);
        float sy = mix(uFloor + 0.05, 0.85, fract(aSeed.z + aSeed.y * 0.37 + uSwirlT * 0.06 * aSeed.w));
        float sr = (0.25 + 0.72 * aSeed.y) * sqrt(max(0.0, 1.0 - sy * sy)) * 0.93;
        vec3 sp = vec3(cos(ang) * sr, sy + sin(uSwirlT * 3.0 + aSeed.x * 20.0) * 0.06, sin(ang) * sr);
        float k = smoothstep(0.0, 1.0, clamp(uSwirl * (0.75 + aSeed.y * 0.5), 0.0, 1.0));
        p = mix(p, sp, k);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / -mv.z;
        float fadeTop = smoothstep(top, top - 0.08, y);
        float fadeBot = smoothstep(uFloor, uFloor + 0.06, y);
        vAlpha = mix(fadeTop * fadeBot, 1.0, k) * (0.55 + 0.45 * aSeed.y);
        vSpark = step(0.985, fract(aSeed.x * 31.7 + uTime * 0.25));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying float vAlpha; varying float vSpark;
      void main(){
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float d = dot(c, c);
        if (d > 1.0) discard;
        float core = smoothstep(1.0, 0.0, d);
        core = pow(core, 1.6);
        vec3 col = uTint * mix(0.9, 1.0, core) * (1.0 + vSpark * 2.5);
        gl_FragColor = vec4(col, core * vAlpha);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  pts.userData.noDissolve = true;
  return { points: pts, mat };
}

export function makeGlobe() {
  const root = new THREE.Group(); // pivot at table contact point (shake rocks about it)
  const body = new THREE.Group();
  root.add(body);
  const base = makeBase();
  body.add(base);
  const center = new THREE.Group();
  center.position.y = CENTER_Y;
  body.add(center);
  const inner = new THREE.Group(); // scenes live here
  center.add(inner);
  const glass = makeGlass();
  // permanent snowy floor under every scene (visible mid-transition)
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.93, 96), std(0xe9eef8, 0.8));
  cap.rotation.x = -Math.PI / 2;
  cap.position.y = FLOOR_Y - 0.004;
  cap.receiveShadow = true;
  center.add(cap);
  center.add(glass.group);
  const snow = makeSnow();
  center.add(snow.points);

  // brass collar where the glass meets the base
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.93, 0.95, 0.06, 96, 1, true),
    std(0xd9a94a, 0.25, 1, { side: THREE.DoubleSide })
  );
  collar.position.y = BASE_H + 0.0;
  body.add(collar);

  return { root, body, center, inner, glass, snow };
}
