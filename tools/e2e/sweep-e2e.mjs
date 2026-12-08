// The site-wide rule, hover tells more and a click takes you there, in a real browser against a mock:
//   cd tools/e2e && node sweep-e2e.mjs
// Any plain title="" becomes the site's card; the Devices page's numbers, events, alerts and code
// table link to the bins and Burrows they mention; the wall takes those links.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, edge, age) => ({ ts: T() - age, clk: 'ntp', edge, room: 1, bin: n, team: 'Bin ' + n, period: 1, d: { moist1_pct: 40, parts: [], bin: { bin: n } } });
const bins = { u31: bin(31, 'burrow0', 20), u32: bin(32, 'burrow1', 20), u33: bin(33, 'burrow1', 20), u34: bin(34, 'burrow1', 900) };
const edgeRow = (name, room, quiet) => ({ edge: name, room, ts: T() - 10, clk: 'ntp', last_seen: T() - 10, status: { edge: name, room, bins: name === 'burrow1' ? 3 : 1, quiet, cloud_ok: true, tunnel: { state: 'ok' }, net: {} },
  bins: [] });
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'admin', team: { id: 1, name: 'admin' }, first_name: 'admin' });
  if (u.pathname === '/api/now') return json({ ts: T(), classes: {}, stats: null, bins,
    edges: { burrow0: { edge: 'burrow0', room: 0, ts: T() - 10, clk: 'ntp', seen: T() - 10, castings: 3, cloud_ok: true }, burrow1: { edge: 'burrow1', room: 1, ts: T() - 10, clk: 'ntp', seen: T() - 10, castings: 9, cloud_ok: true } } });
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
  if (u.pathname === '/api/admin/edges') return json({ ok: true, edges: [edgeRow('burrow0', 0, []), edgeRow('burrow1', 1, ['u34'])] });
  if (u.pathname === '/api/admin/alerts') return json({ ok: true, open: [{ key: 'event:burrow1:opal', edge: 'burrow1', text: 'Wi-Fi fallback up via Loki', opened_at: T() - 600 }], standing: [], closed: [] });
  if (u.pathname === '/api/admin/events') {
    if (u.searchParams.get('kind') === 'bin.log') return json({ ok: true, events: [{ id: 9, ts: T() - 30, edge: 'burrow1', kind: 'bin.log', level: 'info', text: 'Bin 33 [ 12s] code: started on aaaa330', data: { uid: 'u33', bin: 33 } }] });
    return json({ ok: true, events: [{ id: 5, ts: T() - 60, edge: 'burrow1', kind: 'bin.quiet', level: 'warn', text: 'Bin 34 (bin 34) silent for 10 min', data: { uid: 'u34' } }] });
  }
  if (u.pathname === '/api/admin/rollout') return json({ ok: true, rollouts: [], open: null });
  if (u.pathname === '/api/admin/pico') return json({ ok: true, releases: [{ version: 'aaaa330', created_by: 'admin' }], targets: [],
    bins: [{ uid: 'u33', name: 'Bin 33', bin: 33, ts: T() - 20, edge: 'burrow1', code: 'aaaa330' }] });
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
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
let native = 0; page.on('dialog', (d) => { native++; d.dismiss(); });
const card = async () => (await page.$('.tipcard:not([hidden])')) ? (await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' ').trim())) : '';
const shown = async () => (await page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.uid))).sort().join(' ');

// ---- any plain title becomes the site's card
await page.goto(W + '/'); await page.waitForSelector('.wall .tile', { state: 'attached' }); await page.waitForTimeout(400);
ok('the wall\'s "seen" filter has a plain title to start with', (await page.$eval('#fseen', (e) => e.getAttribute('title') || '')).length > 10);
await page.hover('#fseen'); await page.waitForTimeout(150);
let c = await card();
ok('hovering it shows the site\'s card with that text', /Active: a reading in the last 2 minutes/.test(c), c);
ok('and the browser\'s own tooltip is gone (no title left)', (await page.$eval('#fseen', (e) => e.getAttribute('title'))) === null);
await page.hover('#live'); await page.waitForTimeout(150);
ok('the "polling / live" dot in the top bar too', (await card()).length > 3, await card());
await page.mouse.move(700, 900); await page.waitForTimeout(100);

// ---- Devices: numbers and names are links
await page.goto(W + '/admin/edges'); await page.waitForSelector('.card.device'); await page.waitForTimeout(300);
ok('each Burrow card has an id to land on', (await page.$('#dev-burrow1')) !== null);
await page.hover('#dev-burrow1 a[href="/?burrow=burrow1"]'); await page.waitForTimeout(150);
ok('"bins 3" says what a click does', /Click to see them on the wall/.test(await card()), await card());
await page.click('#dev-burrow1 a[href="/?burrow=burrow1"]');
await page.waitForFunction(() => location.pathname === '/'); await page.waitForSelector('.wall .tile', { state: 'attached' }); await page.waitForTimeout(400);
ok('a click: the wall with burrow1\'s bins', (await shown()) === 'u32 u33 u34', await shown());
ok('a chip says so, and the address is plain again', /the bins in burrow1's list/.test(await page.textContent('#linkedchip')) && (await page.evaluate(() => location.search)) === '', await page.textContent('#linkedchip'));
ok('the Burrow is marked on the tiles', (await page.$eval('.wall .tile[data-uid="u32"] [data-f="burrow"]', (e) => getComputedStyle(e).borderTopColor)) !== 'rgba(0, 0, 0, 0)');
await page.click('#linkedx');
ok('the chip\'s ✕: every bin', (await shown()) === 'u31 u32 u33 u34' && (await page.textContent('#linkedchip')) === '');
await page.goBack(); await page.waitForSelector('.card.device'); await page.waitForTimeout(300);
await page.click('#dev-burrow1 a[href^="/?bins="]');
await page.waitForFunction(() => location.pathname === '/'); await page.waitForSelector('.wall .tile', { state: 'attached' }); await page.waitForTimeout(400);
ok('"1 bin silent over 10 min": the wall with that bin', (await shown()) === 'u34' && /the 1 bin you came for/.test(await page.textContent('#linkedchip')), await shown());
await page.goBack(); await page.waitForSelector('.card.device'); await page.waitForTimeout(300);

const evLinks = await page.$$eval('.events a', (as) => as.map((a) => a.getAttribute('href')));
ok('events: the Burrow and the bin are links', evLinks.includes('#dev-burrow1') && evLinks.includes('/bin/u34') && evLinks.includes('/bin/u33'), evLinks.join(' '));
const alertLinks = await page.$$eval('.events li.alert a', (as) => as.map((a) => a.getAttribute('href')));
ok('an alert\'s Burrow is a link to its card', alertLinks.includes('#dev-burrow1'), alertLinks.join(' '));
const picoLinks = await page.$$eval('.picotable tbody tr a', (as) => as.map((a) => a.getAttribute('href')));
ok('the code table: bin number and name go to the bin, the Burrow to its card', picoLinks.filter((h) => h === '/bin/u33').length === 2 && picoLinks.includes('#dev-burrow1'), picoLinks.join(' '));
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.click('.picotable tbody tr a[href="#dev-burrow1"]'); await page.waitForTimeout(900);
const top = await page.$eval('#dev-burrow1', (e) => Math.round(e.getBoundingClientRect().top));
ok('clicking the Burrow lands on its card, which glows', top >= -5 && top < 400 && (await page.$eval('#dev-burrow1', (e) => e.classList.contains('landed'))), 'top ' + top);
await page.click('.events a[href="/bin/u34"]');
await page.waitForFunction(() => location.pathname === '/bin/u34');
ok('a bin in an event goes to the bin\'s page', true);

// ---- the top bar's Burrow chip lands on its card from anywhere
await page.goto(W + '/'); await page.waitForSelector('#edges .edge'); await page.waitForTimeout(300);
await page.click('#edges .edge:nth-child(2)');
await page.waitForFunction(() => location.pathname === '/admin/edges' && location.hash === '#dev-burrow1');
await page.waitForSelector('#dev-burrow1.landed', { timeout: 5000 });
ok('the top bar\'s burrow1 chip: Devices, landed on burrow1\'s card', true);

// ---- links into the wall by status, teacher, period
await page.goto(W + '/?status=stale'); await page.waitForSelector('.wall .tile', { state: 'attached' }); await page.waitForTimeout(400);
ok('/?status=stale: just the stale ones, the filter set', (await shown()) === 'u34' && (await page.inputValue('#fstatus')) === 'stale', await shown());

ok('never a browser box, no page errors', native === 0 && errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'sweep OK');
process.exit(fails ? 1 : 0);
