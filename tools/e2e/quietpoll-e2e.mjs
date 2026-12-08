// The wall asks less at night. In a real browser on a fake clock, counting the wall's /api/now asks:
// school hours every 15 s; at night or at weekends every 2 min once nobody has touched the page for
// 3 min, every 15 s again from the first touch (which asks at once); a hidden tab asks nothing and
// asks at once when shown again.
//   cd tools/e2e && node quietpoll-e2e.mjs        (about 30 s)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let asks = 0;
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: false }, 401);
  if (u.pathname === '/api/now') { asks++; return json({ ts: Math.floor(Date.now() / 1000), classes: {}, stats: null, edges: {}, bins: { u30: { ts: Math.floor(Date.now() / 1000) - 20, edge: 'burrow1', room: 1, bin: 30, team: 'Bin 30', d: { mode: 'joined', moist1_pct: 50 } } } }); }
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({}, 404);
  let f = path.join(DASH, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };
const browser = await chromium.launch();

async function open(when) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  await page.addInitScript(() => {       // a tab the test can hide and show
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.__hidden ? 'hidden' : 'visible') });
  });
  await page.clock.install({ time: new Date(when) });
  await page.goto(W + '/'); await page.waitForSelector('.wall .tile');
  return page;
}
// run the page's clock on by ms, a minute at a time, letting each minute's asks reach the server
async function run(page, ms) { for (let t = 0; t < ms; t += 60000) { await page.clock.runFor(Math.min(60000, ms - t)); await page.waitForTimeout(60); } await page.waitForTimeout(200); }
async function count(page, ms) { const a = asks; await run(page, ms); return asks - a; }

// ---- night: 22:00 on a Tuesday, New York
{
  const page = await open('2026-12-08T22:00:00-05:00');
  const opened = await count(page, 3 * 60000);
  ok('night: a page just opened still asks every 15 s for 3 minutes', opened >= 10 && opened <= 13, opened);
  const idle = await count(page, 10 * 60000);
  ok('night: then, untouched, every 2 minutes (5 asks in 10 minutes, not 40)', idle >= 4 && idle <= 6, idle);
  await run(page, 60000);                     // the last ask a minute old (between two 2-minute asks)
  const a = asks; await page.mouse.move(300, 300); await page.mouse.move(320, 330); await page.clock.runFor(50); await page.waitForTimeout(400);
  ok('night: a touch asks at once (its numbers were a minute old)', asks - a === 1, asks - a);
  const active = await count(page, 2 * 60000);
  ok('night: and every 15 s while someone is using it', active >= 7 && active <= 9, active);
  await page.close();
}
// ---- school hours: 10:00 on a Tuesday, nobody touching (a wall on a projector in class)
{
  const page = await open('2026-12-08T10:00:00-05:00');
  await run(page, 3 * 60000);
  const n = await count(page, 10 * 60000);
  ok('school hours: an untouched wall still asks every 15 s (40 in 10 minutes)', n >= 38 && n <= 41, n);
  await page.close();
}
// ---- the weekend is quiet too: Saturday 11:00
{
  const page = await open('2026-12-12T11:00:00-05:00');
  await run(page, 3 * 60000);
  const n = await count(page, 10 * 60000);
  ok('Saturday: an untouched wall asks every 2 minutes', n >= 4 && n <= 6, n);
  await page.close();
}
// ---- a hidden tab asks nothing, and asks at once when shown
{
  const page = await open('2026-12-08T10:00:00-05:00');
  await run(page, 60000);
  await page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event('visibilitychange')); });
  const hidden = await count(page, 10 * 60000);
  ok('a hidden tab asks nothing (even in school hours)', hidden === 0, hidden);
  const a = asks;
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  ok('shown again, it asks at once', asks - a === 1, asks - a);
  const back = await count(page, 60000);
  ok('and every 15 s after that', back >= 3 && back <= 5, back);
  await page.close();
}
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'quiet polling OK');
process.exit(fails ? 1 : 0);
