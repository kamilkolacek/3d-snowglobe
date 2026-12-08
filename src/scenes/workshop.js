import * as THREE from 'three';
import { mulberry32, std } from '../util.js';
import { FLOOR_Y } from '../globe.js';
import { santa, sleigh, reindeer, spruceForest, candyLamp, gift } from '../figures.js';
import { woodTexture } from '../textures.js';
import { skyDome, snowGround, groundHeight } from './common.js';

// Scene 2: Santa outside his workshop, waving, next to the sleigh and reindeer,
// under the northern lights.

function workshopBuilding() {
  const g = new THREE.Group();
  const logs = woodTexture({ size: 256, planks: 10, hue: 22, sat: 45, light: 30, seed: 14, gap: 4 });
  const wall = std(0xffffff, 0.85, 0, { map: logs.map, bumpMap: logs.bump, bumpScale: 1 });
  const W = 0.5, D = 0.3, H = 0.24;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wall);
  body.position.y = H / 2;
  g.add(body);
  // gabled roof with a heavy snow blanket
  const roof2 = new THREE.Group();
  const slopeLen = Math.hypot(D / 2 + 0.05, 0.16);
  const ang = Math.atan2(0.16, D / 2 + 0.05);
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.02, slopeLen), std(0x7a1a1a, 0.7));
    panel.position.set(0, H + 0.08, s * (D / 4 + 0.025));
    panel.rotation.x = s * ang;
    roof2.add(panel);
    const snow = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, W + 0.04, 4, 12), std(0xe6ecf5, 0.6));
    snow.rotation.z = Math.PI / 2;
    snow.scale.set(1, 1, slopeLen / 0.06);
    snow.position.set(0, H + 0.1, s * (D / 4 + 0.03));
    snow.rotation.x = s * ang;
    roof2.add(snow);
    // icicles
    for (let k = 0; k < 12; k++) {
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.03 + (k % 3) * 0.012, 6), std(0xdff0ff, 0.1, 0, { transparent: true, opacity: 0.85 }));
      ic.rotation.x = Math.PI;
      ic.position.set(-W / 2 + (k + 0.5) * (W / 12), H - 0.005, s * (D / 2 + 0.05));
      roof2.add(ic);
    }
  }
  // gable triangles
  const gs = new THREE.Shape();
  gs.moveTo(-D / 2, 0);
  gs.lineTo(0, 0.16);
  gs.lineTo(D / 2, 0);
  for (const s of [-1, 1]) {
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(gs), std(0x6b4428, 0.85, 0, { side: THREE.DoubleSide }));
    gable.position.set(s * W / 2, H, 0);
    gable.rotation.y = Math.PI / 2;
    roof2.add(gable);
  }
  g.add(roof2);
  // chimney with smoke-free cap of snow
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), std(0x6a3a2a, 0.9));
  ch.position.set(0.15, H + 0.14, -0.06);
  g.add(ch);
  const chs = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.075), std(0xe6ecf5, 0.6));
  chs.position.set(0.15, H + 0.225, -0.06);
  g.add(chs);
  // warm windows + door
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0xffa040, emissiveIntensity: 3.5 });
  const frame = std(0x2a160c, 0.7);
  for (const x of [-0.16, 0.16]) {
    const wnd = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.07), glow);
    wnd.position.set(x, 0.13, D / 2 + 0.002);
    g.add(wnd);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.008, 0.01), frame);
    fr.position.set(x, 0.13, D / 2 + 0.004);
    g.add(fr);
    const fr2 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.08, 0.01), frame);
    fr2.position.set(x, 0.13, D / 2 + 0.004);
    g.add(fr2);
    const sill = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.07, 4, 8), std(0xe6ecf5, 0.6));
    sill.rotation.z = Math.PI / 2;
    sill.position.set(x, 0.093, D / 2 + 0.01);
    g.add(sill);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.01), std(0x8a1a1a, 0.5));
  door.position.set(0, 0.075, D / 2 + 0.004);
  g.add(door);
  const doorGlow = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), glow);
  doorGlow.position.set(0, 0.12, D / 2 + 0.01);
  g.add(doorGlow);
  // wreath
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 8, 20), std(0x1b5a2a, 0.8));
  wreath.position.set(0, 0.2, D / 2 + 0.01);
  g.add(wreath);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), std(0xc0101a, 0.4));
  bow.position.set(0, 0.172, D / 2 + 0.02);
  g.add(bow);
  // sign: a little plank above the door
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.01), std(0xd8b070, 0.6));
  sign.position.set(0, 0.215, D / 2 + 0.012);
  sign.visible = false;
  g.add(sign);
  g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  return g;
}

export function buildWorkshop() {
  const group = new THREE.Group();
  const dome = skyDome({ top: 0x050a1e, mid: 0x14244a, bottom: 0x3a3a5e, stars: 1, aurora: 1.1, glow: 0x302040 });
  group.add(dome);
  const ground = snowGround({ seed: 7, bumps: 0.035 });
  group.add(ground);
  const gh = (x, z) => groundHeight(x, z, 0.035, 7);

  const shop = workshopBuilding();
  shop.position.set(0, gh(0, -0.38) - 0.01, -0.38);
  group.add(shop);

  // Santa, front-left of the door, waving at the viewer
  const s = santa();
  s.group.userData.dynamic = true;
  s.group.scale.setScalar(0.3);
  s.group.position.set(-0.2, gh(-0.2, 0.3), 0.3);
  s.group.rotation.y = 0.35;
  group.add(s.group);

  // sleigh + team, angled across the right side
  const team = new THREE.Group();
  team.position.set(0.1, 0, -0.02);
  team.rotation.y = 1.05;
  const sl = sleigh();
  sl.scale.setScalar(0.4);
  sl.position.set(0, gh(0.1, -0.02), -0.05);
  team.add(sl);
  const deer = [];
  const harnessMat = std(0x9c1018, 0.4);
  for (let i = 0; i < 2; i++) {
    for (const side of [-1, 1]) {
      const d = reindeer(i * 2 + side, i === 1 && side === 1);
      d.group.userData.dynamic = true;
      d.group.scale.setScalar(0.3);
      d.group.position.set(side * 0.055, gh(0, 0) - 0.005, 0.26 + i * 0.2);
      team.add(d.group);
      deer.push(d);
    }
  }
  // reins
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.04, FLOOR_Y + 0.1, 0.12),
      new THREE.Vector3(side * 0.05, FLOOR_Y + 0.105, 0.3),
      new THREE.Vector3(side * 0.05, FLOOR_Y + 0.11, 0.5),
    ]);
    const rein = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.003, 4), harnessMat);
    team.add(rein);
  }
  group.add(team);

  // trees, lamps and gifts
  const r = mulberry32(12);
  const trees = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.62 + r() * 0.24;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z > 0.35 && Math.abs(x) < 0.5) continue; // keep the front open
    trees.push({ x, z, s: 0.14 + r() * 0.16, y: gh(x, z) - 0.01, ry: r() * 6 });
  }
  trees.push({ x: -0.42, z: -0.3, s: 0.32, y: gh(-0.42, -0.3) - 0.01, ry: 1 });
  trees.push({ x: 0.43, z: -0.32, s: 0.28, y: gh(0.43, -0.32) - 0.01, ry: 2 });
  group.add(spruceForest(trees, FLOOR_Y, 4));
  for (const [x, z] of [[-0.09, -0.12], [0.09, -0.12], [-0.45, 0.25]]) {
    const l = candyLamp(0.2);
    l.position.set(x, gh(x, z), z);
    group.add(l);
  }
  const gcols = [0x1d5e3a, 0xb3121d, 0x2753b0];
  [[-0.42, 0.04], [-0.47, 0.12], [-0.37, 0.13]].forEach(([x, z], i) => {
    const gg = gift(0.05, 0.04 + i * 0.01, 0.05, gcols[i]);
    gg.position.set(x, gh(x, z), z);
    gg.rotation.y = i;
    group.add(gg);
  });

  // a glowing path to the door
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffb060, emissiveIntensity: 2.5 });
  for (let k = 0; k < 3; k++) {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), pathMat);
      const z = -0.18 + k * 0.1;
      p.position.set(side * 0.08, gh(side * 0.08, z) + 0.012, z);
      group.add(p);
    }
  }

  function update(t) {
    dome.material.uniforms.uTime.value = t;
    // slow, friendly wave: shoulder up, forearm swinging. 0.5 Hz (periodic in 20 s)
    const w = Math.sin(t * Math.PI * 2 * 0.5);
    s.arm.rotation.z = -0.35 + w * 0.12;
    s.arm.rotation.x = -0.15;
    s.fore.rotation.z = 0.25 + w * 0.45;
    s.head.rotation.z = Math.sin(t * Math.PI * 2 * 0.25) * 0.06;
    s.head.rotation.y = -0.15 + Math.sin(t * Math.PI * 2 * 0.1) * 0.12;
    // reindeer: idle head bobs and a hoof paw
    deer.forEach((d, i) => {
      d.neck.rotation.x = -0.55 + Math.sin(t * Math.PI * 2 * 0.3 + i * 1.7) * 0.08;
      d.head.rotation.y = Math.sin(t * Math.PI * 2 * 0.2 + i) * 0.2;
      d.legs[0].rotation.x = Math.max(0, Math.sin(t * Math.PI * 2 * 0.4 + i * 2.3)) * -0.6;
    });
  }
  return { group, update, domes: [dome] };
}
