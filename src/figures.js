import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, std } from './util.js';

// All characters and props are built from primitives + lathe/extrude/tube
// geometry. Units: the globe has radius 1, so figures are ~0.1–0.3 tall.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(geo, mat, pos, rot, scale) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) (typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function jitter(geo, amt, seed) {
  const r = mulberry32(seed);
  const p = geo.attributes.position;
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
    const d = map.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Snow-laden spruce. Returns { needles, snow, trunk } geometries (height = 1).
// ---------------------------------------------------------------------------
export function spruceGeometries(seed = 1, snowy = true) {
  const tiers = 6;
  const needles = [], snow = [];
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const rad = 0.36 * (1 - t * 0.78);
    const h = 0.34 * (1 - t * 0.35);
    const y = 0.12 + t * 0.66;
    const g = new THREE.ConeGeometry(rad, h, 14, 2, true);
    // droop the skirt edge into branch tips
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const yy = p.getY(k);
      if (yy < -h / 2 + 1e-4) {
        const a = Math.atan2(p.getZ(k), p.getX(k));
        const tip = Math.pow(Math.abs(Math.sin(a * 7 + i)), 3);
        p.setY(k, yy - tip * 0.035);
        p.setX(k, p.getX(k) * (1 + tip * 0.12));
        p.setZ(k, p.getZ(k) * (1 + tip * 0.12));
      }
    }
    jitter(g, 0.018, seed * 31 + i);
    g.translate(0, y + h / 2, 0);
    needles.push(g);
    if (snowy) {
      const s = new THREE.ConeGeometry(rad * 0.86, h * 0.55, 14, 1, true);
      const sp = s.attributes.position;
      for (let k = 0; k < sp.count; k++) {
        const yy = sp.getY(k);
        if (yy < 0) {
          const a = Math.atan2(sp.getZ(k), sp.getX(k));
          sp.setY(k, yy + Math.sin(a * 5 + seed + i) * 0.02);
        }
      }
      jitter(s, 0.012, seed * 57 + i);
      s.translate(0, y + h * 0.78 + 0.004, 0);
      snow.push(s);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.035, 0.05, 0.2, 8);
  trunk.translate(0, 0.1, 0);
  return {
    needles: mergeGeometries(needles),
    snow: snowy ? mergeGeometries(snow) : null,
    trunk,
  };
}

const needleMat = () => std(0x173d27, 0.85, 0, { side: THREE.DoubleSide, flatShading: false });
const snowMat = () => std(0xe6ecf5, 0.55, 0, { side: THREE.DoubleSide });
const barkMat = () => std(0x4a2f1d, 0.9);

// A forest of instanced spruces: placements = [{x,z,s,ry}]
export function spruceForest(placements, y = 0, seed = 3) {
  const g = new THREE.Group();
  const geos = spruceGeometries(seed, true);
  const parts = [
    [geos.needles, needleMat()],
    [geos.snow, snowMat()],
    [geos.trunk, barkMat()],
  ];
  const m4 = new THREE.Matrix4();
  for (const [geo, mat] of parts) {
    const im = new THREE.InstancedMesh(geo, mat, placements.length);
    placements.forEach((p, i) => {
      m4.compose(V(p.x, p.y ?? y, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.ry ?? 0), V(p.s, p.s * (p.sy ?? 1), p.s));
      im.setMatrixAt(i, m4);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Decorated Christmas tree with ornaments, warm fairy lights and a star
// ---------------------------------------------------------------------------
export function christmasTree(height = 0.5, seed = 5) {
  const g = new THREE.Group();
  const geos = spruceGeometries(seed, false);
  const needles = mesh(geos.needles, std(0x1b4d2e, 0.8, 0, { side: THREE.DoubleSide }));
  const trunk = mesh(geos.trunk, barkMat());
  g.add(needles, trunk);
  const r = mulberry32(seed);
  const ornColors = [0xc0161e, 0xd4a537, 0x1f5fbf, 0xe8e8f0, 0xb01870];
  const ornGeo = new THREE.SphereGeometry(0.022, 12, 10);
  const lightGeo = new THREE.SphereGeometry(0.009, 8, 6);
  const lightMats = [0xffc46b, 0xff4a3a, 0x6bd0ff, 0xfff0c0, 0x7dff8c].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3.2, roughness: 0.3 })
  );
  const ornMats = ornColors.map((c) => std(c, 0.18, 0.75));
  for (let i = 0; i < 70; i++) {
    const t = r();
    const y = 0.16 + t * 0.62;
    const rad = 0.34 * (1 - ((y - 0.12) / 0.66) * 0.8) * 0.97;
    const a = r() * Math.PI * 2;
    const isLight = i % 2 === 0;
    const m = new THREE.Mesh(isLight ? lightGeo : ornGeo, isLight ? lightMats[i % 5] : ornMats[Math.floor(r() * 5)]);
    m.position.set(Math.cos(a) * rad, y - 0.04 + r() * 0.03, Math.sin(a) * rad);
    m.castShadow = !isLight;
    if (isLight) m.userData.twinkle = r() * 10;
    g.add(m);
  }
  // star
  const shape = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = k % 2 ? 0.026 : 0.06;
    const fn = k === 0 ? 'moveTo' : 'lineTo';
    shape[fn](Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const star = mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }),
    new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb020, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.25 }),
    [0, 1.02, -0.006]
  );
  g.add(star);
  g.scale.setScalar(height);
  return g;
}

// ---------------------------------------------------------------------------
// Gift box with ribbon
// ---------------------------------------------------------------------------
export function gift(w, h, d, color, ribbon = 0xf2d27a) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), std(color, 0.45, 0.05), [0, h / 2, 0]));
  const rm = std(ribbon, 0.3, 0.6);
  g.add(mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, d * 0.16), rm, [0, h / 2, 0]));
  g.add(mesh(new THREE.BoxGeometry(w * 0.16, h * 1.02, d * 1.02), rm, [0, h / 2, 0]));
  const bow = new THREE.TorusGeometry(Math.min(w, d) * 0.16, Math.min(w, d) * 0.05, 6, 12);
  g.add(mesh(bow, rm, [-w * 0.1, h + Math.min(w, d) * 0.1, 0], [0, 0.5, 0.6]));
  g.add(mesh(bow, rm, [w * 0.1, h + Math.min(w, d) * 0.1, 0], [0, -0.5, -0.6]));
  return g;
}

// ---------------------------------------------------------------------------
// Santa. Returns { group, arm } where arm is the waving right arm pivot.
// Height ~ 1 unit before scaling; feet at y = 0, faces +z.
// ---------------------------------------------------------------------------
export function santa() {
  const g = new THREE.Group();
  const red = std(0xb3121d, 0.62, 0, { sheen: 1 });
  const fur = std(0xfbf7f0, 0.95);
  const black = std(0x15110f, 0.4, 0.1);
  const skin = std(0xf2b8a0, 0.55);
  const gold = std(0xe5b84a, 0.25, 0.9);

  // boots + legs
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CapsuleGeometry(0.075, 0.18, 6, 12), red, [s * 0.1, 0.22, 0]));
    g.add(mesh(new THREE.CapsuleGeometry(0.08, 0.08, 6, 12), black, [s * 0.1, 0.08, 0.03], [Math.PI / 2, 0, 0]));
  }
  // round belly coat (lathe)
  const prof = [
    [0.0, 0.3], [0.2, 0.3], [0.27, 0.36], [0.3, 0.46], [0.29, 0.58], [0.24, 0.7], [0.16, 0.78], [0.0, 0.8],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(mesh(new THREE.LatheGeometry(prof, 28), red));
  g.add(mesh(new THREE.TorusGeometry(0.205, 0.035, 10, 28), fur, [0, 0.31, 0], [Math.PI / 2, 0, 0]));
  // center fur stripe
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.42, 0.04), fur, [0, 0.55, 0.27], [-0.16, 0, 0]));
  // belt
  g.add(mesh(new THREE.TorusGeometry(0.295, 0.028, 8, 32), black, [0, 0.47, 0], [Math.PI / 2, 0, 0], [1, 1, 1.2]));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.075, 0.03), gold, [0, 0.47, 0.305]));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.035, 0.034), black, [0, 0.47, 0.306]));
  // head
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0.02);
  head.add(mesh(new THREE.SphereGeometry(0.115, 24, 18), skin));
  head.add(mesh(new THREE.SphereGeometry(0.03, 12, 10), std(0xe8907a, 0.5), [0, -0.005, 0.11])); // nose
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.014, 8, 8), black, [s * 0.042, 0.03, 0.1]));
    head.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), std(0xf0a0a0, 0.6), [s * 0.07, -0.01, 0.085])); // cheeks
    head.add(mesh(new THREE.CapsuleGeometry(0.012, 0.035, 4, 8), fur, [s * 0.045, 0.065, 0.1], [0, 0, Math.PI / 2 + s * 0.2])); // brows
    head.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), fur, [s * 0.05, -0.04, 0.1], [0, 0, s * 0.4], [1.3, 0.6, 0.7])); // moustache
  }
  // beard (squashed lathe)
  const bprof = [[0, -0.22], [0.06, -0.2], [0.11, -0.13], [0.13, -0.04], [0.12, 0.02], [0.0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
  head.add(mesh(new THREE.LatheGeometry(bprof, 20), fur, [0, -0.02, 0.035], null, [1, 1, 0.8]));
  // hat
  const hatCurve = new THREE.CatmullRomCurve3([V(0, 0.07, 0), V(0, 0.17, -0.01), V(0.02, 0.25, -0.06), V(0.08, 0.26, -0.14)]);
  const hatGeo = new THREE.TubeGeometry(hatCurve, 16, 0.1, 16, false);
  const hp = hatGeo.attributes.position;
  // taper the tube
  for (let i = 0; i < hp.count; i++) {
    const seg = Math.floor(i / 17) / 16;
    const pt = hatCurve.getPointAt(Math.min(seg, 1));
    const k = 1 - seg * 0.85;
    hp.setXYZ(i, pt.x + (hp.getX(i) - pt.x) * k, pt.y + (hp.getY(i) - pt.y) * k, pt.z + (hp.getZ(i) - pt.z) * k);
  }
  hatGeo.computeVertexNormals();
  head.add(mesh(hatGeo, red));
  head.add(mesh(new THREE.TorusGeometry(0.105, 0.03, 10, 24), fur, [0, 0.07, 0], [Math.PI / 2 + 0.1, 0, 0]));
  head.add(mesh(new THREE.SphereGeometry(0.04, 12, 10), fur, [0.085, 0.255, -0.15]));
  head.userData.moving = true;
  g.add(head);
  // left arm resting
  const armGeo = new THREE.CapsuleGeometry(0.06, 0.2, 6, 12);
  const la = new THREE.Group();
  la.position.set(-0.27, 0.68, 0);
  la.rotation.z = -0.35;
  la.add(mesh(armGeo, red, [0, -0.13, 0]));
  la.add(mesh(new THREE.TorusGeometry(0.06, 0.022, 8, 16), fur, [0, -0.25, 0], [Math.PI / 2, 0, 0]));
  la.add(mesh(new THREE.SphereGeometry(0.058, 12, 10), black, [0, -0.3, 0]));
  g.add(la);
  // right arm waving (pivot at shoulder)
  const ra = new THREE.Group();
  ra.position.set(0.25, 0.7, 0);
  const fore = new THREE.Group();
  ra.add(mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 12), red, [0, 0.08, 0]));
  fore.position.set(0, 0.17, 0);
  fore.add(mesh(new THREE.CapsuleGeometry(0.055, 0.1, 6, 12), red, [0, 0.07, 0]));
  fore.add(mesh(new THREE.TorusGeometry(0.058, 0.022, 8, 16), fur, [0, 0.15, 0], [Math.PI / 2, 0, 0]));
  fore.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), black, [0, 0.2, 0], null, [1, 1.15, 0.7]));
  ra.add(fore);
  ra.userData.moving = fore.userData.moving = true;
  g.add(ra);
  return { group: g, arm: ra, fore, head };
}

// ---------------------------------------------------------------------------
// Reindeer, faces +z, hooves at y = 0, ~0.6 tall before scaling
// ---------------------------------------------------------------------------
export function reindeer(seed = 1, rudolph = false) {
  const g = new THREE.Group();
  const fur = std(0x7a5232, 0.85);
  const light = std(0xd8c3a0, 0.9);
  const dark = std(0x2a1a10, 0.6);
  const antlerM = std(0xd9c9a8, 0.6);
  g.add(mesh(new THREE.CapsuleGeometry(0.11, 0.3, 8, 16), fur, [0, 0.38, 0], [Math.PI / 2, 0, 0]));
  g.add(mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 12), light, [0, 0.34, 0.02], [Math.PI / 2, 0, 0], [0.9, 1, 0.8])); // belly
  const legs = [];
  for (const [x, z] of [[-0.065, 0.17], [0.065, 0.17], [-0.065, -0.17], [0.065, -0.17]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.34, z);
    leg.add(mesh(new THREE.CapsuleGeometry(0.032, 0.26, 4, 8), fur, [0, -0.16, 0]));
    leg.add(mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.04, 8), dark, [0, -0.31, 0]));
    leg.userData.moving = true;
    g.add(leg);
    legs.push(leg);
  }
  // neck + head
  const neck = new THREE.Group();
  neck.position.set(0, 0.46, 0.2);
  neck.rotation.x = -0.55;
  neck.add(mesh(new THREE.CapsuleGeometry(0.06, 0.18, 6, 12), fur, [0, 0.1, 0]));
  const head = new THREE.Group();
  head.position.set(0, 0.22, 0.02);
  head.rotation.x = 0.9;
  head.add(mesh(new THREE.CapsuleGeometry(0.065, 0.1, 6, 12), fur, [0, 0, 0.04], [Math.PI / 2, 0, 0]));
  head.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), light, [0, -0.01, 0.13]));
  head.add(
    mesh(
      new THREE.SphereGeometry(0.03, 12, 10),
      rudolph ? new THREE.MeshStandardMaterial({ color: 0xff2010, emissive: 0xff1a00, emissiveIntensity: 2.5 }) : dark,
      [0, 0.0, 0.18]
    )
  );
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.014, 8, 8), dark, [s * 0.045, 0.04, 0.08]));
    head.add(mesh(new THREE.ConeGeometry(0.025, 0.08, 8), fur, [s * 0.07, 0.06, -0.02], [0, 0, -s * 1.2]));
    // antlers: branching tubes
    const main = new THREE.CatmullRomCurve3([V(s * 0.03, 0.05, -0.02), V(s * 0.08, 0.16, -0.05), V(s * 0.12, 0.26, -0.02), V(s * 0.1, 0.33, 0.04)]);
    head.add(mesh(new THREE.TubeGeometry(main, 12, 0.012, 6), antlerM));
    for (const [t, dir] of [[0.45, 1], [0.7, -1]]) {
      const p = main.getPointAt(t);
      const br = new THREE.CatmullRomCurve3([p, V(p.x + s * 0.05 * dir, p.y + 0.06, p.z + 0.04), V(p.x + s * 0.06 * dir, p.y + 0.1, p.z + 0.07)]);
      head.add(mesh(new THREE.TubeGeometry(br, 6, 0.008, 5), antlerM));
    }
  }
  neck.add(head);
  neck.userData.moving = head.userData.moving = true;
  g.add(neck);
  // tail
  g.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), light, [0, 0.45, -0.27]));
  // harness + bell
  const harness = std(0x9c1018, 0.4, 0.1);
  g.add(mesh(new THREE.TorusGeometry(0.115, 0.016, 6, 20), harness, [0, 0.39, 0.12], [0, 0, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), std(0xe8c050, 0.2, 1), [0, 0.27, 0.14]));
  return { group: g, legs, neck, head };
}

// ---------------------------------------------------------------------------
// Sleigh with curled runners and a sack of gifts. Faces +z.
// ---------------------------------------------------------------------------
export function sleigh() {
  const g = new THREE.Group();
  const red = std(0xa80f18, 0.35, 0.15, { clearcoat: 1 });
  const gold = std(0xe3b54a, 0.25, 1);
  const shape = new THREE.Shape();
  shape.moveTo(-0.32, 0.08);
  shape.lineTo(0.22, 0.08);
  shape.quadraticCurveTo(0.36, 0.08, 0.38, 0.22);
  shape.quadraticCurveTo(0.4, 0.34, 0.31, 0.36);
  shape.quadraticCurveTo(0.26, 0.3, 0.2, 0.24);
  shape.lineTo(-0.12, 0.24);
  shape.quadraticCurveTo(-0.22, 0.42, -0.36, 0.42);
  shape.quadraticCurveTo(-0.4, 0.26, -0.32, 0.08);
  const side = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 16 });
  for (const s of [-1, 1]) {
    const m = mesh(side, red, [s * 0.15 - 0.015, 0, 0], [0, Math.PI / 2, 0]);
    g.add(m);
  }
  // floor & seat
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.03, 0.62), red, [0, 0.09, -0.02]));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.16, 0.03), red, [0, 0.2, 0.2]));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.16), std(0x3a1a40, 0.9), [0, 0.13, -0.24])); // velvet seat
  // gold trim along the top edges
  for (const s of [-1, 1]) {
    const pts = shape.getPoints(40).map((p) => V(s * 0.17, p.y, p.x));
    const trim = new THREE.CatmullRomCurve3(pts.slice(14, 40));
    g.add(mesh(new THREE.TubeGeometry(trim, 40, 0.008, 5), gold));
    // runners
    const run = new THREE.CatmullRomCurve3([V(s * 0.13, 0.03, -0.36), V(s * 0.13, 0.0, -0.2), V(s * 0.13, 0.0, 0.3), V(s * 0.13, 0.04, 0.44), V(s * 0.13, 0.13, 0.46), V(s * 0.13, 0.14, 0.38)]);
    g.add(mesh(new THREE.TubeGeometry(run, 40, 0.012, 6), gold));
    for (const z of [-0.2, 0.0, 0.2]) g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), gold, [s * 0.13, 0.04, z]));
  }
  // sack of presents
  const sack = mesh(new THREE.SphereGeometry(0.13, 16, 12), std(0x6b4a2b, 0.95), [0, 0.25, -0.25], null, [1, 1.1, 0.9]);
  g.add(sack);
  const gg = gift(0.08, 0.07, 0.08, 0x1b6b3a);
  gg.position.set(0.06, 0.32, -0.15);
  gg.rotation.set(0.3, 0.5, 0.2);
  g.add(gg);
  const g2 = gift(0.07, 0.09, 0.06, 0x2253a8, 0xffffff);
  g2.position.set(-0.07, 0.33, -0.2);
  g2.rotation.set(-0.2, 0.2, -0.3);
  g.add(g2);
  return g;
}

// ---------------------------------------------------------------------------
// Stylized person (high-end animated-film proportions: big head, soft forms)
// opts: { h, skin, top, bottom, hair, hairStyle, shoes, child }
// ---------------------------------------------------------------------------
export function person(o) {
  const g = new THREE.Group();
  const s = o.h; // total height
  const skin = std(o.skin, 0.55);
  const top = std(o.top, 0.85, 0, { sheen: 1, sheenColor: new THREE.Color(o.top).multiplyScalar(1.4) });
  const bottom = std(o.bottom, 0.8);
  const hair = std(o.hair, 0.6);
  const shoes = std(o.shoes ?? 0x2a1c14, 0.5);
  const headR = s * (o.child ? 0.14 : 0.105);
  const legLen = s * (o.child ? 0.3 : 0.38);
  const torsoLen = s * (o.child ? 0.26 : 0.3);
  const legR = s * 0.045;
  for (const k of [-1, 1]) {
    g.add(mesh(new THREE.CapsuleGeometry(legR, legLen - legR * 2, 4, 10), bottom, [k * s * 0.055, legLen / 2 + s * 0.02, 0]));
    g.add(mesh(new THREE.CapsuleGeometry(legR * 1.05, legR * 1.2, 4, 8), shoes, [k * s * 0.055, s * 0.025, s * 0.025], [Math.PI / 2, 0, 0]));
  }
  const torsoW = s * (o.child ? 0.1 : 0.11);
  const torso = mesh(new THREE.CapsuleGeometry(torsoW, torsoLen - torsoW, 6, 14), top, [0, legLen + torsoLen / 2, 0], null, [1, 1, 0.75]);
  g.add(torso);
  if (o.dress) {
    const skirt = mesh(new THREE.CylinderGeometry(torsoW * 0.9, torsoW * 1.6, legLen * 0.75, 18, 1, true), top, [0, legLen * 0.68, 0]);
    skirt.material = top.clone();
    skirt.material.side = THREE.DoubleSide;
    g.add(skirt);
  }
  // arms (pivot at shoulders)
  const arms = [];
  for (const k of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(k * (torsoW + s * 0.03), legLen + torsoLen * 0.88, 0);
    a.rotation.z = k * 0.12;
    a.add(mesh(new THREE.CapsuleGeometry(s * 0.035, torsoLen * 0.75, 4, 10), top, [0, -torsoLen * 0.42, 0]));
    a.add(mesh(new THREE.SphereGeometry(s * 0.038, 10, 8), skin, [0, -torsoLen * 0.88, 0]));
    a.userData.moving = true;
    g.add(a);
    arms.push(a);
  }
  // head
  const head = new THREE.Group();
  head.position.set(0, legLen + torsoLen + headR * 0.95, 0);
  head.add(mesh(new THREE.SphereGeometry(headR, 24, 18), skin));
  head.add(mesh(new THREE.SphereGeometry(headR * 0.16, 10, 8), skin, [0, -headR * 0.1, headR * 0.98]));
  for (const k of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(headR * 0.13, 10, 8), std(0x1a120e, 0.2), [k * headR * 0.36, headR * 0.12, headR * 0.88]));
    head.add(mesh(new THREE.SphereGeometry(headR * 0.04, 6, 6), std(0xffffff, 0.1, 0, { emissive: 0xffffff, emissiveIntensity: 0.6 }), [k * headR * 0.33, headR * 0.17, headR * 0.99]));
    head.add(mesh(new THREE.SphereGeometry(headR * 0.18, 10, 8), skin, [k * headR * 0.98, 0, 0], null, [0.5, 1, 0.8]));
  }
  // smile
  head.add(mesh(new THREE.TorusGeometry(headR * 0.22, headR * 0.03, 6, 16, Math.PI * 0.8), std(0x8a3a32, 0.5), [0, -headR * 0.3, headR * 0.93], [0, 0, Math.PI * 1.1]));
  // hair
  // hair: a cap over the crown + a fuller back half, leaving the face clear
  head.add(mesh(new THREE.SphereGeometry(headR * 1.07, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.3), hair, [0, headR * 0.02, 0]));
  head.add(mesh(new THREE.SphereGeometry(headR * 1.08, 24, 16, Math.PI, Math.PI, 0, Math.PI * 0.62), hair, [0, 0, -headR * 0.04]));
  if (o.hairStyle === 'long') head.add(mesh(new THREE.CapsuleGeometry(headR * 0.85, headR * 1.1, 6, 14), hair, [0, -headR * 0.45, -headR * 0.35], null, [1.05, 1, 0.6]));
  if (o.hairStyle === 'pony') head.add(mesh(new THREE.CapsuleGeometry(headR * 0.28, headR * 0.9, 6, 10), hair, [0, -headR * 0.2, -headR * 1.1], [0.5, 0, 0]));
  if (o.santaHat) {
    head.add(mesh(new THREE.ConeGeometry(headR * 0.95, headR * 1.6, 16), std(0xb3121d, 0.7), [0, headR * 1.15, -headR * 0.15], [-0.4, 0, 0]));
    head.add(mesh(new THREE.TorusGeometry(headR * 0.9, headR * 0.18, 8, 20), std(0xfbf7f0, 0.95), [0, headR * 0.5, 0], [Math.PI / 2 - 0.3, 0, 0]));
  }
  head.userData.moving = true;
  g.add(head);
  return { group: g, arms, head, torso };
}

// ---------------------------------------------------------------------------
// Friendly golden dog, faces +z
// ---------------------------------------------------------------------------
export function dog() {
  const g = new THREE.Group();
  const fur = std(0xc98a3e, 0.85, 0, { sheen: 1, sheenColor: new THREE.Color(0xffd090) });
  const dark = std(0x1a120e, 0.3);
  g.add(mesh(new THREE.CapsuleGeometry(0.07, 0.17, 8, 14), fur, [0, 0.16, 0], [Math.PI / 2, 0, 0]));
  for (const [x, z] of [[-0.04, 0.09], [0.04, 0.09], [-0.04, -0.09], [0.04, -0.09]])
    g.add(mesh(new THREE.CapsuleGeometry(0.022, 0.1, 4, 8), fur, [x, 0.065, z]));
  const head = new THREE.Group();
  head.position.set(0, 0.26, 0.15);
  head.add(mesh(new THREE.SphereGeometry(0.065, 16, 12), fur));
  head.add(mesh(new THREE.CapsuleGeometry(0.035, 0.05, 6, 10), fur, [0, -0.02, 0.07], [Math.PI / 2, 0, 0]));
  head.add(mesh(new THREE.SphereGeometry(0.016, 8, 8), dark, [0, -0.005, 0.115]));
  for (const k of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.011, 8, 8), dark, [k * 0.028, 0.02, 0.055]));
    head.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), std(0xa86a2a, 0.9), [k * 0.06, -0.01, -0.005], [0, 0, k * 0.3], [0.35, 1, 0.75]));
  }
  // tongue
  head.add(mesh(new THREE.SphereGeometry(0.014, 8, 6), std(0xe06070, 0.4), [0, -0.05, 0.09], null, [1, 0.4, 1.3]));
  g.add(head);
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.16);
  tail.add(mesh(new THREE.CapsuleGeometry(0.018, 0.1, 4, 8), fur, [0, 0.05, -0.02], [-0.6, 0, 0]));
  head.userData.moving = tail.userData.moving = true;
  g.add(tail);
  return { group: g, head, tail };
}

// ---------------------------------------------------------------------------
// Candy-cane lamp post
// ---------------------------------------------------------------------------
export function candyLamp(h = 0.3) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 64, 256);
  x.fillStyle = '#c4101c';
  for (let i = -4; i < 20; i++) {
    x.beginPath();
    x.moveTo(0, i * 16);
    x.lineTo(64, i * 16 + 24);
    x.lineTo(64, i * 16 + 32);
    x.lineTo(0, i * 16 + 8);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  const m = std(0xffffff, 0.3, 0, { map: t, clearcoat: 1 });
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, h, 10), m, [0, h / 2, 0]));
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc060, emissiveIntensity: 4 });
  g.add(mesh(new THREE.SphereGeometry(0.028, 12, 10), lampMat, [0, h + 0.02, 0]));
  g.add(mesh(new THREE.ConeGeometry(0.035, 0.03, 12), std(0x1a1a1a, 0.4, 0.8), [0, h + 0.055, 0]));
  return g;
}
