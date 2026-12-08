// Admin, Stats: the popular pages and what the database costs, in a real browser against a mock:
//   cd tools/e2e && node stats-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'admin', team: { id: 1, name: 'admin' }, first_name: 'admin' });
  if (u.pathname === '/api/now') return json({ ts: Math.floor(Date.now() / 1000), edges: {}, classes: {}, bins: {}, stats: null });
  if (u.pathname === '/api/admin/stats') return json({ ok: true, counts: { bins: 44 } });
  if (u.pathname === '/api/admin/dbcost') return json({ ok: true, days: [{ day: '2026-12-08', rows_read: 1000, rows_written: 50, requests: 300, routes: [{ route: 'GET /api/now', n: 200, rows_read: 900, rows_written: 0 }] }] });
  if (u.pathname === '/api/admin/pages') return json({ ok: true, pages: [{ path: '/news', key: 'Class B|2', n: 42 }, { path: '/', key: '', n: 30 }, { path: '/bin/*', key: '', n: 12 }, { path: '/news', key: 'world', n: 9 }] });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({ ok: true });
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };
const browser = await chromium.launch(); const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(W + '/admin/stats'); await page.waitForSelector('h3:has-text("Popular pages")');
const rows = await page.$$eval('h3:has-text("Popular pages") + .tablewrap tbody tr', (t) => t.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
ok('popular pages, most viewed first, a paper by its class', rows[0] === '/news Class B|2 42' && rows.length === 4, rows.join(' | '));
ok('a paper\'s row links to that paper', (await page.$('a[href="/news/c/Class%20B%7C2"]')) !== null && (await page.$('a[href="/news/world"]')) !== null);
ok('and the database costs are still there', (await page.$('h3:has-text("What the database costs")')) !== null);
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'stats OK');
process.exit(fails ? 1 : 0);
