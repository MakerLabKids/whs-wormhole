// No page shift as the wall updates. In a real browser against a mock whose answers change the way
// the real ones do between polls: ages crossing the minute, a Burrow's readings count and its
// "not yet confirmed" count coming and going, the status counts moving, a Burrow's clock and cloud
// state changing. The page must not move: no layout-shift entries, every tile where it was.
//   cd tools/e2e && node noshift-e2e.mjs        (about 40 s: it waits through polls)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
let START = T();
let poll = 0;
const bin = (n, age, extra) => ({ ts: START - age, clk: 'ntp', edge: n % 2 ? 'burrow1' : 'burrow0', room: 1, bin: n, team: 'Bin ' + n, period: 1 + (n % 3),
  d: { mode: 'joined', rssi: -40 - n % 30, moist1_pct: 30 + n, probe_temps_c: n % 4 ? [20.5] : [20.1, 19.8], parts: [{ name: 'moisture probe (GP26)', ok: true }], bin: { bin: n }, ...extra } });
const now = () => {
  poll++;
  const bins = {};
  for (let n = 30; n < 54; n++) bins['u' + n] = bin(n, 20 + (n % 7) * 10, n === 40 && poll % 2 ? { moist1_pct: 10 } : {});   // ages around a minute; one bin flips to ALARM and back
  return { ts: T(), classes: {}, stats: { hours: 24, drops: poll, dropped: poll % 3, recovered: poll % 2 }, bins,
    edges: {
      burrow0: { edge: 'burrow0', room: 0, ts: T() - 5, clk: poll % 2 ? 'ntp' : 'free', seen: T() - 5, castings: 9 + poll * 3, unverified: poll % 2 ? 12 : 0, cloud_ok: poll % 2 === 0 },
      burrow1: { edge: 'burrow1', room: 1, ts: T() - 5, clk: 'peer', seen: T() - 5, castings: 99 + poll, unverified: poll % 3, cloud_ok: true },
    } };
};
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json(now());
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
for (const width of [1400, 1024]) {
  START = T();
  const page = await browser.newPage({ viewport: { width, height: 1800 } });
  await page.addInitScript(() => {
    window.__shift = []; window.__who = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__shift.push(e.value); (e.sources || []).forEach((x) => { const n = x.node && (x.node.nodeType === 1 ? x.node : x.node.parentElement); window.__who.push(n ? n.tagName + '.' + n.className + ' "' + (n.textContent || '').slice(0, 40) + '" ' + JSON.stringify([x.previousRect.x, x.previousRect.y, x.previousRect.width, x.previousRect.height]) + '->' + JSON.stringify([x.currentRect.x, x.currentRect.y, x.currentRect.width, x.currentRect.height]) : '?'); }); } }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(W + '/'); await page.waitForSelector('.wall .tile'); await page.waitForTimeout(3000);
  await page.evaluate(() => { window.__shift = []; });
  const where = () => page.evaluate(() => {
    const out = {};
    document.querySelectorAll('.wall .tile').forEach((t) => { const r = t.getBoundingClientRect(); out[t.dataset.uid] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(','); });
    ['#view', '#counts', '#edges', '#clock', '#live', '.statbar', '.toolbar'].forEach((sel) => { const e = document.querySelector(sel); if (e) { const r = e.getBoundingClientRect(); out[sel] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(','); } });
    return out;
  });
  const first = await where(), moved = {};
  const ages = new Set();
  for (let i = 0; i < 34; i++) {           // more than two polls (15 s each) and the 10 s age ticks
    await page.waitForTimeout(1000);
    const cur = await where();
    for (const k of Object.keys(first)) if (cur[k] !== first[k]) moved[k] = first[k] + ' -> ' + cur[k];
    ages.add(await page.$eval('.wall .tile[data-uid="u30"] .age', (e) => e.textContent));
  }
  const shift = await page.evaluate(() => window.__shift.reduce((a, b) => a + b, 0));
  ok(width + ' px: the browser saw no layout shift through the polls', shift === 0, shift.toFixed(4) + ' ' + (await page.evaluate(() => window.__who.slice(-6).join(' || '))));
  ok(width + ' px: no tile and no part of the top bar moved or changed size', Object.keys(moved).length === 0, JSON.stringify(moved).slice(0, 400));
  ok(width + ' px: (the ages did tick past the minute meanwhile)', [...ages].some((a) => /s ago/.test(a)) && [...ages].some((a) => /min ago/.test(a)), [...ages].join(' | '));
  ok(width + ' px: the counts and Burrows did change meanwhile', poll >= 3);
  await page.close();
}
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'no page shift OK');
process.exit(fails ? 1 : 0);
