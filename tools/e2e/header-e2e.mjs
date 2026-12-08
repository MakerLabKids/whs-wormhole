// The top bar: hover tells more (the site's own card), a click takes you there. In a real
// browser against a mock of the website:
//   cd tools/e2e && node header-e2e.mjs
// The status counts: a card that says what puts a bin in that state; a click shows just those
// bins on the wall. The Burrow chips: a card; for staff, a click opens Devices. The age of the
// last update: two fixed-width digits, so the bar does not shift.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, age, d) => ({ ts: T() - age, clk: 'ntp', edge: 'burrow1', room: 1, bin: n, team: 'Bin ' + n, period: 1,
  d: { moist1_pct: 40, parts: [], bin: { bin: n }, ...d } });
let role = null;
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return role ? json({ ok: true, role, team: { id: 1, name: role }, first_name: role }) : json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), classes: {}, stats: null,
    edges: { burrow1: { edge: 'burrow1', room: 1, ts: T() - 10, clk: 'ntp', seen: T() - 10, castings: 12, cloud_ok: true },
             burrow3: { edge: 'burrow3', room: 3, ts: T() - 900, clk: 'free', seen: T() - 900, castings: 4, unverified: 2, cloud_ok: false } },
    bins: {
      u31: bin(31, 20, {}),                                     // NOMINAL
      u32: bin(32, 20, { moist1_pct: 20 }),                     // WARN: moisture under 25
      u33: bin(33, 20, { parts: [{ name: 'DS18B20 bus (GP22)', ok: false }, { name: 'moisture probe (GP26)', ok: true }] }),   // WARN: a part
      u34: bin(34, 20, { moist1_pct: 10 }),                     // ALARM: moisture under 15
      u35: bin(35, 900, {}),                                    // STALE
    } });
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
  if (u.pathname.startsWith('/api/admin/')) return json({ ok: true, edges: [], open: [], standing: [], closed: [], events: [], rollouts: [], releases: [], targets: [], bins: [] });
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
const errs = [];
async function open(where = '/') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(W + where); await page.waitForSelector('#counts button', { timeout: 15000 }); await page.waitForTimeout(500);
  return page;
}
let page = await open('/');
const shown = async () => (await page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.querySelector('.team').textContent))).sort().join(', ');
const card = async () => (await page.$('.tipcard:not([hidden])')) ? (await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' ').trim())) : '';

// ---- the counts
const counts = await page.$$eval('#counts button', (b) => b.map((x) => x.dataset.status + ':' + x.textContent.trim().split(' ')[0]).join(' '));
ok('the counts are buttons: 1 nominal, 2 warn, 1 alarm, 1 stale', counts === 'ok:1 warn:2 alarm:1 stale:1', counts);
ok('no browser tooltip on them (the site shows its own)', (await page.$$eval('#counts button', (b) => b.filter((x) => x.title).length)) === 0);
await page.hover('#counts [data-status="warn"]');
await page.waitForSelector('.tipcard:not([hidden])');
let c = await card();
ok('hover on WARN: a card with the title and count', /^WARN · 2 bins/.test(c), c);
ok('that says what makes a WARN in general', /above 27 °C or below 15 °C/.test(c) && /soil moisture under 25 %/.test(c) && /part of the bin not answering/.test(c), c);
ok('and what a click does', /Click to see these bins on the wall\.$/.test(c), c);
await page.hover('#counts [data-status="alarm"]');
c = await card();
ok('hover on ALARM: its own thresholds', /^ALARM · 1 bin /.test(c) && /above 30 °C or below 10 °C/.test(c) && /under 15 %/.test(c) && /Click to see this bin/.test(c), c);
await page.hover('#counts [data-status="stale"]'); c = await card();
ok('hover on STALE', /^STALE · 1 bin/.test(c) && /over 3 minutes/.test(c), c);
await page.mouse.move(640, 700);
ok('moving away hides the card', (await card()) === '');

await page.click('#counts [data-status="warn"]');
ok('a click on WARN: the wall shows just those', (await shown()) === 'Bin 32, Bin 33', await shown());
ok('the count is marked, and the wall\'s status filter says WARN', (await page.$eval('#counts [data-status="warn"]', (b) => b.getAttribute('aria-pressed'))) === 'true' && (await page.inputValue('#fstatus')) === 'warn');
ok('the status is marked on the tiles', (await page.$eval('.wall .tile[data-uid="u32"] [data-f="status"]', (e) => getComputedStyle(e).borderTopColor)) !== 'rgba(0, 0, 0, 0)');
await page.click('#counts [data-status="alarm"]');
ok('a click on ALARM switches to those', (await shown()) === 'Bin 34' && (await page.inputValue('#fstatus')) === 'alarm', await shown());
await page.click('#counts [data-status="alarm"]');
ok('the same one again: every bin', (await shown()).split(', ').length === 5 && (await page.inputValue('#fstatus')) === '', await shown());
await page.selectOption('#fstatus', 'stale');
ok('the wall\'s status filter works too, and marks the count above', (await shown()) === 'Bin 35' && (await page.$eval('#counts [data-status="stale"]', (b) => b.getAttribute('aria-pressed'))) === 'true');
await page.click('.statbar button[data-stat="all"]');
ok('a click on a number at the top of the wall clears it, like the other filters', (await shown()).split(', ').length === 5 && (await page.$$eval('#counts [aria-pressed="true"]', (b) => b.length)) === 0);
// the wall's own numbers use the card too
await page.hover('.statbar button[data-stat="active"]'); c = await card();
ok('the wall\'s numbers have the card too', /active now/.test(c) && /Click to show just these/.test(c) && (await page.$$eval('.statbar button[title]', (b) => b.length)) === 0, c);

// ---- the age: two digits, the bar does not shift
const age = () => page.textContent('#clock span');
const a1 = await age();
ok('the age reads two digits from the start', /^\d\d s ago$/.test(a1), a1);
const w1 = await page.$eval('#clock span', (e) => e.getBoundingClientRect().width);
await page.waitForTimeout(1200);
const w2 = await page.$eval('#clock span', (e) => e.getBoundingClientRect().width);
ok('and keeps its width as it counts', /^\d\d s ago$/.test(await age()) && Math.abs(w1 - w2) < 0.5, a1 + ' ' + w1 + ' -> ' + (await age()) + ' ' + w2);

// ---- the Burrow chips
await page.hover('#edges .edge:first-child'); c = await card();
ok('hover on a Burrow: what it is and how it is', /^burrow1 · reporting/.test(c) && /room 1/.test(c) && /set from the internet/.test(c) && /12 blocks of readings kept/.test(c), c);
await page.hover('#edges .edge:nth-child(2)'); c = await card();
ok('a Burrow that is not reporting says so, and why to worry', /^burrow3 · NOT reporting/.test(c) && /its times may be off/.test(c) && /2 not yet confirmed/.test(c) && /cannot reach the website/.test(c), c);
ok('signed out: no click-through (Devices is for staff)', (await page.$$('#edges [data-goto]')).length === 0 && !/Click/.test(c));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/header-card.png') });
await page.close();

role = 'admin';
page = await open('/');
await page.hover('#edges .edge:first-child'); c = await card();
ok('staff: the card says a click opens Devices', /Click for this Burrow on the Devices page\.$/.test(c), c);
await page.click('#edges .edge:first-child');
await page.waitForFunction(() => location.pathname === '/admin/edges');
ok('and the click goes there', true);
// from another page, a status count goes to the wall with just those
await page.click('#counts [data-status="alarm"]');
await page.waitForFunction(() => location.pathname === '/');
await page.waitForSelector('.wall .tile', { state: 'attached' }); await page.waitForTimeout(400);
ok('a status count clicked on another page: the wall, with just those', (await shown()) === 'Bin 34' && (await page.inputValue('#fstatus')) === 'alarm', await shown());

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'header OK');
process.exit(fails ? 1 : 0);
