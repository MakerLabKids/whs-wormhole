// A tab left open notices a deploy: the page's own script changed, so it says so and reloads
// (at once when nobody is typing, else when they are done). In a real browser against a mock:
//   cd tools/e2e && node newpage-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
let deploy = 1;
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, stats: null,
    bins: { u31: { ts: T() - 20, edge: 'burrow1', room: 1, bin: 31, team: 'Bin 31', period: 1, d: { moist1_pct: 40 } } } });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({}, 404);
  let f = path.join(DASH, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  const head = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' };
  if (u.pathname === '/app.js') head.etag = '"deploy-' + deploy + '"';
  s.writeHead(200, head);
  s.end(q.method === 'HEAD' ? undefined : fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
let loads = 0; page.on('load', () => { loads++; });
const look = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));    // the tab comes back into view
await page.goto(W + '/'); await page.waitForSelector('.tile'); await page.waitForTimeout(500);
ok('one load to start with', loads === 1, loads);

// no deploy: nothing happens
await look(); await page.waitForTimeout(800);
ok('the same script: no bar, no reload', (await page.$('.newpage')) === null && loads === 1);

// a deploy while nobody is typing
deploy = 2;
await look();
await page.waitForSelector('.newpage', { timeout: 5000 });
ok('a new script: the page says it has been updated, and counts down', /This page has been updated\./.test(await page.textContent('.newpage')) && /Reloading in \d s/.test(await page.textContent('.newpage')), await page.textContent('.newpage'));
await page.waitForEvent('load', { timeout: 12000 });
await page.waitForSelector('.tile');
ok('and reloads by itself', loads === 2 && (await page.$('.newpage')) === null, loads);

// a deploy while someone is typing: it waits
await page.waitForTimeout(500);
await page.click('#q'); await page.keyboard.type('bin');
deploy = 3;
await look();
await page.waitForSelector('.newpage', { timeout: 5000 });
await page.waitForTimeout(6500);
ok('while typing: it does not reload, and says it will', loads === 2 && /reloads by itself when you are done typing/.test(await page.textContent('.newpage')) && (await page.inputValue('#q')) === 'bin', await page.textContent('.newpage'));
await page.evaluate(() => document.activeElement.blur());
await page.waitForEvent('load', { timeout: 12000 });
ok('done typing: it reloads', loads === 3, loads);

// the button
await page.waitForSelector('.tile'); await page.waitForTimeout(500);
await page.click('#q');
deploy = 4;
await look();
await page.waitForSelector('#newpage-go', { timeout: 5000 });
await Promise.all([page.waitForEvent('load', { timeout: 8000 }), page.click('#newpage-go')]);
ok('"Reload now" reloads at once, typing or not', loads === 4, loads);

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'new page notice OK');
process.exit(fails ? 1 : 0);
