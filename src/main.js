import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { makeGlobe, CENTER_Y } from './globe.js';
import { makeRoom, makeEnvironment } from './room.js';
import { applyDissolve, smoothstep, mergeStatic, newMaterialScope } from './util.js';
import { buildMountains } from './scenes/mountains.js';
import { buildWorkshop } from './scenes/workshop.js';
import { buildCity } from './scenes/city.js';
import { buildLivingRoom } from './scenes/livingroom.js';
import { Music, renderLoopWav } from './audio.js';

// ---------------------------------------------------------------------------
// Timeline: four scenes x 5 s = 20 s loop. At every scene boundary the globe
// shakes, the snow whirls up, and the old scene dissolves into the new one.
// ---------------------------------------------------------------------------
const SCENE_LEN = 5;
const LOOP = SCENE_LEN * 4;
const SPIN = 0.22; // rad/s the interior turntable rotates

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const QUALITY = params.get('q') ?? 'high';

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE });
const maxDpr = QUALITY === 'low' ? 1 : 1.75;
renderer.setPixelRatio(CAPTURE ? 1 : Math.min(window.devicePixelRatio, maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0705);
scene.environment = makeEnvironment(renderer);
scene.environmentIntensity = 0.55;
scene.fog = new THREE.Fog(0x140c08, 14, 45);

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 120);
const target = new THREE.Vector3(0, CENTER_Y - 0.05, 0);
camera.position.set(0, CENTER_Y + 0.9, 5.2);

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------
newMaterialScope();
const room = makeRoom(renderer);
mergeStatic(room.room);
scene.add(room.room);
newMaterialScope();
const globe = makeGlobe();
scene.add(globe.root);

const scenes = [buildMountains, buildWorkshop, buildCity, buildLivingRoom].map((build) => {
  newMaterialScope();
  return build();
}).map((s, i) => {
  mergeStatic(s.group);
  const holder = new THREE.Group(); // yaw holder (turntable)
  holder.add(s.group);
  globe.inner.add(holder);
  s.holder = holder;
  s.dissolve = { value: i === 0 ? 0 : 1 };
  applyDissolve(s.group, s.dissolve);
  s.facing = 0;
  return s;
});

// interior light that follows the mood of each scene
const innerLight = new THREE.PointLight(0xffe0c0, 0, 3, 1.5);
innerLight.position.set(0.2, 0.55, 0.6);
globe.center.add(innerLight);
const INNER = [
  { color: 0xcfdcff, intensity: 0.75 }, // crisp daylight on the mountains
  { color: 0xffc890, intensity: 0.35 }, // workshop lanterns
  { color: 0x8090ff, intensity: 0.12 }, // moonlit city
  { color: 0xffb070, intensity: 0.4 }, // cosy room
];

// ---------------------------------------------------------------------------
// Post: bloom for lights + a filmic finishing pass (vignette, grain, warmth)
// ---------------------------------------------------------------------------
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
// sanitize HDR: razor-sharp speculars on glass can overflow half floats
const sanitize = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = min(c.rgb, vec3(40.0));
      if (any(isnan(c.rgb)) || any(isinf(c.rgb))) c.rgb = vec3(40.0);
      gl_FragColor = vec4(max(c.rgb, 0.0), 1.0); }`,
});
composer.addPass(sanitize);
// shallow depth of field: the globe is sharp, the workshop melts into bokeh
const dof = new BokehPass(scene, camera, { focus: 5.0, aperture: 0.0022, maxblur: 0.006 });
composer.addPass(dof);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 1.0);
composer.addPass(bloom);
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uAspect; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      // gentle chromatic fringe toward the frame edges
      float ca = dot(c, c) * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ca).b;
      c.x *= uAspect;
      float v = smoothstep(1.15, 0.25, length(c));
      col *= mix(0.42, 1.0, v);
      // split-tone: warm highlights, cool shadows
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col * vec3(0.94, 0.98, 1.08), col * vec3(1.05, 1.0, 0.94), smoothstep(0.0, 0.6, l));
      col += (h(vUv * 1000.0 + uTime) - 0.5) * 0.018;
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Camera: drag to orbit 360, scroll to zoom, auto-orbit resumes when idle
// ---------------------------------------------------------------------------
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 2.6;
controls.maxDistance = 11;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = 1.55;
controls.autoRotate = true;
controls.autoRotateSpeed = -0.35;
controls.zoomSpeed = 0.8;
controls.rotateSpeed = 0.6;
let idleTimer = null;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  clearTimeout(idleTimer);
});
controls.addEventListener('end', () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (controls.autoRotate = true), 3500);
});
renderer.domElement.addEventListener('wheel', () => {
  controls.autoRotate = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (controls.autoRotate = true), 3500);
}, { passive: true });
controls.update();
if (CAPTURE) controls.enabled = false;

// ---------------------------------------------------------------------------
// Animation
// ---------------------------------------------------------------------------
const wrap = (x, m) => ((x % m) + m) % m;
const camAzimuth = () => Math.atan2(camera.position.x - target.x, camera.position.z - target.z);

function shakeEnvelope(t) {
  // distance to nearest scene boundary
  const u = wrap(t, SCENE_LEN);
  const d = u > SCENE_LEN / 2 ? u - SCENE_LEN : u; // -2.5..2.5, 0 = boundary
  // shake window: from -0.9 s to +0.9 s around the boundary
  const env = smoothstep(-0.95, -0.55, d) * (1 - smoothstep(0.1, 1.0, d));
  return { d, env };
}

function swirlAt(t) {
  // snow whirl: rises fast with the shake, settles slowly over ~3 s
  const u = wrap(t + 0.9, SCENE_LEN); // 0 at shake start
  const rise = smoothstep(0.0, 0.7, u);
  const fall = 1 - smoothstep(0.9, 3.4, u);
  return rise * fall;
}

let lastScene = -1;
function update(t, dt) {
  const lt = wrap(t, LOOP);

  // --- scene visibility / dissolves
  scenes.forEach((s, k) => {
    let u = wrap(lt - k * SCENE_LEN, LOOP);
    if (u > LOOP - 5) u -= LOOP; // a few seconds before its start
    const dIn = 1 - smoothstep(-0.55, 0.7, u);
    const dOut = smoothstep(SCENE_LEN - 0.7, SCENE_LEN + 0.55, u);
    s.dissolve.value = Math.max(dIn, dOut);
    const vis = 1 - s.dissolve.value;
    s.group.visible = vis > 0.001;
    // turntable: each scene arrives facing the camera at its mid-point
    const mid = SCENE_LEN / 2;
    if (!CAPTURE && u < -0.6 && u > -2.0) {
      // predict where the (auto-orbiting) camera will be at mid-scene
      const orbit = controls.autoRotate ? ((2 * Math.PI) / 60) * controls.autoRotateSpeed * (mid - u) : 0;
      s.facing = camAzimuth() + orbit;
    }
    s.holder.rotation.y = s.facing + SPIN * (u - mid);
    s.update(t, vis);
  });

  // --- interior light mood
  const c = new THREE.Color(0, 0, 0);
  let inten = 0;
  scenes.forEach((s, k) => {
    const w = 1 - s.dissolve.value;
    c.add(new THREE.Color(INNER[k].color).multiplyScalar(w));
    inten += INNER[k].intensity * w;
  });
  const wsum = scenes.reduce((a, s) => a + (1 - s.dissolve.value), 0) || 1;
  innerLight.color.copy(c.multiplyScalar(1 / wsum));
  innerLight.intensity = inten / Math.max(1, wsum);

  // --- the shake: the globe rocks on its base like a hand is jiggling it
  const { d, env } = shakeEnvelope(t);
  const f = 7.5; // Hz-ish wobble
  const ph = d * Math.PI * 2;
  globe.root.rotation.z = env * (Math.sin(ph * f * 0.5) * 0.045 + Math.sin(ph * f * 0.83) * 0.015);
  globe.root.rotation.x = env * Math.sin(ph * f * 0.37 + 1.0) * 0.035;
  globe.root.position.x = env * Math.sin(ph * f * 0.5 + 0.6) * 0.035;
  globe.root.position.y = env * Math.abs(Math.sin(ph * f * 0.25)) * 0.05;
  // interior water lags behind the glass: counter-rotate a touch
  globe.inner.rotation.z = -globe.root.rotation.z * 0.3;

  // --- snow
  const sw = swirlAt(t);
  const sm = globe.snow.mat.uniforms;
  sm.uTime.value = lt;
  sm.uSwirl.value = sw;
  sm.uSwirlT.value = wrap(t + 0.9, SCENE_LEN);
  const h = renderer.domElement.height;
  sm.uScale.value = (h * camera.projectionMatrix.elements[5]) / 2;
  scenes[2].trailMat.uniforms.uScale.value = sm.uScale.value;
  // snow tint follows the scene light
  sm.uTint.value.setRGB(1, 1, 1).lerp(innerLight.color, 0.25);

  room.update(t);
  dof.uniforms.focus.value = camera.position.distanceTo(target) - 0.4;
  finish.uniforms.uTime.value = t % 10;

  const cur = Math.floor(lt / SCENE_LEN);
  if (cur !== lastScene) {
    lastScene = cur;
    document.body.dataset.scene = cur;
  }
}

// cinematic camera path for the recorded video (periodic in 20 s)
function captureCamera(t) {
  const a = Math.sin((t / LOOP) * Math.PI * 2) * 0.32;
  const dist = (params.has('dist') ? Number(params.get('dist')) : 5.3) + Math.sin((t / LOOP) * Math.PI * 4) * 0.35;
  const el = 0.2 + Math.sin((t / LOOP) * Math.PI * 2 + 1) * 0.05;
  camera.position.set(target.x + Math.sin(a) * dist * Math.cos(el), target.y + Math.sin(el) * dist + 0.15, target.z + Math.cos(a) * dist * Math.cos(el));
  camera.lookAt(target);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  finish.uniforms.uAspect.value = w / h;
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Main loop + capture hooks
// ---------------------------------------------------------------------------
const clock = { start: performance.now() };
const animTime = () => (performance.now() - clock.start) / 1000;

function frame(t) {
  if (CAPTURE) captureCamera(t);
  else controls.update();
  update(t);
  composer.render();
}

if (CAPTURE) {
  window.__renderAt = (t) => {
    renderer.info.autoReset = false;
    renderer.info.reset();
    frame(t);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  window.__renderAudio = () => renderLoopWav(48000);
  window.__scene = scene;
  window.__composer = composer;
  window.__ready = true;
} else {
  // adaptive quality: keep it smooth on laptops by stepping down resolution
  // and then depth of field if frames run long
  let frames = 0, acc = 0, prev = performance.now(), level = 0;
  const steps = [
    () => setPR(Math.min(window.devicePixelRatio, 1.35)),
    () => (dof.enabled = false),
    () => setPR(1),
  ];
  const setPR = (pr) => {
    renderer.setPixelRatio(pr);
    composer.setPixelRatio(pr);
  };
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = now - prev;
    prev = now;
    if (dt < 200) { acc += dt; frames++; }
    if (frames === 90) {
      if (acc / frames > 19 && level < steps.length) {
        steps[level++]();
        resize();
      }
      frames = 0;
      acc = 0;
    }
    frame(animTime());
  });
}

// ---------------------------------------------------------------------------
// Minimal UI: a sound toggle (browsers need a click before audio can start)
// ---------------------------------------------------------------------------
const music = new Music();
const btn = document.getElementById('sound');
const hint = document.getElementById('hint');
function setSound(on) {
  if (on) music.start(animTime);
  else music.stop();
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on);
  btn.title = on ? 'Mute music' : 'Play music';
  hint?.classList.add('gone');
}
if (!CAPTURE) {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setSound(!music.on);
  });
  // first click anywhere on the scene also starts the music
  const first = () => {
    if (!music.ctx) setSound(true);
    window.removeEventListener('pointerup', first);
  };
  window.addEventListener('pointerup', first);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') setSound(!music.on);
  });
  setTimeout(() => document.body.classList.add('loaded'), 100);
} else {
  btn.remove();
  hint?.remove();
  document.body.classList.add('capture');
}
