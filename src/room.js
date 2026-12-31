import * as THREE from 'three';
import { std, mulberry32 } from './util.js';
import { woodTexture, plaidTexture, windowViewTexture, brickTexture, noiseTexture } from './textures.js';
import { gift, christmasTree } from './figures.js';
import { flameMaterial } from './scenes/common.js';

// Santa's workshop around the globe: a festive table, timber walls, shelves of
// toys, fairy lights, a frosty window and a roaring fireplace.
// Scale: globe radius 1 (~12 cm in real life), so the room is big.

const TABLE_W = 16, TABLE_D = 9, FLOOR_Y = -7;

function m(geo, mat, pos, rot, shadow = true) {
  const o = new THREE.Mesh(geo, mat);
  if (pos) o.position.set(...pos);
  if (rot) o.rotation.set(...rot);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}

function candle(x, z, h, flames) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(m(new THREE.CylinderGeometry(0.16, 0.17, h, 24), std(0xf3e6cf, 0.55, 0, { emissive: 0xff9a40, emissiveIntensity: 0.06 }), [0, h / 2 + 0.06, 0]));
  g.add(m(new THREE.CylinderGeometry(0.3, 0.26, 0.06, 32), std(0xd4a84a, 0.25, 1), [0, 0.03, 0]));
  g.add(m(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), std(0x111111, 0.8), [0, h + 0.09, 0]));
  const fm = flameMaterial();
  flames.push(fm);
  for (const r of [0, Math.PI / 2]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.26), fm);
    f.position.set(0, h + 0.2, 0);
    f.rotation.y = r;
    f.renderOrder = 5;
    g.add(f);
  }
  return g;
}

const bulbMats = {};
function fairyLights(points, count, bulbs, seed = 1) {
  // a sagging wire between hooks with glowing bulbs
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points);
  g.add(m(new THREE.TubeGeometry(curve, 200, 0.012, 4), std(0x1a2a14, 0.8), null, null, false));
  const colors = [0xffb347, 0xff3b30, 0x34c3ff, 0x6dff7a, 0xffe08a];
  const r = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt((i + 0.5) / count);
    const c = colors[i % colors.length];
    const mat = (bulbMats[c] ??= new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 7 }));
    mat.userData.phase ??= r() * 10;
    const b = m(new THREE.SphereGeometry(0.06, 10, 8), mat, [p.x, p.y - 0.07, p.z], null, false);
    b.scale.set(1, 1.4, 1);
    b.userData.phase = r() * 10;
    bulbs.push(b);
    g.add(b);
  }
  return g;
}

export function makeRoom(renderer) {
  const room = new THREE.Group();
  const flames = [];
  const bulbs = [];
  const r = mulberry32(2024);

  // ---------------- table ----------------
  const tw = woodTexture({ size: 512, planks: 5, hue: 24, sat: 48, light: 28, seed: 3 });
  tw.map.wrapS = tw.map.wrapT = THREE.RepeatWrapping;
  tw.map.repeat.set(2, 1);
  tw.bump.wrapS = tw.bump.wrapT = THREE.RepeatWrapping;
  tw.bump.repeat.set(2, 1);
  const tableMat = new THREE.MeshPhysicalMaterial({ map: tw.map, bumpMap: tw.bump, bumpScale: 0.6, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  room.add(m(new THREE.BoxGeometry(TABLE_W, 0.5, TABLE_D), tableMat, [0, -0.25, 0]));
  for (const [x, z] of [[-7, -3.8], [7, -3.8], [-7, 3.8], [7, 3.8]])
    room.add(m(new THREE.CylinderGeometry(0.35, 0.28, -FLOOR_Y - 0.5, 16), tableMat, [x, (FLOOR_Y - 0.5) / 2, z]));

  // plaid runner under the globe
  const plaid = plaidTexture();
  plaid.repeat.set(4, 9);
  const runner = m(new THREE.BoxGeometry(4.2, 0.02, TABLE_D + 0.2), std(0xffffff, 0.92, 0, { map: plaid }), [0, 0.01, 0]);
  room.add(runner);
  // runner overhang
  for (const s of [-1, 1]) room.add(m(new THREE.BoxGeometry(4.2, 0.9, 0.02), std(0xffffff, 0.92, 0, { map: plaid }), [0, -0.44, s * (TABLE_D / 2 + 0.11)]));

  // ---------------- props on the table ----------------
  room.add(candle(-2.6, -1.2, 1.3, flames));
  room.add(candle(-3.2, -0.5, 0.8, flames));
  room.add(candle(2.9, -1.9, 1.0, flames));

  const gifts = [
    [2.4, 0.9, 0.9, 0.7, 0.8, 0x1d5e3a, 0xe7c25c, 0.3],
    [3.3, 0.4, 0.6, 0.5, 0.6, 0xa3121b, 0xffffff, -0.4],
    [2.9, 1.7, 0.5, 0.4, 0.5, 0x23468f, 0xe7c25c, 0.9],
    [-2.5, 1.6, 0.8, 0.6, 0.7, 0xe9dcc0, 0xb3121d, -0.2],
    [-3.4, 0.9, 0.5, 0.45, 0.5, 0x7a1a52, 0xe7c25c, 0.5],
  ];
  for (const [x, z, w, h, d, c, rb, ry] of gifts) {
    const gg = gift(w, h, d, c, rb);
    gg.position.set(x, 0, z);
    gg.rotation.y = ry;
    room.add(gg);
  }

  // plate of cookies and a glass of milk for Santa
  const plate = new THREE.Group();
  plate.position.set(1.9, 0, 2.4);
  plate.add(m(new THREE.CylinderGeometry(0.75, 0.6, 0.05, 48), std(0xf6f4ee, 0.25, 0, { clearcoat: 1 }), [0, 0.03, 0]));
  plate.add(m(new THREE.TorusGeometry(0.66, 0.015, 6, 48), std(0xb3121d, 0.4), [0, 0.06, 0], [Math.PI / 2, 0, 0]));
  const cookieMat = std(0xb57a3a, 0.85, 0, { bumpMap: noiseTexture(128, 0.2, 9), bumpScale: 2 });
  const chip = std(0x3a2114, 0.6);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const ck = new THREE.Group();
    ck.position.set(Math.cos(a) * 0.32 * (i ? 1 : 0), 0.08 + i * 0.012, Math.sin(a) * 0.32 * (i ? 1 : 0));
    ck.rotation.set((r() - 0.5) * 0.2, r() * 3, (r() - 0.5) * 0.2);
    ck.add(m(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 20), cookieMat));
    for (let k = 0; k < 6; k++) ck.add(m(new THREE.SphereGeometry(0.025, 6, 5), chip, [(r() - 0.5) * 0.3, 0.022, (r() - 0.5) * 0.3]));
    plate.add(ck);
  }
  room.add(plate);
  const glassMat = new THREE.MeshPhysicalMaterial({ transmission: 1, roughness: 0.03, thickness: 0.15, ior: 1.5, color: 0xffffff });
  const milkGlass = m(new THREE.CylinderGeometry(0.24, 0.2, 0.75, 32, 1, true), glassMat, [3.0, 0.375, 2.0]);
  room.add(milkGlass);
  room.add(m(new THREE.CylinderGeometry(0.225, 0.19, 0.55, 32), std(0xfbfbf6, 0.3, 0, { sheen: 0.4 }), [3.0, 0.29, 2.0]));

  // scattered ornaments and pine sprigs
  const ornCols = [0xb3121d, 0xd4a537, 0x2a5bd7, 0xe0e0e8];
  for (let i = 0; i < 7; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (1.6 + r() * 3.5);
    const z = -1 + r() * 3.6;
    const rad = 0.15 + r() * 0.12;
    room.add(m(new THREE.SphereGeometry(rad, 32, 24), std(ornCols[i % 4], 0.08, 0.9), [x, rad, z]));
    room.add(m(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10), std(0xd4a537, 0.3, 1), [x, rad * 2 + 0.02, z]));
  }
  // pinecones
  const coneMat = std(0x5a3a22, 0.8);
  for (const [x, z] of [[-1.8, 2.2], [-1.4, 2.7], [1.5, -1.4]]) {
    const pc = new THREE.Group();
    pc.position.set(x, 0.18, z);
    pc.rotation.set(Math.PI / 2, 0, r() * 3);
    for (let k = 0; k < 7; k++) {
      const ring = m(new THREE.ConeGeometry(0.18 * Math.sin(((k + 1) / 8) * Math.PI), 0.1, 8, 1, true), coneMat, [0, -0.25 + k * 0.07, 0]);
      ring.rotation.y = k * 0.4;
      pc.add(ring);
    }
    room.add(pc);
  }
  // garland along the back edge of the table
  const garland = new THREE.Group();
  const gm = std(0x1b4a2a, 0.85);
  for (let i = 0; i < 220; i++) {
    const t = i / 220;
    const x = -7.5 + t * 15;
    const z = -4.1 + Math.sin(t * 20) * 0.08;
    const n = m(new THREE.ConeGeometry(0.05, 0.4, 4), gm, [x + (r() - 0.5) * 0.2, 0.18 + (r() - 0.5) * 0.15, z + (r() - 0.5) * 0.25]);
    n.rotation.set((r() - 0.5) * 3, r() * 3, (r() - 0.5) * 3);
    garland.add(n);
  }
  room.add(garland);
  room.add(fairyLights([new THREE.Vector3(-7.5, 0.3, -4.1), new THREE.Vector3(-3, 0.35, -4.2), new THREE.Vector3(0, 0.3, -4.1), new THREE.Vector3(4, 0.35, -4.2), new THREE.Vector3(7.5, 0.3, -4.1)], 28, bulbs, 7));

  // ---------------- room shell ----------------
  const wallTex = woodTexture({ size: 512, planks: 8, hue: 22, sat: 40, light: 22, seed: 9, vertical: true, gap: 2 });
  wallTex.map.wrapS = wallTex.map.wrapT = THREE.RepeatWrapping;
  wallTex.map.repeat.set(6, 2);
  const wallMat = std(0xffffff, 0.8, 0, { map: wallTex.map });
  const floorTex = woodTexture({ size: 512, planks: 6, hue: 20, sat: 40, light: 18, seed: 5 });
  floorTex.map.wrapS = floorTex.map.wrapT = THREE.RepeatWrapping;
  floorTex.map.repeat.set(5, 5);
  room.add(m(new THREE.PlaneGeometry(80, 80), std(0xffffff, 0.6, 0, { map: floorTex.map }), [0, FLOOR_Y, 0], [-Math.PI / 2, 0, 0]));
  const RW = 22, RH = 26;
  const walls = [
    [0, -RW, 0],
    [0, RW, Math.PI],
    [-RW, 0, Math.PI / 2],
    [RW, 0, -Math.PI / 2],
  ];
  for (const [x, z, ry] of walls) {
    const w = m(new THREE.PlaneGeometry(RW * 2, RH), wallMat, [x, FLOOR_Y + RH / 2, z], [0, ry, 0], false);
    room.add(w);
    // timber beams
    for (let k = -2; k <= 2; k++) {
      const beam = m(new THREE.BoxGeometry(0.8, RH, 0.6), std(0x3a2414, 0.8), [0, 0, 0]);
      beam.position.set(x + Math.cos(ry) * k * 9 + Math.sin(ry) * 0.3, FLOOR_Y + RH / 2, z - Math.sin(ry) * k * 9 + Math.cos(ry) * 0.3);
      beam.rotation.y = ry;
      room.add(beam);
    }
  }
  room.add(m(new THREE.PlaneGeometry(RW * 2, RW * 2), std(0x2a1a10, 0.9), [0, FLOOR_Y + RH, 0], [Math.PI / 2, 0, 0], false));

  // window on the back wall with a moonlit snowy view
  const win = new THREE.Group();
  win.position.set(-6, 5, -RW + 0.05);
  win.add(m(new THREE.PlaneGeometry(8, 7), new THREE.MeshBasicMaterial({ map: windowViewTexture(), toneMapped: true, color: 0x9aa8c8 }), [0, 0, 0], null, false));
  const frame = std(0x2c1a0f, 0.7);
  for (const [x, y, w, h] of [[0, 3.6, 8.6, 0.5], [0, -3.6, 8.6, 0.5], [-4.2, 0, 0.5, 7.6], [4.2, 0, 0.5, 7.6], [0, 0, 0.25, 7], [0, 0, 8, 0.25]])
    win.add(m(new THREE.BoxGeometry(w, h, 0.4), frame, [x, y, 0.2]));
  // snow piled on the sill
  win.add(m(new THREE.CapsuleGeometry(0.3, 7.4, 4, 12), std(0xf2f6ff, 0.7), [0, -3.35, 0.5], [0, 0, Math.PI / 2]));
  room.add(win);

  // shelves with toys on the back wall (right side)
  const shelfMat = std(0x4a2e1a, 0.7);
  const toyCols = [0xb3121d, 0x1d5e3a, 0x2753b0, 0xe0b040, 0xf0f0f0];
  for (let s = 0; s < 3; s++) {
    const y = 1 + s * 3;
    room.add(m(new THREE.BoxGeometry(12, 0.3, 1.6), shelfMat, [8, y, -RW + 0.9]));
    for (let k = 0; k < 7; k++) {
      const x = 3 + k * 1.6 + r() * 0.3;
      const type = (k + s) % 4;
      const c = toyCols[(k * 3 + s) % 5];
      const ty = y + 0.15;
      if (type === 0) {
        // toy soldier
        room.add(m(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 12), std(c, 0.4), [x, ty + 0.45, -RW + 1]));
        room.add(m(new THREE.SphereGeometry(0.2, 12, 10), std(0xf2c2a0, 0.5), [x, ty + 1.1, -RW + 1]));
        room.add(m(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12), std(0x111111, 0.5), [x, ty + 1.45, -RW + 1]));
      } else if (type === 1) {
        // teddy bear
        const tb = std(0x8a5a32, 0.95);
        room.add(m(new THREE.SphereGeometry(0.45, 14, 12), tb, [x, ty + 0.45, -RW + 1]));
        room.add(m(new THREE.SphereGeometry(0.32, 14, 12), tb, [x, ty + 1.1, -RW + 1]));
        for (const e of [-1, 1]) room.add(m(new THREE.SphereGeometry(0.12, 8, 8), tb, [x + e * 0.24, ty + 1.38, -RW + 1]));
      } else if (type === 2) {
        // stacked blocks
        for (let b = 0; b < 3; b++) room.add(m(new THREE.BoxGeometry(0.5, 0.5, 0.5), std(toyCols[(b + k) % 5], 0.5), [x + (b % 2) * 0.1, ty + 0.25 + b * 0.5, -RW + 1], [0, b * 0.4, 0]));
      } else {
        // drum
        room.add(m(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 20), std(c, 0.4), [x, ty + 0.3, -RW + 1]));
        room.add(m(new THREE.TorusGeometry(0.45, 0.04, 6, 24), std(0xe0b040, 0.3, 1), [x, ty + 0.6, -RW + 1], [Math.PI / 2, 0, 0]));
      }
    }
  }

  // fireplace on the right wall
  const fp = new THREE.Group();
  fp.position.set(RW - 1.2, FLOOR_Y, 2);
  fp.rotation.y = -Math.PI / 2;
  const brick = brickTexture();
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(3, 3);
  const bm = std(0xffffff, 0.85, 0, { map: brick });
  fp.add(m(new THREE.BoxGeometry(9, 8, 2), bm, [0, 4, 0]));
  fp.add(m(new THREE.BoxGeometry(5, 4, 2.2), std(0x080404, 1), [0, 2, 0.1]));
  fp.add(m(new THREE.BoxGeometry(10, 0.5, 2.6), std(0x3a2414, 0.6), [0, 8.1, 0.2]));
  fp.add(m(new THREE.BoxGeometry(8, 12, 1.5), bm, [0, 14, -0.3]));
  const fireMat = flameMaterial();
  flames.push(fireMat);
  for (let k = -2; k <= 2; k++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.8), fireMat);
    f.position.set(k * 0.8, 1.5, 1.0 + (k % 2) * 0.2);
    fp.add(f);
  }
  // stockings on the mantel
  for (let k = 0; k < 3; k++) {
    const st = new THREE.Group();
    st.position.set(-3 + k * 3, 7.2, 1.3);
    const c = [0xb3121d, 0x1d5e3a, 0xb3121d][k];
    st.add(m(new THREE.CapsuleGeometry(0.4, 1.2, 6, 12), std(c, 0.9), [0, -0.6, 0]));
    st.add(m(new THREE.CapsuleGeometry(0.35, 0.6, 6, 12), std(c, 0.9), [0.4, -1.35, 0], [0, 0, Math.PI / 2]));
    st.add(m(new THREE.CylinderGeometry(0.48, 0.48, 0.45, 16), std(0xf6f2ea, 1), [0, 0.15, 0]));
    fp.add(st);
  }
  room.add(fp);

  // tree in the corner
  const bigTree = christmasTree(12, 21);
  bigTree.position.set(-15, FLOOR_Y, -14);
  room.add(bigTree);
  bigTree.traverse((o) => o.userData.twinkle !== undefined && bulbs.push(o));

  // fairy lights swagged along the walls
  for (const [x, z, ry] of walls) {
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const u = -RW + (k / 6) * RW * 2;
      const y = 10.5 - (k % 2 ? 1.6 : 0);
      pts.push(new THREE.Vector3(x + Math.cos(ry) * u + Math.sin(ry) * 0.8, y, z - Math.sin(ry) * u + Math.cos(ry) * 0.8));
    }
    room.add(fairyLights(pts, 40, bulbs, x + z));
  }

  // ---------------- lighting ----------------
  const lights = new THREE.Group();
  const hemi = new THREE.HemisphereLight(0x6a5a7a, 0x2a160c, 0.35);
  lights.add(hemi);
  // warm key light from above (an old workshop lamp)
  const key = new THREE.SpotLight(0xffd6a0, 120, 30, 0.42, 0.75, 1.6);
  key.position.set(-3.5, 9.5, 4.5);
  key.target.position.set(0, 0.8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 22;
  key.shadow.radius = 4;
  lights.add(key, key.target);
  // cool moonlight rim from the window side
  const rim = new THREE.DirectionalLight(0x8fb0ff, 1.4);
  rim.position.set(-4, 6, -10);
  lights.add(rim);
  // fireplace glow
  const fire = new THREE.PointLight(0xff7a2a, 90, 40, 1.4);
  fire.position.set(RW - 4, FLOOR_Y + 3, 2);
  lights.add(fire);
  // candle glow
  const candleLight = new THREE.PointLight(0xffa050, 9, 9, 1.6);
  candleLight.position.set(-2.8, 1.8, -0.9);
  lights.add(candleLight);
  room.add(lights);

  const bulbMatSet = new Set(bulbs.map((b) => b.material));
  bulbMatSet.forEach((m, i) => (m.userData.phase ??= i * 1.7));
  function update(t) {
    for (const f of flames) f.uniforms.uTime.value = t;
    const flick = 0.85 + 0.1 * Math.sin(t * 11.0) + 0.06 * Math.sin(t * 17.3 + 1.0);
    candleLight.intensity = 9 * flick;
    fire.intensity = 90 * (0.85 + 0.1 * Math.sin(t * 6.1) + 0.07 * Math.sin(t * 13.7));
    for (const mat of bulbMatSet) {
      const p = mat.userData.phase;
      const base = mat.userData.base ?? (mat.userData.base = mat.emissiveIntensity);
      mat.emissiveIntensity = base * (0.65 + 0.35 * Math.sin(t * 1.5 + p * 3.0));
    }
  }

  return { room, update, key, lights };
}

// Image-based lighting: a tiny procedural "room" rendered into a PMREM so the
// glass, brass and ornaments have something believable to reflect.
export function makeEnvironment(renderer) {
  const env = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x2a1a12, side: THREE.BackSide }));
  env.add(box);
  const panel = (w, h, color, intensity, pos, rot) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    p.position.set(...pos);
    p.rotation.set(...rot);
    env.add(p);
  };
  panel(5, 4, 0x9ab4ff, 2.2, [-3, 1.5, -9.9], [0, 0, 0]); // window
  panel(4, 2, 0xff8a3a, 4, [9.9, -3, 1], [0, -Math.PI / 2, 0]); // fireplace
  panel(1.6, 1.6, 0xffd9a0, 5, [-3, 5.9, 4], [Math.PI / 2, 0, 0]); // overhead lamp
  panel(20, 0.3, 0xffc070, 3, [0, 2.5, -9.8], [0, 0, 0]); // string lights
  panel(20, 0.3, 0xffc070, 3, [0, 2.5, 9.8], [0, Math.PI, 0]);
  panel(0.3, 6, 0xfff0e0, 6, [6, 0, 9.8], [0, Math.PI, 0]); // a crisp vertical highlight
  panel(6, 10, 0x40301e, 1, [0, -5.9, 0], [-Math.PI / 2, 0, 0]); // table
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.02);
  pm.dispose();
  return rt.texture;
}
