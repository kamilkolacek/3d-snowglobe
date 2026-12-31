// Dev aid: prints draw calls / triangles at a few times
import { createServer } from 'vite';
import { chromium } from 'playwright';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(server.resolvedUrls.local[0] + '?capture=1');
await p.waitForFunction(() => window.__ready);
for (const t of [2.5, 7.5, 12.5, 17.5, 5.0]) {
  const t0 = Date.now();
  const r = await p.evaluate((t) => window.__renderAt(t), t);
  console.log(t, JSON.stringify(r), Date.now() - t0, 'ms');
}
await b.close();
await server.close();
