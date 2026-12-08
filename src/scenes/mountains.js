import * as THREE from 'three';
import { fbm2, mulberry32 } from '../util.js';
import { FLOOR_Y } from '../globe.js';
import { spruceForest } from '../figures.js';
import { skyDome, snowGround, groundHeight } from './common.js';

// Scene 1: a winter mountain range, snow-laden spruces, a frozen lake.

function mountain(radius, height, seed) {
  const geo = new THREE.ConeGeometry(radius, height, 72, 28, false);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const rock = new THREE.Color(0x4a5466), rockDark = new THREE.Color(0x262c38), snow = new THREE.Color(0xe4ebf6);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const t = (y + height / 2) / height; // 0 base -> 1 peak
    const ridge = Math.abs(fbm2(a * 2.2 + seed, t * 3, 4, seed) - 0.5) * 2;
    const n = fbm2(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + t * 4, 5, seed + 3);
    const push = 1 + (n - 0.5) * 0.55 - ridge * 0.25;
    x *= push;
    z *= push;
    y += (n - 0.5) * height * 0.12 * (1 - t);
    p.setXYZ(i, x, y, z);
    // snow line with streaks down gullies
    const snowLine = 0.42 + (fbm2(a * 6, seed, 3, seed + 9) - 0.5) * 0.35 + ridge * 0.25;
    const s = THREE.MathUtils.smoothstep(t, snowLine - 0.06, snowLine + 0.06);
    const c = rock.clone().lerp(rockDark, ridge).lerp(snow, Math.max(s, t < 0.12 ? 0.9 : 0));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.translate(0, height / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: false }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function buildMountains() {
  const group = new THREE.Group();
  const dome = skyDome({ top: 0x2c4470, mid: 0x6d82a8, bottom: 0x9aa8c2, glow: 0x5a3c46 });
  group.add(dome);
  group.add(snowGround({ seed: 4, bumps: 0.06 }));

  const peaks = [
    [0, -0.5, 0.42, 0.95, 1],
    [-0.42, -0.36, 0.34, 0.7, 2],
    [0.44, -0.34, 0.33, 0.62, 3],
    [-0.15, -0.62, 0.3, 0.55, 4],
    [0.68, 0.05, 0.22, 0.38, 5],
    [-0.7, 0.05, 0.2, 0.32, 6],
  ];
  for (const [x, z, r, h, s] of peaks) {
    const m = mountain(r, h, s);
    m.position.set(x, FLOOR_Y - 0.02, z);
    m.rotation.y = s;
    group.add(m);
  }

  // frozen lake
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 48),
    new THREE.MeshPhysicalMaterial({ color: 0x9cc4e4, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 })
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(0.18, FLOOR_Y + 0.022, 0.28);
  lake.scale.set(1.6, 1, 1);
  lake.receiveShadow = true;
  group.add(lake);

  // spruces: denser at the back, a few heroes up front
  const r = mulberry32(31);
  const trees = [];
  const tryAdd = (x, z, s) => {
    if (Math.hypot(x, z) > 0.84) return;
    if (Math.hypot((x - 0.18) / 1.6, z - 0.28) < 0.23) return;
    trees.push({ x, z, s, y: groundHeight(x, z, 0.06, 4) - 0.01, ry: r() * 6 });
  };
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.25 + Math.sqrt(r()) * 0.6;
    tryAdd(Math.cos(a) * d, Math.sin(a) * d, 0.12 + r() * 0.14);
  }
  tryAdd(-0.3, 0.42, 0.34);
  tryAdd(-0.16, 0.55, 0.24);
  tryAdd(0.55, 0.42, 0.3);
  tryAdd(-0.55, 0.3, 0.27);
  tryAdd(0.0, 0.1, 0.22);
  group.add(spruceForest(trees, FLOOR_Y, 8));

  // a little log cabin with a glowing window for warmth
  const cabin = new THREE.Group();
  cabin.position.set(-0.08, groundHeight(-0.08, 0.32, 0.06, 4), 0.32);
  cabin.rotation.y = 0.5;
  const logs = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.9 });
  cabin.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.11), logs));
  cabin.children[0].position.y = 0.045;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.085, 0);
  roofShape.lineTo(0, 0.07);
  roofShape.lineTo(0.085, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 0.13, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.6 }));
  roof.position.set(0, 0.09, -0.065);
  cabin.add(roof);
  const w = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xffa040, emissiveIntensity: 3 }));
  w.position.set(0.03, 0.05, 0.0555);
  cabin.add(w);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.05), new THREE.MeshStandardMaterial({ color: 0x2a160c }));
  door.position.set(-0.03, 0.025, 0.0555);
  cabin.add(door);
  cabin.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  group.add(cabin);

  function update(t) {
    dome.material.uniforms.uTime.value = t;
  }
  return { group, update, domes: [dome] };
}
