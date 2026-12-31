import * as THREE from 'three';
import { mulberry32, std } from '../util.js';
import { FLOOR_Y } from '../globe.js';
import { christmasTree, gift, person, dog } from '../figures.js';
import { woodTexture, wallpaperTexture, brickTexture, rugTexture } from '../textures.js';
import { flameMaterial } from './common.js';

// Scene 4: a family of four and their dog around the Christmas tree, a fire
// crackling in the hearth, the whole room wrapped in warm wallpaper.

export function buildLivingRoom() {
  const group = new THREE.Group();
  const r = mulberry32(404);

  // walls: back-side dome with wallpaper (the floor sits at v ~ 0.36)
  const wp = wallpaperTexture();
  wp.wrapS = THREE.RepeatWrapping;
  wp.repeat.set(3, 1 / 0.64);
  wp.offset.set(0, -0.36 / 0.64);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.965, 64, 32), std(0xffffff, 0.85, 0, { map: wp, side: THREE.BackSide }));
  dome.receiveShadow = true;
  group.add(dome);

  // floor: wood boards + round rug
  const fw = woodTexture({ size: 256, planks: 8, hue: 26, sat: 50, light: 34, seed: 21 });
  fw.map.wrapS = fw.map.wrapT = THREE.RepeatWrapping;
  fw.map.repeat.set(2, 2);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.93, 96), std(0xffffff, 0.45, 0, { map: fw.map, bumpMap: fw.bump, bumpScale: 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y + 0.002;
  floor.receiveShadow = true;
  group.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.38, 64), std(0xffffff, 0.95, 0, { map: rugTexture() }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.0, FLOOR_Y + 0.005, 0.08);
  rug.receiveShadow = true;
  group.add(rug);

  // fireplace (back left)
  const fp = new THREE.Group();
  fp.position.set(-0.32, FLOOR_Y, -0.5);
  fp.rotation.y = 0.45;
  const brick = brickTexture();
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(1.5, 1.2);
  const bm = std(0xffffff, 0.85, 0, { map: brick });
  const add = (geo, mat, x, y, z) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    fp.add(o);
    return o;
  };
  add(new THREE.BoxGeometry(0.1, 0.3, 0.12), bm, -0.15, 0.15, 0);
  add(new THREE.BoxGeometry(0.1, 0.3, 0.12), bm, 0.15, 0.15, 0);
  add(new THREE.BoxGeometry(0.4, 0.1, 0.12), bm, 0, 0.25, 0);
  add(new THREE.BoxGeometry(0.2, 0.2, 0.08), std(0x0a0605, 1), 0, 0.1, -0.02);
  add(new THREE.BoxGeometry(0.46, 0.025, 0.16), std(0x4a2a16, 0.5, 0, { clearcoat: 0.6 }), 0, 0.31, 0.01);
  add(new THREE.BoxGeometry(0.3, 0.45, 0.08), bm, 0, 0.53, -0.03);
  // logs
  for (const [x, rz] of [[-0.03, 0.2], [0.03, -0.2]]) {
    const log = add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8), std(0x3a2414, 0.9), x, 0.025, 0.02);
    log.rotation.set(0, 0.3, Math.PI / 2 + rz);
  }
  const fire = flameMaterial();
  for (const [x, s] of [[-0.035, 0.9], [0, 1.2], [0.035, 0.85]]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.06 * s, 0.13 * s), fire);
    f.position.set(x, 0.07 * s, 0.03);
    f.userData.noDissolve = true;
    fp.add(f);
  }
  // stockings + garland on the mantel
  [0xb3121d, 0x1d5e3a, 0xb3121d, 0x1d5e3a].forEach((c, i) => {
    const st = new THREE.Group();
    st.position.set(-0.15 + i * 0.1, 0.29, 0.085);
    const sm = std(c, 0.9);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.04, 4, 8), sm);
    leg.position.y = -0.03;
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.02, 4, 8), sm);
    foot.rotation.z = Math.PI / 2;
    foot.position.set(0.012, -0.058, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.015, 10), std(0xf6f2ea, 1));
    st.add(leg, foot, cuff);
    fp.add(st);
  });
  for (let k = 0; k < 40; k++) {
    const n = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.03, 4), std(0x1b4a2a, 0.85));
    n.position.set(-0.22 + (k / 40) * 0.44, 0.32 + (r() - 0.5) * 0.01, 0.07 + (r() - 0.5) * 0.02);
    n.rotation.set(r() * 3, r() * 3, r() * 3);
    fp.add(n);
  }
  for (let k = 0; k < 9; k++) {
    const c = [0xffb347, 0xff3b30, 0x34c3ff][k % 3];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 5), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 5 }));
    b.position.set(-0.2 + k * 0.05, 0.322, 0.085);
    fp.add(b);
  }
  // clock / picture frame above
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.1), std(0x2a3a5a, 0.5, 0, { emissive: 0x101830, emissiveIntensity: 1 }));
  pic.position.set(0, 0.47, 0.013);
  fp.add(pic);
  const picFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.008), std(0xc8a040, 0.3, 0.9));
  picFrame.position.set(0, 0.47, 0.006);
  fp.add(picFrame);
  group.add(fp);

  // the tree (back right) with presents
  const tree = christmasTree(0.6, 33);
  tree.position.set(0.36, FLOOR_Y, -0.38);
  group.add(tree);
  const twinkles = [];
  tree.traverse((o) => o.userData.twinkle !== undefined && twinkles.push(o));
  const presents = [
    [0.22, -0.22, 0.06, 0.05, 0.05, 0xb3121d, 0xe7c25c],
    [0.32, -0.16, 0.05, 0.04, 0.05, 0x1d5e3a, 0xffffff],
    [0.45, -0.18, 0.07, 0.06, 0.06, 0x2753b0, 0xe7c25c],
    [0.15, -0.3, 0.04, 0.07, 0.04, 0xe8dcc0, 0xb3121d],
    [0.52, -0.3, 0.05, 0.03, 0.07, 0x7a1a52, 0xe7c25c],
  ];
  for (const [x, z, w, h, d, c, rb] of presents) {
    const g = gift(w, h, d, c, rb);
    g.position.set(x, FLOOR_Y, z);
    g.rotation.y = r() * 2;
    group.add(g);
  }

  // armchair (left) where Dad sits... the family stands for the photo instead
  const chair = new THREE.Group();
  chair.position.set(-0.55, FLOOR_Y, 0.1);
  chair.rotation.y = 1.0;
  const fab = std(0x2a4a3a, 0.9, 0, { sheen: 1, sheenColor: new THREE.Color(0x6a9a7a) });
  const cadd = (w, h, d, x, y, z) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fab);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    chair.add(o);
  };
  cadd(0.22, 0.07, 0.2, 0, 0.06, 0);
  cadd(0.22, 0.18, 0.05, 0, 0.15, -0.09);
  cadd(0.04, 0.1, 0.2, -0.11, 0.1, 0);
  cadd(0.04, 0.1, 0.2, 0.11, 0.1, 0);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.16), std(0xb3121d, 0.95));
  blanket.position.set(0.03, 0.1, 0.01);
  blanket.rotation.z = 0.1;
  chair.add(blanket);
  group.add(chair);

  // the family
  const dad = person({ h: 0.36, skin: 0xe8b090, top: 0x8a1c22, bottom: 0x2a2f45, hair: 0x3a2618, shoes: 0x2a1a10 });
  dad.group.position.set(-0.1, FLOOR_Y + 0.005, -0.05);
  dad.group.rotation.y = 0.25;
  const mom = person({ h: 0.34, skin: 0xf0c0a0, top: 0x1d5e3a, bottom: 0x1d5e3a, hair: 0x7a3a1a, hairStyle: 'long', dress: true, shoes: 0x5a1a1a });
  mom.group.position.set(0.05, FLOOR_Y + 0.005, -0.08);
  mom.group.rotation.y = -0.15;
  const girl = person({ h: 0.2, skin: 0xf0c0a0, top: 0xe8dcc8, bottom: 0xb3121d, hair: 0xc08040, hairStyle: 'pony', child: true, dress: true, santaHat: true });
  girl.group.position.set(0.2, FLOOR_Y + 0.005, -0.06);
  girl.group.rotation.y = -0.7;
  const boy = person({ h: 0.17, skin: 0xe8b090, top: 0x2753b0, bottom: 0x3a3a48, hair: 0x2a1a10, child: true });
  boy.group.position.set(-0.03, FLOOR_Y + 0.005, 0.12);
  boy.group.rotation.y = 0.0;
  for (const p of [dad, mom, girl, boy]) {
    p.group.userData.dynamic = true;
    group.add(p.group);
  }
  // poses
  dad.arms[1].rotation.z = 0.7; // arm around mom
  dad.arms[1].rotation.x = -0.2;
  mom.arms[0].rotation.z = -0.5;
  mom.arms[0].rotation.x = -0.3;
  boy.arms[0].rotation.x = -1.2; // holding up a present
  boy.arms[1].rotation.x = -1.2;
  const boyGift = gift(0.04, 0.035, 0.04, 0xb3121d, 0xe7c25c);
  boyGift.position.set(0, 0.13, 0.065);
  boy.group.add(boyGift);

  const pup = dog();
  pup.group.userData.dynamic = true;
  pup.group.scale.setScalar(0.55);
  pup.group.position.set(0.17, FLOOR_Y + 0.005, 0.22);
  pup.group.rotation.y = -2.4;
  group.add(pup.group);

  // warm light from the fire, living inside the globe
  const fireLight = new THREE.PointLight(0xff8a3a, 0, 1.6, 1.5);
  fireLight.position.set(-0.28, FLOOR_Y + 0.12, -0.38);
  group.add(fireLight);
  const treeLight = new THREE.PointLight(0xffc070, 0, 1.2, 1.5);
  treeLight.position.set(0.3, FLOOR_Y + 0.3, -0.25);
  group.add(treeLight);

  group.traverse((o) => o.isMesh && !o.material.isShaderMaterial && (o.castShadow = o.receiveShadow = true));

  function update(t, vis) {
    fire.uniforms.uTime.value = t;
    fire.uniforms.uFade.value = vis;
    fireLight.intensity = vis * (1.6 + 0.4 * Math.sin(t * 9) + 0.25 * Math.sin(t * 23));
    treeLight.intensity = vis * 0.6;
    const k = Math.PI * 2;
    girl.group.position.y = FLOOR_Y + 0.005 + Math.max(0, Math.sin(t * k * 0.75)) * 0.025; // little hops of excitement
    girl.arms[0].rotation.z = -2.4 + Math.sin(t * k * 0.75) * 0.3;
    girl.arms[1].rotation.z = 2.4 - Math.sin(t * k * 0.75) * 0.3;
    boy.head.rotation.y = Math.sin(t * k * 0.2) * 0.3;
    dad.head.rotation.y = 0.25 + Math.sin(t * k * 0.1) * 0.15;
    mom.head.rotation.z = Math.sin(t * k * 0.15) * 0.08;
    mom.head.rotation.y = -0.3;
    pup.tail.rotation.y = Math.sin(t * k * 2) * 0.7;
    pup.head.rotation.z = Math.sin(t * k * 0.3) * 0.15;
    twinkles.forEach((o) => {
      const m = o.material;
      m.userData.base ??= m.emissiveIntensity;
      m.emissiveIntensity = m.userData.base * (0.6 + 0.4 * Math.sin(t * 2 + o.userData.twinkle * 3));
    });
  }
  return { group, update, domes: [] };
}
