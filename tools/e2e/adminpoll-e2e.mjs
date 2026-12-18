// Admin pages ask less when nobody is looking (D1 rows: in Dec 2026 Devices tabs left open in the
// background read ~2.4 M rows a day). In a real browser on a fake clock, counting the asks:
// the Devices tab asks every 60 s in school hours; a hidden tab asks nothing and asks at once when
// shown; at night, untouched for 3 min, at most every 2 min; the Classes tab (every 10 s) is hidden-quiet
// too; a bin's page asks /api/admin/pico nothing while hidden.
//   cd tools/e2e && node adminpoll-e2e.mjs        (about 30 s)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const asks = {};
const bins = { u33: { ts: T() - 20, clk: 'ntp', edge: 'burrow1', room: 1, bin: 33, team: 'Bin 33', period: 1, d: { moist1_pct: 40, parts: [], bin: { bin: 33 } } } };
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  asks[u.pathname] = (asks[u.pathname] || 0) + 1;
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'admin', team: { id: 1, name: 'admin' }, first_name: 'admin' });
  if (u.pathname === '/api/now') return json({ ts: T(), classes: {}, stats: null, bins, edges: {} });
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
  if (u.pathname === '/api/admin/edges') return json({ ok: true, edges: [] });
  if (u.pathname === '/api/admin/alerts') return json({ ok: true, open: [], standing: [], closed: [] });
  if (u.pathname === '/api/admin/events') return json({ ok: true, events: [] });
  if (u.pathname === '/api/admin/rollout') return json({ ok: true, rollouts: [], open: null });
  if (u.pathname === '/api/admin/pico') return json({ ok: true, releases: [], targets: [], bins: [] });
  if (u.pathname === '/api/admin/classes') return json({ ok: true, rows: [], picos: {}, teachers: [] });
  if (u.pathname === '/api/history') return json({ uid: u.searchParams.get('uid'), step: '5m', points: [] });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({ ok: true });
  let f = path.join(DASH, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };
const browser = await chromium.launch();

async function open(where, when) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.__hidden ? 'hidden' : 'visible') });
  });
  await page.clock.install({ time: new Date(when) });
  await page.goto(W + where); await page.waitForTimeout(800);
  return page;
}
async function run(page, ms) { for (let t = 0; t < ms; t += 60000) { await page.clock.runFor(Math.min(60000, ms - t)); await page.waitForTimeout(60); } await page.waitForTimeout(200); }
async function count(page, p, ms) { const a = asks[p] || 0; await run(page, ms); return (asks[p] || 0) - a; }
const hide = (page, h) => page.evaluate((h) => { window.__hidden = h; document.dispatchEvent(new Event('visibilitychange')); }, h);
const E = '/api/admin/edges', BL = '/api/admin/events';

// ---- Devices, school hours (Tuesday 10:00 New York)
{
  const page = await open('/admin/edges', '2026-12-08T10:00:00-05:00');
  ok('Devices: the page loads its tables once', (asks[E] || 0) >= 1);
  const n = await count(page, E, 10 * 60000);
  ok('Devices, school hours: every 60 s (10 in 10 minutes)', n >= 9 && n <= 11, n);
  await hide(page, true);
  const h = await count(page, E, 30 * 60000);
  const hb = await count(page, BL, 0);
  ok('Devices, hidden tab: asks nothing for 30 minutes', h === 0, h);
  const a = asks[E] || 0;
  await hide(page, false); await page.waitForTimeout(400);
  ok('Devices, shown again: asks at once', (asks[E] || 0) - a === 1, (asks[E] || 0) - a);
  await page.close();
}
// ---- Devices at night, left alone (Tuesday 22:00)
{
  const page = await open('/admin/edges', '2026-12-08T22:00:00-05:00');
  await run(page, 4 * 60000);
  const n = await count(page, E, 20 * 60000);
  ok('Devices, night, untouched: at most every 2 minutes (10 in 20 minutes, not 20)', n >= 9 && n <= 11, n);
  await page.close();
}
// ---- Classes (every 10 s) hidden
{
  const page = await open('/admin/classes', '2026-12-08T10:00:00-05:00');
  const v = await count(page, '/api/admin/classes', 60000);
  ok('Classes, shown: every 10 s', v >= 5 && v <= 7, v);
  await hide(page, true);
  const h = await count(page, '/api/admin/classes', 10 * 60000);
  ok('Classes, hidden tab: asks nothing', h === 0, h);
  await page.close();
}
// ---- a bin's page: its code line (/api/admin/pico) not asked while hidden
{
  const page = await open('/bin/u33', '2026-12-08T10:00:00-05:00');
  const v = await count(page, '/api/admin/pico', 3 * 60000);
  ok('bin page, shown: code checked every minute', v >= 2 && v <= 4, v);
  await hide(page, true);
  const h = await count(page, '/api/admin/pico', 10 * 60000);
  ok('bin page, hidden tab: code not checked', h === 0, h);
  await page.close();
}
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
