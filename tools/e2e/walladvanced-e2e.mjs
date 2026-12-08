// The wall's advanced filters, in a real browser against a mock of the website's API:
//   cd tools/e2e && node walladvanced-e2e.mjs
// Conditions picked from lists (which Burrow, time since the last reading, soil temp above /
// below / between, ...), match all or any, group by, sort by; kept on this browser.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, age, edge, period, d) => ({ ts: T() - age, clk: 'ntp', edge, room: 1, bin: n, team: 'Bin ' + n, period,
  d: { moist1_pct: 40, parts: [], code: 'abc1234', bin: { bin: n, team: 'Bin ' + n, period }, ...d } });
const now = () => ({ ts: T(), edges: {}, classes: {}, stats: null,
  bins: {
    u31: bin(31, 20, 'burrow0', 1, { probe_temps_c: [18.0], rssi: -50 }),
    u32: bin(32, 20, 'burrow1', 1, { probe_temps_c: [22.5], rssi: -70 }),
    u33: bin(33, 20, 'burrow1', 2, { probe_temps_c: [26.0, 19.0], rssi: -60, out_temp_c: 22.4 }),
    u34: bin(34, 400, 'burrow1', 2, { probe_temps_c: [30.5], rssi: -80 }),          // quiet for almost 7 min
    u35: bin(35, 20, 'burrow0', 3, { rssi: -45, code: 'old0001' }),                 // no soil probe
    u36: bin(36, 1900, 'burrow0', 3, { probe_temps_c: [21.0], rssi: -55 }),         // quiet for over half an hour
  } });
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

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
let page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(W + '/'); await page.waitForSelector('#advbtn', { timeout: 15000 }); await page.waitForSelector('.tile');
const shown = () => page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.querySelector('.team').textContent));
const sorted = async () => (await shown()).slice().sort();
const groups = () => page.$$eval('.wall .group', (gs) => gs.filter((g) => !g.hidden).map((g) => g.querySelector('h2').textContent.trim() + ': ' +
  Array.from(g.querySelectorAll('.tile')).filter((t) => !t.hidden).map((t) => t.querySelector('.team').textContent.replace('Bin ', '')).join(' ')));
const setRule = async (i, f, op, a, b) => {
  await page.selectOption('.advrow select[data-path="' + i + '"][data-p="f"]', f);
  await page.selectOption('.advrow select[data-path="' + i + '"][data-p="op"]', op);
  const A = '.advrow [data-path="' + i + '"][data-p="a"]';
  if (a !== undefined) { if (await page.$eval(A, (e) => e.tagName) === 'SELECT') await page.selectOption(A, a); else await page.fill(A, String(a)); }
  if (b !== undefined) await page.fill('.advrow [data-path="' + i + '"][data-p="b"]', String(b));
};

ok('the panel is closed to start with, every bin shown', (await page.$eval('.advp', (e) => e.hidden)) && (await shown()).length === 6);
await page.click('#advbtn');
ok('it opens and says there are no conditions', /no conditions yet/.test(await page.textContent('.advp')));
const fieldLabels = async () => { await page.click('#advadd'); return page.$$eval('.advrow select[data-path="0"][data-p="f"] option', (o) => o.map((x) => x.textContent)); };
const labels = await fieldLabels();
ok('the list of things to ask about', ['Burrow', 'time since last reading', 'soil temp (any probe)', 'air temp', 'Wi-Fi signal', 'code version', 'status', 'period'].every((l) => labels.includes(l)), labels.join(' | '));
ok('a condition not filled in yet hides nothing', (await shown()).length === 6);

// which Burrow
await setRule(0, 'burrow', 'is');
const burrows = await page.$$eval('.advrow select[data-path="0"][data-p="a"] option', (o) => o.map((x) => x.textContent));
ok('the Burrows offered are the ones the bins report through', burrows.join() === 'choose…,burrow0,burrow1', burrows.join());
await setRule(0, 'burrow', 'is', 'burrow1');
ok('Burrow is burrow1', (await sorted()).join() === 'Bin 32,Bin 33,Bin 34', (await sorted()).join());
ok('the button counts the conditions set', /advanced filters \(1\)/.test(await page.textContent('#advbtn')));
ok('the count of bins agrees', /^3 of 6 bins$/.test(await page.textContent('#shown')), await page.textContent('#shown'));
await setRule(0, 'burrow', 'not', 'burrow1');
ok('Burrow is not burrow1', (await sorted()).join() === 'Bin 31,Bin 35,Bin 36', (await sorted()).join());

// time since the last reading, with the time given
await setRule(0, 'since', 'gt', 5);
ok('no reading for more than 5 minutes', (await sorted()).join() === 'Bin 34,Bin 36', (await sorted()).join());
await setRule(0, 'since', 'gt', 30);
ok('no reading for more than 30 minutes', (await sorted()).join() === 'Bin 36', (await sorted()).join());
await setRule(0, 'since', 'lt', 2);
ok('a reading in the last 2 minutes', (await sorted()).join() === 'Bin 31,Bin 32,Bin 33,Bin 35', (await sorted()).join());

// soil temp above / below / between / none
await setRule(0, 'soil', 'gt', 25);
ok('soil temp above 25 (any probe)', (await sorted()).join() === 'Bin 33,Bin 34', (await sorted()).join());
await setRule(0, 'soil', 'lt', 20);
ok('soil temp below 20 (any probe: bin 33 has one at 19)', (await sorted()).join() === 'Bin 31,Bin 33', (await sorted()).join());
await setRule(0, 'soil', 'between', 20, 23);
ok('soil temp between 20 and 23', (await sorted()).join() === 'Bin 32,Bin 36', (await sorted()).join());
ok('the unit is shown', /°C/.test(await page.textContent('.advrow')));
await setRule(0, 'soil', 'none');
ok('has no soil temp reading', (await sorted()).join() === 'Bin 35', (await sorted()).join());

// two conditions: all, then any
await setRule(0, 'soil', 'gt', 20);
await page.click('#advadd');
await setRule(1, 'burrow', 'is', 'burrow0');
ok('all of: soil above 20 AND burrow0', (await sorted()).join() === 'Bin 36', (await sorted()).join());
await page.selectOption('#advmatch', 'any');
ok('any of: soil above 20 OR burrow0', (await sorted()).join() === 'Bin 31,Bin 32,Bin 33,Bin 34,Bin 35,Bin 36', (await sorted()).join());
await setRule(0, 'soil', 'gt', 28);
ok('any of: soil above 28 OR burrow0', (await sorted()).join() === 'Bin 31,Bin 34,Bin 35,Bin 36', (await sorted()).join());
await page.click('.advrow button[data-act="del"][data-path="1"]');
ok('removing a condition', (await sorted()).join() === 'Bin 34', (await sorted()).join());
await page.click('.advrow button[data-act="del"][data-path="0"]');
ok('and the last one: all bins again', (await shown()).length === 6);

// typing keeps the cursor in the box (the panel is not rebuilt under the fingers)
await page.click('#advadd'); await setRule(0, 'since', 'gt');
await page.click('.advrow input[data-p="a"]'); await page.keyboard.type('30');
ok('typing a number: the box keeps the cursor and the wall follows', (await page.evaluate(() => document.activeElement && document.activeElement.dataset.p)) === 'a' && (await sorted()).join() === 'Bin 36');
await page.click('.advrow button[data-act="del"][data-path="0"]');

// group and sort
ok('grouped by class and period as usual', (await groups()).join(' / ') === 'Period 1: 31 32 / Period 2: 33 34 / Period 3: 35 36', (await groups()).join(' / '));
await page.selectOption('#advgroup', 'burrow');
ok('group by Burrow', (await groups()).join(' / ') === 'Burrow: burrow0: 31 35 36 / Burrow: burrow1: 32 33 34', (await groups()).join(' / '));
await page.selectOption('#advsort', 'rssi');
ok('and sort by Wi-Fi signal, lowest first, inside each group', (await groups()).join(' / ') === 'Burrow: burrow0: 36 31 35 / Burrow: burrow1: 34 32 33', (await groups()).join(' / '));
await page.selectOption('#advdir', 'desc');
ok('highest first', (await groups()).join(' / ') === 'Burrow: burrow0: 35 31 36 / Burrow: burrow1: 33 32 34', (await groups()).join(' / '));
await page.selectOption('#advgroup', 'none');
await page.selectOption('#advsort', 'soil');
await page.selectOption('#advdir', 'desc');
ok('one list, sorted by soil temp, hottest first, the bin with none last', (await groups()).join(' / ') === 'All bins: 34 32 36 33 31 35', (await groups()).join(' / '));
await page.selectOption('#advgroup', 'code');
ok('group by code version', (await groups()).length === 2 && (await groups()).some((g) => /^code version: old0001: 35$/.test(g)), (await groups()).join(' / '));
ok('the button counts grouping and sorting too', /advanced filters \(2\)/.test(await page.textContent('#advbtn')), await page.textContent('#advbtn'));

// it works with the quick filters and the numbers above
await page.selectOption('#advgroup', 'burrow'); await page.selectOption('#advsort', '');
await page.selectOption('#fper', '2');
ok('with a quick filter (period 2): both must pass', (await groups()).join(' / ') === 'Burrow: burrow1: 33 34', (await groups()).join(' / '));
await page.selectOption('#fper', '');

// ---- the same readings in the same places on every tile, and the asked-about values marked
await page.selectOption('#advgroup', ''); await page.selectOption('#advsort', '');
const labels2 = await page.$$eval('.wall .tile', (ts) => ts.map((t) => Array.from(t.querySelectorAll('.rd .k')).map((k) => k.textContent).join(',')));
ok('every tile lists the same readings in the same order, whatever the bin has', new Set(labels2).size === 1 && labels2[0] === 'air temp,air humidity,soil temp,soil moisture,air pressure,surface', labels2.join(' / '));
const heights = await page.$$eval('.wall .tile', (ts) => ts.filter((t) => !t.hidden).map((t) => Math.round(t.getBoundingClientRect().height)));
ok('every tile is the same height, also the one with two soil probes', new Set(heights).size === 1, heights.join(','));
ok('a bin without a reading shows a dash in its place', /^–/.test(await page.$eval('.wall .tile[data-uid="u35"] [data-f="soil"]', (e) => e.textContent)));
const box = (uid, f) => page.$eval('.wall .tile[data-uid="' + uid + '"] [data-f="' + f + '"]', (e) => { const cs = getComputedStyle(e), r = e.getBoundingClientRect();
  const t = e.closest('.tile').getBoundingClientRect();     // where the value sits INSIDE its tile, and the tile's size
  return { border: cs.borderTopColor, bw: cs.borderTopWidth, bg: cs.backgroundColor, outline: cs.outlineStyle + ' ' + cs.outlineColor, x: Math.round(r.x - t.x), y: Math.round(r.y - t.y), w: Math.round(r.width), h: Math.round(r.height), tw: Math.round(t.width), th: Math.round(t.height) }; });
const tileBox = (uid) => page.$eval('.wall .tile[data-uid="' + uid + '"]', (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); });
const before = { soil: await box('u32', 'soil'), tile: await tileBox('u32'), moist: await box('u32', 'moist') };
ok('unmarked: the box is there (1px) but not seen', before.soil.bw === '1px' && before.soil.border === 'rgba(0, 0, 0, 0)' && before.soil.outline.startsWith('none'), JSON.stringify(before.soil));
await page.click('#advadd'); await setRule(0, 'soil', 'gt', 1);
let m = await box('u32', 'soil');
ok('a value in the question gets a coloured border and a tint', m.border === 'rgb(46, 125, 188)' && m.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(m));
ok('on every tile, also one with no reading there', (await box('u35', 'soil')).border === 'rgb(46, 125, 188)');
ok('and nothing moved: the value is where it was in its tile, the same size, and the tile too', m.x === before.soil.x && m.y === before.soil.y && m.w === before.soil.w && m.h === before.soil.h && m.tw === before.soil.tw && m.th === before.soil.th, JSON.stringify([before.soil, m]));
ok('the other values stay unmarked', (await box('u32', 'moist')).border === 'rgba(0, 0, 0, 0)');
ok('the condition in the panel carries the same colour', /rgb\(46, 125, 188\)/.test(await page.$eval('.advp select[data-path="0"][data-p="f"]', (e) => e.style.boxShadow)));
await page.click('#advadd'); await setRule(1, 'burrow', 'is', 'burrow1');
ok('a second thing asked about gets a second colour (here on the tile\'s foot)', (await box('u32', 'burrow')).border === 'rgb(142, 68, 173)' && (await box('u32', 'soil')).border === 'rgb(46, 125, 188)', JSON.stringify(await box('u32', 'burrow')));
await page.selectOption('#advsort', 'moist'); await page.selectOption('#advdir', 'asc');
m = await box('u32', 'moist');
ok('the value sorted by gets a dashed line, green for lowest first', /^dashed rgb\(46, 157, 67\)$/.test(m.outline), m.outline);
ok('and it too moves nothing', m.x === before.moist.x && m.y === before.moist.y && m.w === before.moist.w && m.th === before.moist.th, JSON.stringify(m));
await page.selectOption('#advdir', 'desc');
ok('red for highest first', /^dashed rgb\(198, 40, 40\)$/.test((await box('u32', 'moist')).outline), (await box('u32', 'moist')).outline);
await page.selectOption('#advsort', 'soil');
m = await box('u32', 'soil');
ok('asked about AND sorted by: both marks at once', m.border === 'rgb(46, 125, 188)' && /^dashed/.test(m.outline), JSON.stringify(m));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wallmarks.png') });
await page.click('#advclear');
ok('cleared: no marks left', (await box('u32', 'soil')).border === 'rgba(0, 0, 0, 0)' && (await box('u32', 'soil')).outline.startsWith('none'));
await page.selectOption('#fhas', 'air');
ok('a quick "has air temp" marks air temp too', (await box('u33', 'air')).border === 'rgb(46, 125, 188)');
await page.selectOption('#fhas', '');
await page.selectOption('#advgroup', 'burrow');

// kept on this browser
await page.click('#advadd'); await setRule(0, 'soil', 'gt', 25);
await page.close();
page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(W + '/'); await page.waitForSelector('.tile', { state: 'attached' }); await page.waitForTimeout(300);
ok('after a reload the conditions, grouping and open panel are as they were', (await groups()).join(' / ') === 'Burrow: burrow1: 33 34' && !(await page.$eval('.advp', (e) => e.hidden)), (await groups()).join(' / '));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/walladvanced.png') });
await page.click('#advclear');
ok('clear all: every bin, the usual groups', (await groups()).join(' / ') === 'Period 1: 31 32 / Period 2: 33 34 / Period 3: 35 36' && /^advanced filters$/.test(await page.textContent('#advbtn')), (await groups()).join(' / '));
await page.click('#advbtn');
ok('closing the panel', await page.$eval('.advp', (e) => e.hidden));

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'advanced filters OK');
process.exit(fails ? 1 : 0);
