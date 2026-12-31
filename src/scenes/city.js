import * as THREE from 'three';
import { mulberry32, std } from '../util.js';
import { FLOOR_Y } from '../globe.js';
import { sleigh, reindeer, santa, christmasTree } from '../figures.js';
import { facadeTexture, glowTexture } from '../textures.js';
import { skyDome } from './common.js';

// Scene 3: Santa's sleigh sweeping over a big city at night, every window,
// street and car glowing, with a giant Christmas tree in the central plaza.

const SPACING = 0.019; // window pitch in globe units

function scaleBoxUV(geo, w, h, d, tileW, tileH, ou, ov) {
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z (4 verts each)
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [a, b] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * (a / tileW) + ou + f * 0.37, uv.getY(i) * (b / tileH) + ov);
    }
  }
}

export function buildCity() {
  const group = new THREE.Group();
  const dome = skyDome({ top: 0x01030c, mid: 0x0a1434, bottom: 0x2a2140, stars: 1, glow: 0x6a3a1a });
  group.add(dome);
  const r = mulberry32(88);

  // moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6dd).multiplyScalar(2.2) }));
  moon.position.set(-0.38, 0.62, -0.55);
  group.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x8090c0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(0.4);
  halo.position.copy(moon.position);
  group.add(halo);

  // ground: dark streets with a faint warm wash
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.93, 96), std(0x1a1b22, 0.7, 0.1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = FLOOR_Y + 0.002;
  ground.receiveShadow = true;
  group.add(ground);

  // facade materials
  const facades = [];
  for (let k = 0; k < 5; k++) {
    const f = facadeTexture({ seed: 10 + k, cols: 6, rows: 14, hue: [220, 30, 200, 260, 15][k], lit: 0.32 + k * 0.05 });
    for (const t of [f.map, f.emissive]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    facades.push(
      new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 3.2, roughness: 0.35, metalness: 0.5 })
    );
  }
  const roofMat = std(0xdfe6f2, 0.6);

  // blocks on a grid, tallest at the centre (downtown skyline)
  const blk = 0.16, street = 0.045;
  const pitch = blk + street;
  const buildings = [];
  const plaza = { x: 0, z: 0.18 };
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      const cx = gx * pitch, cz = gz * pitch;
      if (Math.hypot(cx, cz) > 0.82) continue;
      if (Math.abs(cx - plaza.x) < 0.1 && Math.abs(cz - plaza.z) < 0.1) continue; // plaza
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const w = blk / n - 0.008;
        const x = cx - blk / 2 + (k + 0.5) * (blk / n);
        const d = blk * (0.55 + r() * 0.4);
        const dist = Math.hypot(x, cz + 0.15);
        let h = 0.04 + Math.pow(r(), 2.2) * 0.22 + Math.max(0, 1 - dist / 0.55) * (0.08 + r() * 0.22);
        if (Math.hypot(x, cz + 0.6) < 0.25) h *= 0.6;
        if (Math.hypot(x, cz) + h > 1.05) h = Math.max(0.04, 1.0 - Math.hypot(x, cz) - 0.05); // stay inside glass
        if (FLOOR_Y + h > Math.sqrt(Math.max(0, 0.9 - x * x - cz * cz)) - 0.05) h = Math.sqrt(Math.max(0, 0.9 - x * x - cz * cz)) - 0.05 - FLOOR_Y;
        buildings.push({ x, z: cz + (r() - 0.5) * 0.02, w, d, h, mat: facades[Math.floor(r() * facades.length)] });
      }
    }
  }
  for (const b of buildings) {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    scaleBoxUV(geo, b.w, b.h, b.d, SPACING * 6, SPACING * 14, Math.floor(r() * 6) / 6, Math.floor(r() * 14) / 14);
    const m = new THREE.Mesh(geo, b.mat);
    m.position.set(b.x, FLOOR_Y + b.h / 2, b.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.002, 0.006, b.d + 0.002), roofMat);
    cap.position.set(b.x, FLOOR_Y + b.h + 0.002, b.z);
    group.add(cap);
    // snow cap + a red aviation light on the tall ones
    if (b.h > 0.3) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(6) }));
      beacon.position.set(b.x, FLOOR_Y + b.h + 0.012, b.z);
      beacon.userData.beacon = r() * 6;
      beacon.userData.keep = true;
      group.add(beacon);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.02, 4), std(0x888888, 0.4, 0.8));
      ant.position.set(b.x, FLOOR_Y + b.h + 0.004, b.z);
      group.add(ant);
    }
  }

  // landmark spire tower
  {
    const tw = new THREE.Group();
    tw.position.set(-0.11, FLOOR_Y, -0.2);
    const mat = facades[2];
    let y = 0;
    for (const [w, h] of [[0.12, 0.28], [0.09, 0.12], [0.065, 0.08], [0.045, 0.05]]) {
      const geo = new THREE.BoxGeometry(w, h, w);
      scaleBoxUV(geo, w, h, w, SPACING * 6, SPACING * 14, 0, 0);
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y + h / 2;
      m.castShadow = true;
      tw.add(m);
      y += h;
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0xbfd4ff, emissiveIntensity: 2.5, metalness: 0.8, roughness: 0.2 }));
    spire.position.y = y + 0.05;
    tw.add(spire);
    group.add(tw);
  }

  // plaza with a giant tree
  const plazaTree = christmasTree(0.22, 9);
  plazaTree.position.set(plaza.x, FLOOR_Y, plaza.z);
  group.add(plazaTree);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(0.075, 40), new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, roughness: 0.05, clearcoat: 1 }));
  ice.rotation.x = -Math.PI / 2;
  ice.position.set(plaza.x, FLOOR_Y + 0.004, plaza.z);
  group.add(ice);

  // street lights (instanced) and car head/tail lights (instanced, animated)
  const streetPts = [];
  for (let k = -4; k <= 4; k++) {
    const s = k * pitch + pitch / 2;
    for (let u = -0.85; u <= 0.85; u += 0.035) {
      for (const [x, z] of [[s - street * 0.4, u], [u, s - street * 0.4]]) if (Math.hypot(x, z) < 0.86) streetPts.push([x, z]);
    }
  }
  const lampGeo = new THREE.SphereGeometry(0.0035, 6, 4);
  const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc27a).multiplyScalar(5) }), streetPts.length);
  const m4 = new THREE.Matrix4();
  streetPts.forEach(([x, z], i) => {
    m4.makeTranslation(x, FLOOR_Y + 0.008, z);
    lamps.setMatrixAt(i, m4);
  });
  group.add(lamps);

  // streets glow: emissive strips along the avenues
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a40).multiplyScalar(0.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let k = -4; k <= 4; k++) {
    const s = k * pitch + pitch / 2;
    const len = 2 * Math.sqrt(Math.max(0, 0.86 * 0.86 - s * s));
    if (len <= 0) continue;
    for (const rot of [0, Math.PI / 2]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(street * 0.7, len), stripMat);
      strip.rotation.set(-Math.PI / 2, 0, rot);
      strip.position.set(rot ? 0 : s, FLOOR_Y + 0.004, rot ? s : 0);
      group.add(strip);
    }
  }

  const CARS = 140;
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.003, 0.004), new THREE.MeshBasicMaterial({ color: 0xffffff }), CARS);
  const carData = [];
  for (let i = 0; i < CARS; i++) {
    const lane = Math.floor(r() * 9) - 4;
    carData.push({ s: lane * pitch + pitch / 2, horiz: r() < 0.5, off: r(), dir: r() < 0.5 ? 1 : -1, speed: 1 + Math.floor(r() * 2) });
    cars.setColorAt(i, carData[i].dir > 0 ? new THREE.Color(5, 4.2, 3) : new THREE.Color(5, 0.4, 0.2));
  }
  group.add(cars);

  // warm light-pollution haze hugging the skyline
  const haze = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 48, 24, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.3),
    new THREE.ShaderMaterial({
      uniforms: { uDissolve: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
      fragmentShader: `uniform float uDissolve; varying vec3 vP; void main(){ float h = smoothstep(0.45, -0.4, vP.y); gl_FragColor = vec4(vec3(1.0,0.55,0.25) * h * 0.18 * (1.0 - uDissolve), 1.0); }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  group.add(haze);

  // Santa's flying team
  const flight = new THREE.Group();
  flight.userData.dynamic = true;
  const sl = sleigh();
  flight.add(sl);
  const sa = santa();
  sa.group.scale.setScalar(0.42);
  sa.group.position.set(0, 0.08, -0.12);
  sa.arm.rotation.z = -0.4;
  flight.add(sa.group);
  const deer = [];
  for (let i = 0; i < 2; i++)
    for (const side of [-1, 1]) {
      const d = reindeer(i * 2 + side + 5, i === 1 && side === 1);
      d.group.scale.setScalar(0.75);
      d.group.position.set(side * 0.11, 0.06, 0.62 + i * 0.42);
      flight.add(d.group);
      deer.push(d);
    }
  flight.scale.setScalar(0.22);
  group.add(flight);

  // magic sparkle trail (analytic, follows the path behind the sleigh)
  const TRAIL = 260;
  const tg = new THREE.BufferGeometry();
  const tp = new Float32Array(TRAIL * 3);
  const tseed = new Float32Array(TRAIL);
  for (let i = 0; i < TRAIL; i++) tseed[i] = r();
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
  tg.setAttribute('aSeed', new THREE.BufferAttribute(tseed, 1));
  const trailMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 800 }, uTime: { value: 0 }, uFade: { value: 1 } },
    vertexShader: `attribute float aSeed; uniform float uScale, uTime; varying float vA; varying float vS;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        float age = float(gl_VertexID) / ${TRAIL}.0; vA = (1.0 - age); vS = aSeed;
        gl_PointSize = (0.004 + 0.01 * pow(aSeed, 3.0)) * (1.0 - age * 0.6) * uScale / -mv.z; }`,
    fragmentShader: `uniform float uTime, uFade; varying float vA; varying float vS;
      void main(){ vec2 c = gl_PointCoord*2.0-1.0; float d = dot(c,c); if(d>1.0) discard;
        float tw = 0.5 + 0.5 * sin(uTime * 20.0 + vS * 50.0);
        vec3 col = mix(vec3(1.0,0.8,0.4), vec3(0.8,0.9,1.0), vS) * 4.0;
        gl_FragColor = vec4(col * (1.0-d) * vA * tw * uFade, 1.0); }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trail = new THREE.Points(tg, trailMat);
  trail.frustumCulled = false;
  trail.userData.noDissolve = true;
  group.add(trail);

  const MID = 12.5; // loop time at which this scene is centred
  const OMEGA = (Math.PI * 2 * 2) / 20; // 2 laps per 20 s loop
  const PATH_R = 0.5;
  const pathAt = (t) => {
    const a = Math.PI / 2 + OMEGA * (t - MID) * -1; // flies right-to-left across the front
    const y = 0.32 + Math.sin(a * 2) * 0.06;
    return new THREE.Vector3(Math.cos(a) * PATH_R, y, Math.sin(a) * PATH_R);
  };

  function update(t, vis) {
    dome.material.uniforms.uTime.value = t;
    trailMat.uniforms.uTime.value = t;
    trailMat.uniforms.uFade.value = vis;
    const p = pathAt(t);
    const p2 = pathAt(t + 0.05);
    flight.position.copy(p);
    const dx = p2.x - p.x, dy = p2.y - p.y, dz = p2.z - p.z;
    flight.rotation.order = 'YXZ';
    flight.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0.35); // bank into the turn
    // trail positions with slight scatter and drift down
    for (let i = 0; i < TRAIL; i++) {
      const age = i / TRAIL;
      const q = pathAt(t - 0.08 - age * 2.2);
      const sd = tseed[i];
      tp[i * 3] = q.x + Math.sin(sd * 90) * 0.02 * age;
      tp[i * 3 + 1] = q.y - 0.02 - age * 0.08 + Math.cos(sd * 70) * 0.015 * age;
      tp[i * 3 + 2] = q.z + Math.cos(sd * 50) * 0.02 * age;
    }
    tg.attributes.position.needsUpdate = true;
    // galloping legs
    deer.forEach((d, i) => {
      const ph = t * Math.PI * 2 * 1.5 + i * 0.8;
      d.legs.forEach((l, k) => (l.rotation.x = Math.sin(ph + (k < 2 ? 0 : Math.PI)) * 0.7));
      d.neck.rotation.x = -0.9 + Math.sin(ph) * 0.08;
    });
    sa.arm.rotation.z = -0.5 + Math.sin(t * Math.PI * 2 * 0.5) * 0.3;
    // cars
    carData.forEach((c, i) => {
      const half = Math.sqrt(Math.max(0.01, 0.86 * 0.86 - c.s * c.s));
      const u = (((c.off + (c.dir * c.speed * t) / 20) % 1) + 1) % 1;
      const along = -half + u * 2 * half;
      const lateral = c.s + (c.dir > 0 ? -0.006 : 0.006);
      if (c.horiz) m4.makeTranslation(along, FLOOR_Y + 0.004, lateral);
      else m4.makeTranslation(lateral, FLOOR_Y + 0.004, along);
      cars.setMatrixAt(i, m4);
    });
    cars.instanceMatrix.needsUpdate = true;
    // aviation beacons blink
    group.children.forEach((o) => {
      if (o.userData.beacon !== undefined) o.visible = Math.sin(t * 4 + o.userData.beacon) > 0.2;
    });
  }
  return { group, update, domes: [dome], trailMat };
}
