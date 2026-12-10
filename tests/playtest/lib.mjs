// Playtest harness (run on the cluster: k3s-game.sh --browser-cmd). Serves the game on loopback,
// opens software Chrome on the runtime's WebGL 2 path (screenshots of WebGPU come out blank there),
// and gives real-input helpers. Slow rendering: keep a run under ~60 actions and ~15 screenshots.
//   import { open } from './lib.mjs';
//   const g = await open({ persona: 'phone', phone: true });     // 390x844, else 1440x900
//   await g.shot('title'); await g.tap(x, y) / g.click(x, y); await g.key('Enter'); await g.type('CAT');
//   await g.wait(ms); await g.close();      // CSS-pixel coordinates equal screenshot pixels
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(fileURLToPath(import.meta.url), '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.opus': 'audio/ogg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };

export async function open({ persona, phone = false } = {}) {
  const { chromium } = createRequire(join(dir, 'package.json'))('playwright-core');
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    if (path === 'api/v1/time') return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now() }));
    const file = join(dir, path);
    if (path.split('/').some((p) => p.startsWith('.')) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...JSON.parse(process.env.CHROME_EXTRA_ARGS || '[]')] });
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 0.75 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 0.6 });
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/No available adapters|GL Driver/.test(m.text())) console.log(`console ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 180000 });
  await page.waitForTimeout(25000);
  const out = join(dir, 'out/playtest', persona);
  mkdirSync(out, { recursive: true });
  let n = 0;
  // Software rendering can take seconds a frame: every input waits for two drawn frames, so none is lost or reordered.
  const settle = async (ms) => { await page.waitForTimeout(ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))); };
  return {
    page,
    async shot(label = '') { await settle(1500); await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${label}.png`), timeout: 180000, scale: 'css' }); console.log(`shot ${n} ${label}`); },
    async tap(x, y) { await page.touchscreen.tap(x, y); await settle(600); },
    async click(x, y) { await page.mouse.click(x, y); await settle(900); },
    async key(k) { await page.keyboard.down(k); await settle(80); await page.keyboard.up(k); await settle(500); },
    async type(word) { for (const ch of word.toUpperCase()) { await page.keyboard.down(`Key${ch}`); await settle(0); await page.keyboard.up(`Key${ch}`); await settle(0); } },
    async wheel(dy) { await page.mouse.wheel(0, dy); await settle(900); },
    wait: settle,
    async close() { await browser.close(); server.close(); },
  };
}
