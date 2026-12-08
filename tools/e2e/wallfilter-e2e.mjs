// The wall's numbers and sensor filter, in a real browser against a mock of the website's API:
//   cd tools/e2e && node wallfilter-e2e.mjs
// A click on a number shows just those bins and marks the number; "has air temp" finds the bins
// with an air sensor, including a board whose only BME280 answers at the "out" address (0x77).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, age, d) => ({ ts: T() - age, clk: 'ntp', edge: 'burrow1', room: 1, bin: n, team: 'Bin ' + n, period: 1,
  d: { moist1_pct: 40, probe_temps_c: [20.5], parts: [], bin: { bin: n, team: 'Bin ' + n, period: 1 }, ...d } });
const PARTS = (i, o) => [{ name: 'BME280 in (0x76)', ok: i }, { name: 'BME280 out (0x77)', ok: o }, { name: 'moisture probe (GP26)', ok: true },
  { name: 'VL53L0X compaction (0x29)', ok: true }, { name: 'DS18B20 bus (GP22)', ok: true }];
const now = () => ({ ts: T(), edges: {}, classes: {},
  bins: {
    u31: bin(31, 20, { parts: PARTS(false, false) }),                            // no air sensor
    u33: bin(33, 20, { out_temp_c: 22.4, out_hum_pct: 41, out_press_hpa: 1012, parts: PARTS(false, true) }),  // one sensor, at the "out" address
    u34: bin(34, 20, { out_temp_c: 23.1, out_hum_pct: 39 }),
    u35: bin(35, 20, { in_temp_c: 26.5, in_hum_pct: 80, out_temp_c: 21.0 }),      // both: air and room
    u36: bin(36, 900, {}),                                                       // quiet for 15 min
    u37: bin(37, 900, { out_temp_c: 22.0 }),
  },
  stats: { hours: 24, drops: 5, dropped: 3, recovered: 1, dropped_uids: ['u31', 'u36', 'u37'], recovered_uids: ['u31'] } });
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json(now());
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({}, 404);
  let f = path.join(DASH, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.addInitScript(() => { try { localStorage.clear(); } catch (x) { } });
await page.goto(W + '/'); await page.waitForSelector('.statbar button[data-stat]', { timeout: 15000 }); await page.waitForSelector('.tile');
const shown = () => page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.querySelector('.team').textContent).sort());
const pressed = () => page.$$eval('.statbar button[aria-pressed="true"]', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const stat = (k) => page.click('.statbar button[data-stat="' + k + '"]');

ok('all six bins to start with', (await shown()).length === 6, (await shown()).join(', '));
ok('"heard in 24 h" is the marked one', (await pressed()).join() === '6 heard in 24 h', (await pressed()).join());
ok('the number says 2 dropped off', (await page.textContent('.statbar button[data-stat="off"] b')) === '2');
await stat('off');
ok('a click on "dropped off, not back" shows those 2', (await shown()).join() === 'Bin 36,Bin 37', (await shown()).join());
ok('and it is marked as selected', (await pressed()).join() === '2 dropped off, not back', (await pressed()).join());
ok('the count beside the filters agrees', /^2 of 6 bins$/.test(await page.textContent('#shown')), await page.textContent('#shown'));
ok('a group with nothing to show is hidden', (await page.$$eval('.wall .group', (g) => g.filter((x) => !x.hidden).length)) === 1);
await stat('off');
ok('a second click shows all again', (await shown()).length === 6 && (await pressed()).join() === '6 heard in 24 h');
await stat('active');
ok('"active now" shows the 4 active', (await shown()).join() === 'Bin 31,Bin 33,Bin 34,Bin 35', (await shown()).join());
await stat('recovered');
ok('"dropped and recovered" shows the 1 the Burrows say came back', (await shown()).join() === 'Bin 31', (await shown()).join());
await stat('drops');
ok('"drops in all" shows every bin that dropped', (await shown()).join() === 'Bin 31,Bin 36,Bin 37', (await shown()).join());
await page.fill('#q', 'bin 3'); await page.selectOption('#fper', '2');
ok('other filters still narrow it (period 2: none)', (await shown()).length === 0);
await stat('off');
ok('a click on a number clears the other filters, so the number and the wall agree', (await shown()).length === 2 && (await page.inputValue('#q')) === '' && (await page.inputValue('#fper')) === '');
await stat('all');
ok('"heard in 24 h" shows all', (await shown()).length === 6);

// sensors
const opts = await page.$$eval('#fhas option', (o) => o.map((x) => x.textContent));
ok('the sensor list counts the bins', opts.includes('has air temp (4)') && opts.includes('has air pressure (1)') && opts.includes('has soil moisture (6)') && opts.includes('has light (0)'), opts.join(' | '));
await page.selectOption('#fhas', 'air');
ok('"has air temp": the 4 bins with an air sensor, whichever address it answers at', (await shown()).join() === 'Bin 33,Bin 34,Bin 35,Bin 37', (await shown()).join());
const tile = (n) => page.$eval('.wall .tile[data-uid="u' + n + '"]', (e) => e.textContent.replace(/\s+/g, ' ').toLowerCase());
ok('a board with one sensor at the "out" address shows it as air temp', /air temp ?22\.4 ?°c/.test(await tile(33)) && /air humidity ?41/.test(await tile(33)) && !/room temp/.test(await tile(33)), await tile(33));
ok('a board with both keeps air and room apart', /air temp ?26\.5/.test(await tile(35)) && /room temp ?21/.test(await tile(35)), await tile(35));
ok('a board with none shows a dash', /air temp ?– ?°c/.test(await tile(31)), await tile(31));
// parts: the two BME280 places are one air sensor
const partsTitle = (n) => page.$eval('.wall .tile[data-uid="u' + n + '"] .parts', (e) => e.textContent + ' | ' + (e.getAttribute('data-tip') || '').replace(/\n/g, '; ') + ' | ' + e.className);
ok('one BME280 answering at 0x77 is 4 parts of 4, no failure listed', /^parts 4\/4 \|/.test(await partsTitle(33)) && !/STOPPED/.test(await partsTitle(33)) && !/bad/.test(await partsTitle(33)), await partsTitle(33));
ok('and that bin is not in WARN for it', await page.$eval('.wall .tile[data-uid="u33"]', (e) => !/warn/.test(e.className)), await page.$eval('.wall .tile[data-uid="u33"]', (e) => e.className));
ok('no BME280 at all is one missing part of 4, not two of 5', /^parts 3\/4 \|/.test(await partsTitle(31)) && (await partsTitle(31)).split('STOPPED').length === 2, await partsTitle(31));
await stat('off');
ok('a number clears the sensor filter too', (await page.inputValue('#fhas')) === '' && (await shown()).length === 2);
await page.selectOption('#fhas', 'air');
ok('number and sensor together: dropped off AND has air temp', (await shown()).join() === 'Bin 37', (await shown()).join());
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wallfilter.png') });
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'wall filters OK');
process.exit(fails ? 1 : 0);
