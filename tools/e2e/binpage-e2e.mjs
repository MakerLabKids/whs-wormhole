// A bin's own page: everything about it in one place (its class, Pico number, Burrow, the code it runs and
// an update on its way) and its own shows playing at the top. In a real browser against a mock of the API:
//   cd tools/e2e && node binpage-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TEAMS = path.resolve(import.meta.dirname, '../../docs/shows/teams');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const UID = '1ae80a1c8ef28818';
// its shows, as the website keeps them (listed out of order: the page puts them in the bin's order)
const SHOWS = { aaaa: ['teacher-name', 'mrs-burkhalter-name.pbm'], bbbb: ['team-picture', 'soil-keepers-art.pbm'], cccc: ['team-name', 'soil-keepers-name.pbm'] };
const sha = (k) => k.repeat(16);
let role = 'admin', targets = [{ uid: '*', version: '4895bf6', set_at: T() - 7200 }, { uid: UID, version: '2d4c1b4', set_at: T() - 300 }];
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return role ? json({ ok: true, role, team: { id: 1, name: role }, first_name: role }) : json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, stats: null,
    classes: { 40: { team: 'Soil Keepers', period: 1, group: 1, tbin: 1, cls: 'Mrs. Burkhalter' } },
    bins: { [UID]: { ts: T() - 30, clk: 'ntp', src: 'push', edge: 'burrow0', room: 0, name: 'Bin 40', team: 'Soil Keepers', period: 1, bin: 40,
      d: { code: '4895bf6', edge: 'burrow0', out_temp_c: 21.6, moist1_pct: 96 } }, other00000000000: { ts: T(), name: 'Bin 31', bin: 31, d: {} } } });
  if (u.pathname === '/api/public/shows') return json({ ok: true, files: [...Object.entries(SHOWS).map(([k, [name]]) => ({ uid: UID, name, sha256: sha(k), size: 1, frames: 1, w: 128, h: 64 })),
    { uid: 'other00000000000', name: 'team-name', sha256: 'd'.repeat(64), size: 1, frames: 1, w: 128, h: 64 }] });
  const m = u.pathname.match(/^\/api\/public\/shows\/([a-z])\1{63}$/);
  if (m) { s.writeHead(200, { 'content-type': 'image/x-portable-bitmap' }); return s.end(fs.readFileSync(path.join(TEAMS, SHOWS[m[1].repeat(4)][1]))); }
  if (u.pathname === '/api/admin/pico') return json({ ok: true, releases: [], targets, bins: [{ uid: UID, bin: 40, code: '4895bf6', trial: false, error: null }] });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({}, 404);
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: 'light' });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(W + '/bin/' + UID);
await page.waitForSelector('.binreel canvas', { timeout: 15000 });
await page.waitForFunction(() => /update to/.test(document.querySelector('.binhead').textContent), null, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(1500);
const caps = await page.$$eval('.binreel figcaption', (f) => f.map((x) => x.firstChild.textContent.trim()));
ok('its shows play at the top, in its order: team name, team picture, teacher', caps.join('|') === 'team name|team picture|teacher', caps.join('|'));
const lit = await page.$$eval('.binreel canvas', (cs) => cs.map((c) => { const d = c.getContext('2d').getImageData(0, 0, 128, 64).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 100) n++; return n; }));
ok('and they are drawing', lit.length === 3 && lit.every((n) => n > 0), lit.join(','));
ok('another bin\'s shows are not among them', (await page.$$('.binreel figure')).length === 3);
const hrefs = await page.$$eval('.binreel a.reelshow', (as) => as.map((x) => [x.getAttribute('href'), x.getAttribute('target')]));
ok('each one opens in the show maker with that show loaded, in this tab', hrefs.length === 3 && hrefs.every(([h, t]) => /^https:\/\/makerlabkids\.github\.io\/whs-wormhole\/shows\.html\?show=[a-z]{64}&name=team-/.test(h) || /&name=teacher-name$/.test(h)) && hrefs.every(([, t]) => t === null) && /show=c{64}&name=team-name$/.test(hrefs[0][0]), JSON.stringify(hrefs));
const head = (await page.textContent('.binhead')).replace(/\s+/g, ' ');
ok('its class: teacher, period, group, teacher\'s bin number', /Mrs\. Burkhalter · Period 1 · Group 1 · teacher's bin 1/.test(head), head);
ok('its Pico number, room, Burrow and the code it runs', /Pico 40 · Room 0 · Burrow burrow0 · code 4895bf6/.test(head), head);
ok('an update on its way says so (its own target is newer than every bin\'s)', /update to 2d4c1b4 on its way \(asked 5 min ago\)/.test(head), head);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/binpage.png'), clip: { x: 0, y: 0, width: 1280, height: 520 } });

// up to date: no update waiting
targets = [{ uid: '*', version: '4895bf6', set_at: T() - 7200 }];
await page.reload(); await page.waitForSelector('.binreel canvas', { timeout: 15000 });
await page.waitForFunction(() => /up to date/.test(document.querySelector('.binhead').textContent), null, { timeout: 10000 }).catch(() => {});
ok('nothing waiting: up to date', /code 4895bf6 · up to date/.test((await page.textContent('.binhead')).replace(/\s+/g, ' ')), (await page.textContent('.binhead')).replace(/\s+/g, ' '));

// signed out: the shows and the class still show; the update state is for admins
role = null;
await page.reload(); await page.waitForSelector('.binreel canvas', { timeout: 15000 }); await page.waitForTimeout(800);
const h2 = (await page.textContent('.binhead')).replace(/\s+/g, ' ');
ok('signed out: its shows still play', (await page.$$('.binreel canvas')).length === 3);
ok('signed out: class and code shown, no update state', /Mrs\. Burkhalter · Period 1/.test(h2) && /code 4895bf6/.test(h2) && !/up to date|on its way/.test(h2), h2);
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'bin page OK');
process.exit(fails ? 1 : 0);
