// The bin page's live view says what it is doing, in a real browser against a mock of the website:
//   cd tools/e2e && node livewatch-e2e.mjs
// Room 1's stream works (one live reading every 300 ms); room 2's answers 503, as every room's
// did at the school on 2026-12-07, when the page said "connecting to the live stream…" for ever.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, room) => ({ ts: T() - 20, clk: 'ntp', edge: 'burrow' + room, room, bin: n, team: 'Bin ' + n, period: 1, src: 'push',
  d: { moist1_pct: 40, surface_mm: 240, probe_temps_c: [20.5], bin: { bin: n, team: 'Bin ' + n, period: 1 } } });
const bins = () => ({ u41: bin(41, 1), u52: bin(52, 2) });
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, bins: bins(), stats: null });
  if (u.pathname === '/api/bins') return json({});
  if (u.pathname === '/api/history') return json({ uid: u.searchParams.get('uid'), step: '5m', from: T() - 86400, to: T(), points: [] });
  if (u.pathname === '/live/1') {
    s.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    s.write('event: hello\ndata: {}\n\n');
    const watch = (u.searchParams.get('watch') || '').split(',').filter(Boolean);
    let k = 0;
    const iv = setInterval(() => {
      for (const uid of watch) {
        const row = { ...bins()[uid], uid, ts: T(), src: 'live' }; row.d = { ...row.d, surface_mm: 240 + (k++ % 5) };
        s.write('event: live\ndata: ' + JSON.stringify(row) + '\n\n');
      }
    }, 300);
    q.on('close', () => clearInterval(iv));
    return;
  }
  if (u.pathname.startsWith('/live/')) return json({ ok: false, error: 'edge offline' }, 503);
  if (u.pathname.startsWith('/api/')) return json({}, 404);
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const errs = [];
async function open(uid) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(() => { try { localStorage.clear(); } catch (x) { } });
  await page.goto(W + '/bin/' + uid);
  await page.waitForSelector('#watch', { timeout: 15000 });
  return page;
}
const info = (page) => page.$eval('#watchinfo', (e) => e.textContent.replace(/\s+/g, ' ').trim());

// a room whose stream works
let page = await open('u41');
ok('before watching: says what watching does', /fresh reading every second/.test(await info(page)), await info(page));
await page.click('#watch');
await page.waitForFunction(() => /live · \d+ readings? so far/.test(document.querySelector('#watchinfo').textContent), null, { timeout: 8000 });
const a = await info(page);
ok('live: a count of readings and when the last one came', /live · \d+ readings? so far · last one (just now|\d+ s ago)/.test(a), a);
ok('live: a beating dot', (await page.$('#watchinfo .beat:not(.late)')) !== null);
await page.waitForTimeout(1500);
const n1 = Number((a.match(/(\d+) reading/) || [])[1]), n2 = Number(((await info(page)).match(/(\d+) reading/) || [])[1]);
ok('live: the count keeps going up', n2 > n1, n1 + ' -> ' + n2);
ok('the "live 1/s" range is the selected one', await page.$eval('button[data-r="live"]', (b) => b.classList.contains('on') && b.getAttribute('aria-pressed') === 'true'));
ok('and a live chart is drawn', (await page.$$('.chartbox')).length > 0);
await page.close();

// a room the website cannot reach
page = await open('u52');
await page.click('button[data-r="live"]');
await page.waitForFunction(() => /Live is not available right now/.test(document.querySelector('#watchinfo').textContent), null, { timeout: 8000 });
ok('unreachable room: says live is not available, and why', /Live is not available right now\. The website cannot reach the Burrow in this bin's room/.test(await info(page)), await info(page));
ok('and says the once-a-minute readings carry on', /still update about once a minute/.test(await info(page)));
const empty = await page.$eval('.card.empty', (e) => e.textContent.replace(/\s+/g, ' '));
ok('the chart area says the same, and where to go', /Live is not available right now/.test(empty) && /Pick 6h or 24h/.test(empty), empty.slice(0, 140));
ok('it does not go on saying "connecting"', !/connecting/.test(await info(page)));
await page.click('button[data-r="24h"]');
await page.waitForTimeout(400);
ok('back to 24h: watching stops', /fresh reading every second/.test(await info(page)), await info(page));
await page.close();

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'live view OK');
process.exit(fails ? 1 : 0);
