import * as THREE from 'three';
import { mulberry32, fbm2, valueNoise2 } from './util.js';

// Every texture in the project is painted here on a canvas: no image files.

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Wood planks with grain, knots and per-plank tint. Returns { map, bump }.
export function woodTexture({ size = 1024, planks = 6, hue = 26, sat = 45, light = 30, seed = 1, vertical = false, gap = 3 } = {}) {
  const r = mulberry32(seed);
  const [c, g] = canvas(size);
  const [bc, bg] = canvas(size);
  const img = g.createImageData(size, size);
  const bimg = bg.createImageData(size, size);
  const ph = size / planks;
  const plankTint = Array.from({ length: planks }, () => [r() * 8 - 4, r() * 10 - 5, r() * 1000]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = vertical ? y : x;
      const v = vertical ? x : y;
      const pi = Math.floor(v / ph);
      const [dh, dl, off] = plankTint[pi];
      const local = v - pi * ph;
      const warp = fbm2(u * 0.004 + off, v * 0.02, 3, seed) * 18;
      const grain = Math.sin((local + warp) * 0.55 + fbm2(u * 0.01 + off, v * 0.05, 3, seed + 5) * 9);
      const fine = valueNoise2(u * 0.6, v * 0.08 + off, seed + 9);
      let l = light + dl + grain * 3.2 + (fine - 0.5) * 5;
      // knots
      const kn = fbm2(u * 0.012 + off, v * 0.03, 2, seed + 3);
      if (kn > 0.7) l -= (kn - 0.7) * 40;
      const edge = local < gap || local > ph - gap ? 1 : 0;
      if (edge) l *= 0.35;
      const col = new THREE.Color().setHSL((hue + dh) / 360, sat / 100, Math.max(0.02, l / 100));
      const i = (y * size + x) * 4;
      img.data[i] = col.r * 255;
      img.data[i + 1] = col.g * 255;
      img.data[i + 2] = col.b * 255;
      img.data[i + 3] = 255;
      const b = edge ? 0 : 140 + grain * 30 + fine * 40;
      bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = b;
      bimg.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  bg.putImageData(bimg, 0, 0);
  return { map: tex(c), bump: tex(bc, { srgb: false }) };
}

// Red / green / gold tartan tablecloth
export function plaidTexture(size = 512) {
  const [c, g] = canvas(size);
  g.fillStyle = '#7a0f14';
  g.fillRect(0, 0, size, size);
  const bands = [
    [0, 90, 'rgba(10,60,30,0.85)'],
    [150, 26, 'rgba(10,60,30,0.75)'],
    [220, 8, 'rgba(235,190,90,0.8)'],
    [300, 60, 'rgba(20,10,10,0.55)'],
    [400, 10, 'rgba(250,240,220,0.6)'],
  ];
  for (const [p, w, col] of bands) {
    g.fillStyle = col;
    g.fillRect(p, 0, w, size);
    g.fillRect(0, p, size, w);
  }
  // woven twill diagonals
  g.globalAlpha = 0.12;
  g.strokeStyle = '#000';
  for (let i = -size; i < size * 2; i += 4) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + size, size);
    g.stroke();
  }
  g.globalAlpha = 1;
  return tex(c, { repeat: [3, 3] });
}

// Generic noise texture (grayscale) for bump/roughness variation
export function noiseTexture(size = 256, scale = 0.05, seed = 3, repeat = [1, 1]) {
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // tileable by sampling a torus-ish wrap
      const n = fbm2(x * scale, y * scale, 4, seed);
      const v = n * 255;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat });
}

// Building facade: windows lit warm / cool / dark. Returns { map, emissive }.
export function facadeTexture({ seed = 1, cols = 6, rows = 14, hue = 220, lit = 0.6, w = 256, h = 512 } = {}) {
  const r = mulberry32(seed);
  const [c, g] = canvas(w, h);
  const [ec, eg] = canvas(w, h);
  g.fillStyle = hsl(hue, 14, 7 + r() * 5);
  g.fillRect(0, 0, w, h);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, w, h);
  const cw = w / cols, rh = h / rows;
  for (let j = 0; j < rows; j++) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, j * rh, w, rh * 0.12);
    for (let i = 0; i < cols; i++) {
      const x = i * cw + cw * 0.18, y = j * rh + rh * 0.25;
      const ww = cw * 0.64, wh = rh * 0.55;
      const on = r() < lit * (j % 5 === 0 ? 0.3 : 1);
      g.fillStyle = '#0b0f18';
      g.fillRect(x, y, ww, wh);
      if (on) {
        const warm = r() < 0.78;
        const col = warm ? hsl(28 + r() * 18, 85, 28 + r() * 30) : hsl(200 + r() * 30, 55, 35 + r() * 25);
        eg.fillStyle = col;
        eg.fillRect(x, y, ww, wh);
        // curtain / interior variation
        eg.fillStyle = 'rgba(0,0,0,' + (r() * 0.5).toFixed(2) + ')';
        eg.fillRect(x + ww * r() * 0.5, y, ww * 0.4, wh);
        g.fillStyle = '#1a140c';
        g.fillRect(x, y, ww, wh);
      }
    }
  }
  return { map: tex(c), emissive: tex(ec) };
}

// Night sky with stars for a back-side dome
export function starSkyTexture(size = 1024, seed = 7) {
  const r = mulberry32(seed);
  const [c, g] = canvas(size, size / 2);
  const grd = g.createLinearGradient(0, 0, 0, size / 2);
  grd.addColorStop(0, '#02040c');
  grd.addColorStop(0.45, '#071030');
  grd.addColorStop(0.62, '#172a5a');
  grd.addColorStop(0.75, '#3b3352');
  grd.addColorStop(1, '#0a0a14');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size / 2);
  for (let i = 0; i < 1400; i++) {
    const x = r() * size, y = r() * size * 0.34;
    const b = r();
    g.fillStyle = `rgba(255,${230 + r() * 25},${200 + r() * 55},${0.35 + b * 0.65})`;
    const s = b > 0.97 ? 2.2 : b > 0.85 ? 1.4 : 0.8;
    g.fillRect(x, y, s, s);
  }
  return tex(c);
}

// Cozy living-room wallpaper: deep red with cream damask dots + wainscot
export function wallpaperTexture(size = 512) {
  const [c, g] = canvas(size * 2, size);
  const W = size * 2, H = size;
  g.fillStyle = '#5a1418';
  g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 32) {
    g.fillStyle = 'rgba(255,220,170,0.06)';
    g.fillRect(x, 0, 14, H);
  }
  for (let y = 18; y < H * 0.62; y += 40)
    for (let x = ((y / 40) % 2) * 20; x < W; x += 40) {
      g.fillStyle = 'rgba(240,200,140,0.22)';
      g.beginPath();
      g.ellipse(x, y, 5, 8, 0, 0, Math.PI * 2);
      g.fill();
    }
  // wainscot
  g.fillStyle = '#3a2416';
  g.fillRect(0, H * 0.62, W, H * 0.38);
  g.fillStyle = '#5b3a22';
  g.fillRect(0, H * 0.62, W, 10);
  for (let x = 0; x < W; x += 64) {
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 3;
    g.strokeRect(x + 8, H * 0.67, 48, H * 0.25);
  }
  return tex(c);
}

export function brickTexture(size = 256) {
  const r = mulberry32(42);
  const [c, g] = canvas(size);
  g.fillStyle = '#5c4c44';
  g.fillRect(0, 0, size, size);
  const bh = size / 8, bw = size / 4;
  for (let j = 0; j < 8; j++)
    for (let i = -1; i < 5; i++) {
      const x = i * bw + (j % 2 ? bw / 2 : 0);
      g.fillStyle = hsl(10 + r() * 14, 40 + r() * 20, 26 + r() * 14);
      g.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
    }
  return tex(c, { repeat: [1, 1] });
}

export function rugTexture(size = 512) {
  const [c, g] = canvas(size);
  const cx = size / 2;
  const rings = ['#6b1a1a', '#c49a4a', '#18402c', '#7a1d1d', '#e8d8b0', '#7a1d1d', '#1d4a33', '#8a2222'];
  for (let i = 0; i < rings.length; i++) {
    g.fillStyle = rings[i];
    g.beginPath();
    g.arc(cx, cx, cx * (1 - i / rings.length), 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(240,210,150,0.6)';
  g.lineWidth = 3;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * cx * 0.3, cx + Math.sin(a) * cx * 0.3);
    g.lineTo(cx + Math.cos(a) * cx * 0.62, cx + Math.sin(a) * cx * 0.62);
    g.stroke();
  }
  return tex(c);
}

// Soft round sprite (for snow, glows, bokeh)
export function glowTexture(size = 128, inner = 0.0) {
  const [c, g] = canvas(size);
  const grd = g.createRadialGradient(size / 2, size / 2, size * inner * 0.5, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return tex(c, { srgb: false });
}

// Night-time view through the workshop window: snowy hills under the moon
export function windowViewTexture(w = 512, h = 512) {
  const r = mulberry32(99);
  const [c, g] = canvas(w, h);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#060b1e');
  grd.addColorStop(0.6, '#1c2c55');
  grd.addColorStop(1, '#4a5b86');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(255,255,240,${r() * 0.8})`;
    g.fillRect(r() * w, r() * h * 0.55, 1.5, 1.5);
  }
  // moon
  const mg = g.createRadialGradient(w * 0.72, h * 0.22, 4, w * 0.72, h * 0.22, 70);
  mg.addColorStop(0, 'rgba(255,250,230,1)');
  mg.addColorStop(0.25, 'rgba(255,250,230,0.95)');
  mg.addColorStop(0.3, 'rgba(200,210,255,0.25)');
  mg.addColorStop(1, 'rgba(200,210,255,0)');
  g.fillStyle = mg;
  g.fillRect(0, 0, w, h);
  // hills
  for (let k = 0; k < 3; k++) {
    g.fillStyle = ['#8796bb', '#a9b6d4', '#d4dcef'][k];
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.6 + k * 0.1) - fbm2(x * 0.01, k * 3, 3, 5) * 90);
    g.lineTo(w, h);
    g.fill();
    // little pines
    g.fillStyle = ['#2a3a55', '#22314a', '#1a2840'][k];
    for (let t = 0; t < 10; t++) {
      const x = r() * w;
      const y = h * (0.6 + k * 0.1) - fbm2(x * 0.01, k * 3, 3, 5) * 90 + 4;
      const s = 10 + k * 8 + r() * 8;
      g.beginPath();
      g.moveTo(x, y - s * 2);
      g.lineTo(x - s * 0.6, y);
      g.lineTo(x + s * 0.6, y);
      g.fill();
    }
  }
  return tex(c);
}
