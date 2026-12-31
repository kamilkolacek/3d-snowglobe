// Renders the snow globe to an MP4 (with the synthesized soundtrack) or to
// still frames, entirely from code: Vite serves the app, headless Chromium
// renders each frame at an exact time, ffmpeg encodes.
//
//   npm run capture                         -> out/snowglobe.mp4 (40 s, 1920x1080, 30 fps)
//   npm run capture -- --seconds 20 --width 1280 --height 720
//   npm run capture -- --stills 1,6,11,16   -> out/still-*.png
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] === undefined ? 'true' : arr[i + 1]]] : acc), [])
);
const W = Number(args.width ?? 1920);
const H = Number(args.height ?? 1080);
const FPS = Number(args.fps ?? 30);
const SECONDS = Number(args.seconds ?? 40);
const START = Number(args.start ?? 2.5); // start mid-scene; the loop is seamless anyway
const outDir = path.resolve(root, args.out ?? 'out');
mkdirSync(outDir, { recursive: true });

let ffmpegStaticPath = null;
try {
  ffmpegStaticPath = (await import('ffmpeg-static')).default;
} catch {}
function findFfmpeg() {
  try {
    execSync('ffmpeg -version', { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {}
  if (ffmpegStaticPath && existsSync(ffmpegStaticPath)) return ffmpegStaticPath;
  throw new Error('ffmpeg not found: install it (brew install ffmpeg) or run `npm install` to get ffmpeg-static.');
}

const gpuArgs =
  args.gl === 'swiftshader' || (os.platform() === 'linux' && !existsSync('/dev/dri'))
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : os.platform() === 'darwin'
      ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
      : ['--enable-gpu', '--ignore-gpu-blocklist'];

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0];
console.log('Serving', url);

let browser;
try {
  browser = await chromium.launch({ headless: true, args: gpuArgs });
} catch (e) {
  console.log('Installing headless Chromium for capture (one time)...');
  execSync('npx playwright install chromium', { stdio: 'inherit', cwd: root });
  browser = await chromium.launch({ headless: true, args: gpuArgs });
}
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('[page]', m.text()));
page.on('pageerror', (e) => console.log('[page error]', e.message));
await page.goto(`${url}?capture=1${args.dist ? '&dist=' + args.dist : ''}`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
// warm-up render (compiles shaders)
await page.evaluate(() => window.__renderAt(0));
await page.evaluate(() => window.__renderAt(0.1));

const canvas = page.locator('canvas');

if (args.stills) {
  const times = args.stills.split(',').map(Number);
  for (const t of times) {
    await page.evaluate((t) => window.__renderAt(t), t);
    const file = path.join(outDir, `still-${String(t).replace('.', '_')}.png`);
    await canvas.screenshot({ path: file });
    console.log('wrote', file);
  }
} else {
  const ffmpeg = findFfmpeg();
  console.log('Rendering soundtrack...');
  const wavB64 = await page.evaluate(() => window.__renderAudio());
  const wavPath = path.join(outDir, 'soundtrack.wav');
  writeFileSync(wavPath, Buffer.from(wavB64, 'base64'));

  const total = Math.round(SECONDS * FPS);
  const outFile = path.join(outDir, args.name ?? 'snowglobe.mp4');
  // audio offset so music stays locked to the picture (song time = anim time mod 40)
  const audioOffset = ((START % 40) + 40) % 40;
  const ff = spawn(
    ffmpeg,
    [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
      '-stream_loop', '-1', '-ss', String(audioOffset), '-i', wavPath,
      '-t', String(SECONDS),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-tune', 'grain', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '192k',
      outFile,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const t = START + i / FPS;
    await page.evaluate((t) => window.__renderAt(t), t);
    const buf = await canvas.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 30 === 0) {
      const el = (Date.now() - t0) / 1000;
      const eta = (el / (i + 1)) * (total - i - 1);
      console.log(`frame ${i + 1}/${total}  ${(el / (i + 1)).toFixed(2)} s/frame  eta ${Math.round(eta)} s`);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('wrote', outFile);
}

await browser.close();
await server.close();
