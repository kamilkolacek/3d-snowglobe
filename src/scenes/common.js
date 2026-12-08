import * as THREE from 'three';
import { GLSL_NOISE, fbm2 } from '../util.js';
import { FLOOR_Y } from '../globe.js';

// Back-side dome just inside the glass: a painted sky behind each scene.
// Back faces only, so from any orbit angle you see the far side of the sky.
export function skyDome({ top, mid, bottom, stars = 0, aurora = 0, glow = null, radius = 0.965 }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(top) },
      uMid: { value: new THREE.Color(mid) },
      uBot: { value: new THREE.Color(bottom) },
      uStars: { value: stars },
      uAurora: { value: aurora },
      uGlow: { value: new THREE.Color(glow ?? 0x000000) },
      uTime: { value: 0 },
      uDissolve: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vW;
      void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uBot, uGlow; uniform float uStars, uAurora, uTime, uDissolve;
      varying vec3 vP; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        float dN = dFbm(vW * 13.0);
        if (dN < uDissolve * 1.12 - 0.06) discard;
        vec3 d = normalize(vP);
        float h = d.y;
        vec3 col = mix(uBot, uMid, smoothstep(-0.45, 0.05, h));
        col = mix(col, uTop, smoothstep(0.05, 0.85, h));
        col += uGlow * pow(1.0 - abs(h + 0.15), 6.0);
        // stars
        if (uStars > 0.0) {
          vec3 q = d * 160.0;
          vec3 cell = floor(q);
          float s = dHash(cell);
          vec3 f = fract(q) - 0.5;
          float star = smoothstep(0.12, 0.0, length(f)) * step(0.965, s);
          float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 60.0);
          col += vec3(1.0, 0.95, 0.85) * star * tw * uStars * 3.0 * smoothstep(-0.1, 0.3, h);
        }
        // aurora curtains
        if (uAurora > 0.0) {
          float a = atan(d.z, d.x);
          float band = dFbm(vec3(a * 2.5, h * 3.0 - uTime * 0.05, uTime * 0.03));
          float curtain = smoothstep(0.15, 0.55, h) * smoothstep(0.9, 0.45, h);
          float rays = pow(dNoise(vec3(a * 30.0, uTime * 0.2, 0.0)), 2.0);
          float aur = curtain * smoothstep(0.45, 0.75, band) * (0.5 + rays);
          col += mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), smoothstep(0.4, 0.85, h)) * aur * uAurora;
        }
        float edge = (uDissolve > 0.001 && uDissolve < 0.999) ? 1.0 - smoothstep(0.0, 0.03, dN - (uDissolve * 1.12 - 0.06)) : 0.0;
        col += edge * vec3(1.0, 0.85, 0.6) * 0.6;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: true,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), mat);
  dome.userData.noDissolve = false;
  return dome;
}

// Snowy ground: a disc with soft drifts, clipped to the globe interior
export function snowGround({ color = 0xe8edf6, radius = 0.93, bumps = 0.05, seed = 1, segs = 96 } = {}) {
  const geo = new THREE.CircleGeometry(radius, segs, 0, Math.PI * 2);
  // densify with a polar grid for displacement
  const g = new THREE.RingGeometry(0.0001, radius, segs, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const r = Math.hypot(x, y) / radius;
    const h = fbm2(x * 3 + 10, y * 3 + 10, 4, seed) * bumps * (1 - Math.pow(r, 6));
    p.setZ(i, h);
  }
  g.computeVertexNormals();
  geo.dispose();
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.62,
    sheen: 0.6,
    sheenColor: new THREE.Color(0xbfd8ff),
    sheenRoughness: 0.4,
  });
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = FLOOR_Y;
  m.receiveShadow = true;
  return m;
}

// Height of the snow ground at (x, z) (same formula as snowGround)
export function groundHeight(x, z, bumps = 0.05, seed = 1, radius = 0.93) {
  const r = Math.hypot(x, z) / radius;
  // ground mesh is rotated -PI/2 about X, so mesh-y = -world-z
  return FLOOR_Y + fbm2(x * 3 + 10, -z * 3 + 10, 4, seed) * bumps * (1 - Math.pow(r, 6));
}

// Animated additive flame (candles, fireplaces)
let flameSeed = 1;
export function flameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSeed: { value: (flameSeed++ * 2.37) % 10 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSeed, uFade; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float flick = sin(uTime * 13.0 + uSeed) * 0.04 + sin(uTime * 7.3 + uSeed * 2.0) * 0.05;
        p.x += flick * (p.y + 1.0) * 0.6;
        float w = mix(0.55, 0.05, (p.y + 1.0) * 0.5);
        float d = abs(p.x) / max(w, 0.01);
        float body = smoothstep(1.0, 0.2, d) * smoothstep(1.0, 0.55, p.y) * smoothstep(-1.0, -0.7, p.y);
        vec3 col = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.92, 0.7), smoothstep(0.6, 0.0, d) * smoothstep(0.8, -0.6, p.y));
        gl_FragColor = vec4(col * 6.0 * body * uFade, body * uFade);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

