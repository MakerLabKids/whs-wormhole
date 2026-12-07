// The teacher's Calibrate page against a local Worker. This script plays the Burrow: it posts
// snapshots (the roster, then what the bins report) and reads the mode from the replies.
import { chromium } from 'playwright';
const W = 'http://127.0.0.1:8787', SHOTS = process.env.SHOTS || '.';
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!cond) fails++; };
const post = (path, body, headers = {}) => fetch(W + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const snapshot = async (extra = {}) => (await post('/v1/edge/snapshot', { edge: 'burrow1', room: 1, ts: Math.floor(Date.now() / 1000), clk: 'ntp', bins: {}, status: {}, ...extra }, { authorization: 'Bearer tok1' })).json();

const U = (n) => 'aa0000000000' + String(n).padStart(4, '0');
const roster = [];
for (let i = 0; i < 6; i++) roster.push({ uid: U(i), name: 'Team ' + (30 + i), team: 'Team ' + (30 + i), period: i < 4 ? 1 : 2, bin: 30 + i, room: 1 });
let r = await post('/api/admin/bootstrap', { name: 'quincy', password: 'password123', bootstrap: 'bootstrap-me' });
ok('bootstrap admin', r.ok || r.status === 409, 'status ' + r.status);
ok('the Burrow reports six bins', (await snapshot({ roster })).ok);

const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } }); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(W + '/login'); await page.waitForTimeout(800);
await page.click('#staff'); await page.fill('#sn', 'quincy'); await page.fill('#pp', 'password123'); await page.click('#lf button[type=submit]');
await page.waitForTimeout(1200);
await page.goto(W + '/admin/cal'); await page.waitForSelector('#calstart', { timeout: 15000 });
ok('the tab is there', (await page.textContent('.tabs')).includes('Calibrate'));
ok('six bins listed, none ticked', (await page.$$('.calpick')).length === 6 && (await page.$$('.calpick:checked')).length === 0);
ok('the defaults show', (await page.inputValue('#cal_dist_long_mm')) === '175' && (await page.inputValue('#cal_dist_short_mm')) === '50');

// the teacher's own numbers
await page.fill('#cal_dist_long_mm', '182'); await page.fill('#cal_dist_short_mm', '45'); await page.click('#calf button[type=submit]');
await page.waitForFunction(() => document.querySelector('#calsaved').textContent === 'Saved.' && document.querySelector('#cal_dist_long_mm').value === '182', null, { timeout: 5000 });
ok('the numbers are saved', true);
await page.fill('#cal_dist_short_mm', '180'); await page.click('#calf button[type=submit]');
await page.waitForFunction(() => /short distance/.test(document.querySelector('#calmsg').textContent), null, { timeout: 5000 });
ok('a short distance next to the empty one is refused, in words', true);
await page.fill('#cal_dist_short_mm', '45');

// start needs bins
await page.click('#calstart');
ok('start with nothing ticked: asks', /Tick at least one bin/.test(await page.textContent('#calmsg')));
await page.click('[data-pick="p1"]');
ok('"period 1" ticks its four bins', (await page.$$('.calpick:checked')).length === 4);
await page.click('#calstart'); await page.waitForSelector('#calshort', { timeout: 5000 });
let s = await snapshot();
ok('the Burrow now gets the mode, for the four bins, with the teacher\'s numbers', s.cal && s.cal.mode === 'base' && s.cal.uids.length === 4 && s.cal.cfg.dist_long_mm === 182 && s.cal.cfg.dist_short_mm === 45, JSON.stringify(s.cal));
ok('numbers locked while on', await page.isDisabled('#cal_dist_long_mm'));

// the bins report their empty distance; one sensor is way off, one refuses
const st = (session, mode, off) => ({ s: session, mode, data: { distance: { scale: 1, offset: off } }, pts: { dist_long: 182 - off }, notes: {} });
await snapshot({ cal_state: {
  [U(0)]: st(s.cal.session, 'base', -14), [U(1)]: st(s.cal.session, 'base', -17), [U(2)]: st(s.cal.session, 'base', -58),
  [U(3)]: { s: s.cal.session, mode: 'base', data: {}, pts: {}, notes: { dist_long: 'reads 420, the empty bin is 182' } },
} });
await page.waitForFunction(() => document.querySelectorAll('#calbins tbody tr').length === 6 && /\+14 mm/.test(document.querySelector('#calbins').textContent), null, { timeout: 12000 });
const rows = await page.$$eval('#calbins tbody tr', (trs) => trs.map((tr) => ({ text: tr.textContent, odd: tr.querySelectorAll('.calodd').length })));
ok('each bin shows how far off its sensor reads', /\+14 mm/.test(rows[0].text) && /\+17 mm/.test(rows[1].text) && /\+58 mm/.test(rows[2].text));
ok('the odd sensor is marked, the others are not', rows[2].odd === 1 && rows[0].odd === 0 && rows[1].odd === 0);
ok('a refused point says why', /reads 420/.test(rows[3].text));
ok('progress per bin', /empty/.test(rows[0].text) && /waiting/.test(rows[3].text) && /not ticked/.test(rows[4].text));
await page.screenshot({ path: SHOTS + '/cal-1-general.png', fullPage: true });

// the short step
await page.click('#calshort'); await page.waitForSelector('#calbase', { timeout: 5000 });
s = await snapshot();
ok('the short step reaches the Burrow', s.cal.mode === 'short');
await snapshot({ cal_state: { [U(0)]: { s: s.cal.session, mode: 'short', data: { distance: { scale: 0.95, offset: -4.2 }, moist1: { scale: -76.9, offset: 176.9 }, '28ff000000000001': { scale: 1, offset: -0.4 } }, pts: { dist_long: 196, dist_short: 52 }, notes: {} } } });
await page.waitForFunction(() => /empty, short/.test(document.querySelector('#calbins tbody tr').textContent), null, { timeout: 12000 });
const first = await page.textContent('#calbins tbody tr');
ok('short distance, probe offset and moisture voltages show', /\+7 mm/.test(first) && /\+0\.40 °C/.test(first) && /dry 2\.30 V/.test(first) && /wet 1\.00 V/.test(first), first.replace(/\s+/g, ' ').slice(0, 200));
await page.screenshot({ path: SHOTS + '/cal-2-short.png', fullPage: true });

// stop
await page.click('#calstop'); await page.waitForSelector('#calstart', { timeout: 5000 });
ok('stopped: nothing rides to the Burrow', (await snapshot()).cal === undefined);
ok('the results stay on the page', /\+58 mm/.test(await page.textContent('#calbins')));
// a second run, temperature only
await page.uncheck('.caldo[value="dist"]'); await page.uncheck('.caldo[value="moist"]');
await page.click('[data-pick="all"]'); await page.click('#calstart'); await page.waitForSelector('#calstop', { timeout: 5000 });
s = await snapshot();
ok('a second run for the ice water only', JSON.stringify(s.cal.cfg.do) === '["temp"]' && s.cal.uids.length === 6, JSON.stringify(s.cal.cfg.do));
await page.click('#calstop'); await page.waitForSelector('#calstart', { timeout: 5000 });

// ---- one bin at a time: from a bin's own page link, /admin/cal?bin=<uid>
await page.goto(W + '/admin/cal?bin=' + U(1)); await page.waitForSelector('#calonego', { timeout: 15000 });
ok('the bin from the link is already chosen', (await page.inputValue('#calone')) === U(1));
await page.check('.caldo[value="dist"]');
await page.click('#calonego'); await page.waitForSelector('#calonesteps li', { timeout: 5000 });
s = await snapshot();
ok('one bin: the Burrow gets the mode for that bin only', s.cal && s.cal.mode === 'base' && JSON.stringify(s.cal.uids) === JSON.stringify([U(1)]) && s.cal.cfg.do.includes('dist'), JSON.stringify(s.cal));
ok('one bin: says it has not been heard yet, and lists the steps', /Not heard from the bin/.test(await page.textContent('#calonesteps')) && (await page.$$('#calonesteps li')).length === 3 && (await page.$$('#calonesteps li.done')).length === 0, await page.textContent('#calonesteps'));
ok('one bin: the title names it', /Calibrating one bin: Bin 31/.test(await page.textContent('#calmode')));
await snapshot({ cal_state: { [U(1)]: { s: s.cal.session, mode: 'base', data: { distance: { scale: 1, offset: -17 } }, pts: { dist_long: 199 }, notes: {} } } });
await page.waitForFunction(() => document.querySelectorAll('#calonesteps li.done').length === 1, null, { timeout: 12000 });
ok('one bin: the empty distance shows as taken', /read 199 mm for 182 mm/.test(await page.textContent('#calonesteps li.done')));
await page.click('#calshort'); await page.waitForSelector('#calbase', { timeout: 5000 });
s = await snapshot();
ok('one bin: the short step reaches the Burrow', s.cal.mode === 'short' && s.cal.uids.length === 1);
await snapshot({ cal_state: { [U(1)]: { s: s.cal.session, mode: 'short', data: {}, pts: { dist_long: 199 }, notes: { dist_short: 'reads 190: like the empty bin (199)' } } } });
await page.waitForFunction(() => document.querySelectorAll('#calonesteps li.bad').length === 1, null, { timeout: 12000 });
ok('one bin: a refused step says why', /refused: reads 190/.test(await page.textContent('#calonesteps li.bad')));
await page.screenshot({ path: SHOTS + '/cal-3-one-bin.png', fullPage: true });
const before = s.cal.session;
await page.click('#calnext'); await page.waitForFunction(() => /Calibrating one bin: Bin 32/.test(document.querySelector('#calmode').textContent), null, { timeout: 5000 });
s = await snapshot();
ok('one bin: "next bin" starts a new run for the bin after it', s.cal.mode === 'base' && JSON.stringify(s.cal.uids) === JSON.stringify([U(2)]) && s.cal.session === before + 1, JSON.stringify(s.cal));
await page.click('#calstop'); await page.waitForSelector('#calonego', { timeout: 5000 });
ok('one bin: stopped', (await snapshot()).cal === undefined);

// ---- the wall's "seen" filter: active in the last 2 minutes, or dropped off in the last 2 minutes
const t = Math.floor(Date.now() / 1000), rd = (ts) => ({ ts, clk: 'ntp', room: 1, edge: 'burrow1', d: { in_temp_c: 21, in_hum_pct: 60, moist1_pct: 40 } });
await snapshot({ bins: { [U(0)]: rd(t - 20), [U(1)]: rd(t - 170), [U(2)]: rd(t - 900) } });
await page.goto(W + '/?skin='); await page.waitForSelector('.tile', { timeout: 15000 });
const shown = async (v) => { await page.selectOption('#fseen', v); return page.$$eval('.tile', (a) => a.filter((x) => !x.hidden).map((x) => x.dataset.uid)); };
ok('wall: all bins by default', (await shown('')).length === 3);
ok('wall: active or just dropped', JSON.stringify((await shown('recent')).sort()) === JSON.stringify([U(0), U(1)]));
ok('wall: the numbers above it', /1\s*active now/.test(await page.textContent('.statbar')) && /2\s*dropped off, not back/.test(await page.textContent('.statbar')) && /3\s*heard in 24 h/.test(await page.textContent('.statbar')), await page.textContent('.statbar'));
ok('wall: active only', JSON.stringify(await shown('active')) === JSON.stringify([U(0)]));
ok('wall: dropped only', JSON.stringify(await shown('dropped')) === JSON.stringify([U(1)]));
ok('wall: the dropped bin is marked, the others are not', (await page.$$eval('.tile.dropped', (a) => a.map((x) => x.dataset.uid))).join() === U(1));
await page.selectOption('#fseen', 'recent'); await page.screenshot({ path: SHOTS + '/wall-seen-filter.png', fullPage: true });
await page.reload(); await page.waitForSelector('.tile', { timeout: 15000 });
ok('wall: the choice is remembered', (await page.inputValue('#fseen')) === 'recent');
await page.selectOption('#fseen', '');

// ---- the Bluetooth page carries the same header as every other page
const head = () => page.evaluate(() => ({ brand: document.querySelector('.top .brand').textContent.trim(), nav: [...document.querySelectorAll('.top .nav a')].filter((a) => !a.hidden).map((a) => a.textContent), on: [...document.querySelectorAll('.top .nav a.on')].map((a) => a.textContent).join(),
  ids: ['counts', 'edges', 'live', 'clock', 'whoami', 'proj'].filter((i) => document.getElementById(i)).join(), who: document.querySelector('#whoami').textContent, counts: document.querySelectorAll('#counts .count').length }));
const hw = await head();
await page.goto(W + '/bluetooth.html'); await page.waitForFunction(() => document.querySelectorAll('#counts .count').length === 4 && /signed in/.test(document.querySelector('#whoami').textContent), null, { timeout: 15000 });
const hb = await head();
ok('bluetooth: same brand, same links, same status parts as the wall', hb.brand === hw.brand && hb.nav.join() === hw.nav.join() && hb.ids === hw.ids && hb.who === hw.who, JSON.stringify(hb));
ok('bluetooth: its own link is the lit one', hb.on === 'Bluetooth' && hw.on === 'Wall', hb.on + ' / ' + hw.on);
await page.screenshot({ path: SHOTS + '/bluetooth-header.png' });
await page.click('.top .nav a[href="/about"]'); await page.waitForSelector('#view h1', { timeout: 10000 });
ok('bluetooth: its links leave the page', new URL(page.url()).pathname === '/about');

// ---- Devices: what the bins themselves logged, apart from the Burrows' events, with a filter
await post('/v1/edge/events', { edge: 'burrow1', events: [
  { ts: Math.floor(Date.now() / 1000) - 3, kind: 'bin.log', level: 'info', text: 'Bin 67 [  12s] code: update b3362fa offered by the Burrow at 192.168.80.10', data: { uid: U(1), bin: 67 } },
  { ts: Math.floor(Date.now() / 1000) - 2, kind: 'bin.log', level: 'info', text: 'Bin 53 [  40s] push: 192.168.81.10:8080 unreachable (ETIMEDOUT)', data: { uid: U(2), bin: 53 } }] }, { authorization: 'Bearer tok1' });
await page.goto(W + '/admin/edges'); await page.waitForSelector('#binlog li', { timeout: 15000 });
ok('devices: the bins\' own log lines have their own list', (await page.$$('#binlog li')).length === 2 && /Bin 53/.test(await page.textContent('#binlog li')));
ok('devices: and stay out of the Burrows\' events', !/code: update b3362fa/.test(await page.evaluate(() => [...document.querySelectorAll('.devices-wrap > .card')].filter((c) => c.id !== 'binlog').map((c) => c.textContent).join(' '))));
await page.fill('#binlog-q', 'bin 67');
ok('devices: the filter keeps the lines that mention it', (await page.$$('#binlog li')).length === 1 && /update b3362fa offered/.test(await page.textContent('#binlog li')));
await page.screenshot({ path: SHOTS + '/devices-binlog.png', fullPage: true });
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
