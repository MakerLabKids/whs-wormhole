// A part a bin never had is no warning; one it had and lost is. In a real browser against a mock:
//   cd tools/e2e && node partswarn-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const IN = 'BME280 in (0x76)', OUT = 'BME280 out (0x77)', DS = 'DS18B20 bus (GP22)', VL = 'VL53L0X compaction (0x29)', MO = 'moisture probe (GP26)';
const parts = (ok) => [IN, OUT, MO, VL, DS].map((name) => ({ name, ok: ok.includes(name) }));
const bin = (n, ok, extra) => ({ ts: T() - 20, clk: 'ntp', edge: 'burrow1', room: 1, bin: n, team: 'Bin ' + n, period: 1,
  d: { moist1_pct: 40, parts: parts(ok), bin: { bin: n }, ...extra } });
let sendHad = true;
const now = () => ({ ts: T(), edges: {}, classes: {}, stats: null,
  bins: {
    u31: bin(31, [MO, VL, DS]),                                // never had a BME: NOMINAL, parts 3/3
    u32: bin(32, [MO, VL, DS]),                                // had a BME at 0x77, it stopped: WARN, parts 3/4
    u33: bin(33, [OUT, MO, VL, DS], { out_temp_c: 22 }),       // BME at 0x77 answering: NOMINAL, 4/4
    u34: bin(34, [MO, DS]),                                    // had a distance sensor, it stopped: WARN
    u35: bin(35, [MO, DS]),                                    // never had a distance sensor (nor a BME): NOMINAL, 2/2
  },
  ...(sendHad ? { parts_had: { u31: [MO, VL, DS], u32: [OUT, MO, VL, DS], u33: [OUT, MO, VL, DS], u34: [MO, VL, DS], u35: [MO, DS] } } : {}) });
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
const errs = [];
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(W + '/'); await page.waitForSelector('.tile', { state: 'attached' }); await page.waitForTimeout(500);
  return page;
}
let page = await open();
const tile = (uid) => page.$eval('.wall .tile[data-uid="' + uid + '"]', (t) => ({ st: t.querySelector('.lamp').textContent.trim(), parts: t.querySelector('.parts').textContent.trim(), bad: t.querySelector('.parts').classList.contains('bad') }));
let t = await tile('u31');
ok('never had a BME: no warning, parts 3/3', t.st === 'NOMINAL' && t.parts === 'parts 3/3' && !t.bad, JSON.stringify(t));
t = await tile('u32');
ok('had a BME and it stopped: WARN, parts 3/4', t.st === 'WARN' && t.parts === 'parts 3/4' && t.bad, JSON.stringify(t));
t = await tile('u33');
ok('a BME answering at 0x77: no warning, parts 4/4', t.st === 'NOMINAL' && t.parts === 'parts 4/4', JSON.stringify(t));
t = await tile('u34');
ok('had a distance sensor and it stopped: WARN', t.st === 'WARN' && t.parts === 'parts 2/3', JSON.stringify(t));
t = await tile('u35');
ok('never had one (nor a BME): no warning, 2/2', t.st === 'NOMINAL' && t.parts === 'parts 2/2', JSON.stringify(t));
ok('the count at the top agrees: 2 WARN', (await page.$eval('#counts [data-status="warn"]', (b) => b.textContent.trim().split(' ')[0])) === '2');

await page.hover('.wall .tile[data-uid="u32"] .parts');
await page.waitForSelector('.tipcard:not([hidden])');
let c = await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' '));
ok('hovering the parts lists them: which stopped, which were never fitted', /^Parts: 3 of 4 answering/.test(c) && /STOPPED answering: BME280 air sensor/.test(c) && /ok: DS18B20/.test(c), c);
await page.hover('.wall .tile[data-uid="u35"] .parts'); await page.waitForTimeout(150);
c = await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' '));
ok('and on a bin without some parts: "not fitted", not a failure', /not fitted \(never seen on this bin\): VL53L0X/.test(c) && /not fitted .*BME280 air sensor/.test(c) && !/STOPPED/.test(c), c);
await page.hover('.wall .tile[data-uid="u32"] .lamp'); await page.waitForTimeout(150);
c = await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
const why = await page.$eval('.wall .tile[data-uid="u32"] .lamp', (e) => e.getAttribute('title') || e.getAttribute('data-tip') || '');
ok('the status says why: the part that stopped', /BME280 air sensor .* stopped answering \(warn\)/.test(why + ' ' + c), why + ' | ' + c);
await page.selectOption('#fstatus', 'warn');
ok('the WARN filter finds just the two that lost a part', (await page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.uid).sort().join(' '))) === 'u32 u34');
await page.close();

// an older website that does not send what each bin had: every part counts, as before
sendHad = false;
page = await open();
t = await tile('u31');
ok('without that list (old website): as before, a missing BME is a warning', t.st === 'WARN' && t.parts === 'parts 3/4', JSON.stringify(t));

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'parts warnings OK');
process.exit(fails ? 1 : 0);
