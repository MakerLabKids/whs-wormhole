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
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
