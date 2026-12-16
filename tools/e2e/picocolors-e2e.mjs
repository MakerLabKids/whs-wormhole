// "Update the Bins' code": a row's colour says where the bin stands, and a row that changed
// flashes its old and new colour. In a real browser against a mock of the website's API:
//   cd tools/e2e && node picocolors-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
// releases newest first; a "baseline" is only what a board was found running
const releases = [
  { version: 'ddd4444', files: 20, created_by: 'admin', created_at: 400 },    // made, on no bin yet: makes nobody "behind"
  { version: 'ccc3333', files: 20, created_by: 'admin', created_at: 300 },
  { version: 'bbb2222', files: 20, created_by: 'admin', created_at: 200 },
  { version: 'aaa1111', files: 20, created_by: 'admin', created_at: 100 },
  { version: '7235aa1', files: 20, created_by: 'baseline', created_at: 0 },
];
let step = 0;
const posts = [];
const b = (bin, code, more = {}) => ({ uid: 'u' + bin, name: 'Bin ' + bin, bin, ts: T() - 20, edge: 'burrow1', code, trial: false, error: null, ...more });
// step 2: every bin asked for ccc3333 at 200; bin 31's own (bbb2222, at 100) is older, so every bin's wins
// (it used to win for good: "Update every bin" passed such a bin by); bin 37's own (at 300) is newer and wins
const pico = () => ({ ok: true, releases, targets: step === 0 ? [{ uid: 'u35', version: 'ccc3333' }] : step === 1 ? [{ uid: 'u35', version: 'ccc3333' }, { uid: 'u32', version: 'ccc3333' }]
    : [{ uid: '*', version: 'ccc3333', set_at: 200 }, { uid: 'u31', version: 'bbb2222', set_at: 100 }, { uid: 'u37', version: 'bbb2222', set_at: 300 }],
  bins: [
    b(30, 'ccc3333', { edge: 'burrow0' }),                                // newest: white; its Burrow is being updated
    b(38, 'ccc3333', { edge: 'burrow3' }),                                // its Burrow has not reported for 15 min
    b(31, 'bbb2222', { team: 'Los Worms', teacher: 'Mrs. Burkhalter', period: 1, group: 2 }),   // one behind: gray; in a class
    step === 0 ? b(32, 'aaa1111') : b(32, 'aaa1111'),                     // two behind: yellow; then asked to update: green
    b(33, '7235aa1', { team: 'The Worm Pro Bros', teacher: 'Mrs. Sliger', period: 7, group: 1 }),   // older than every release: yellow
    b(34, 'bbb2222', { error: 'ccc3333: could not carry settings' }),     // rolled back: red, though only one behind
    step === 0 ? b(35, 'bbb2222') : b(35, 'ccc3333'),                     // asked for ccc3333: green; then up to date: white
    b(36, 'ccc3333', { ts: T() - 3600 }),                                 // silent for an hour: orange
    b(37, 'bbb2222', { trial: true }),                                    // trying it: green
  ] });
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'admin', team: { id: 1, name: 'admin' }, first_name: 'admin' });
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, bins: {}, stats: null });
  if (u.pathname === '/api/admin/edges') return json({ ok: true, edges: [{ edge: 'burrow0', room: 0, last_seen: T() - 20, status: {}, bins: [] },
    { edge: 'burrow1', room: 1, last_seen: T() - 20, status: {}, bins: [] }, { edge: 'burrow3', room: 3, last_seen: T() - 900, status: {}, bins: [] },
    { edge: 'burrow2', room: 2, last_seen: T() - 3600, status: {}, bins: [] }] });   // down, but no bin is on it
  if (u.pathname === '/api/admin/alerts') return json({ ok: true, open: [], standing: [], closed: [] });
  if (u.pathname === '/api/admin/events') return json({ ok: true, events: [] });
  if (u.pathname === '/api/admin/rollout') return json({ ok: true, open: 'burrow0', rollouts: [{ edge: 'burrow0', build: '3b3d50c', done_at: null, error: null },
    { edge: 'burrow1', build: '3b3d50c', done_at: T() - 500, error: null }] });
  if (u.pathname === '/api/admin/pico/target' && q.method === 'POST') { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', () => { posts.push(body); json({ ok: true }); }); return; }
  if (u.pathname === '/api/admin/pico') return json(pico());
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
await page.goto(W + '/admin/edges'); await page.waitForSelector('.picotable tbody tr', { timeout: 15000 });
const rows = () => page.$$eval('.picotable tbody tr', (trs) => Object.fromEntries(trs.map((tr) => [tr.cells[1].textContent, {
  state: tr.dataset.state, flash: tr.classList.contains('pico-flash'), text: tr.cells[10].textContent.trim(), bg: getComputedStyle(tr.cells[2]).backgroundColor,
  burrow: tr.cells[7].textContent.trim(), hold: tr.cells[7].classList.contains('pico-hold'), burrowBg: getComputedStyle(tr.cells[7]).backgroundColor,
  cls: [3, 4, 5, 6].map((i) => tr.cells[i].textContent.trim()).join('|') }])));
let r = await rows();
const states = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.state]));
ok('each row has its state', JSON.stringify(states) === JSON.stringify({ 30: 'ok', 31: 'one', 32: 'old', 33: 'old', 34: 'fail', 35: 'busy', 36: 'silent', 37: 'busy', 38: 'ok' }), JSON.stringify(states));
ok('newest is white', r[30].bg === 'rgb(255, 255, 255)' && r[30].text === 'up to date', r[30].bg + ' ' + r[30].text);
ok('one behind is gray', r[31].bg === 'rgb(238, 240, 243)' && r[31].text === '1 release behind', r[31].bg + ' ' + r[31].text);
ok('two or more behind is yellow', r[32].bg === 'rgb(251, 241, 199)' && r[32].text === '2 releases behind', r[32].bg + ' ' + r[32].text);
ok('older than every release is yellow too', r[33].bg === r[32].bg && r[33].text === 'older than every release', r[33].text);
ok('rolled back is red, though it is only one behind', r[34].bg === 'rgb(251, 233, 233)' && /^rolled back: /.test(r[34].text), r[34].bg + ' ' + r[34].text);
ok('on its way is green', r[35].bg === 'rgb(238, 246, 228)' && r[35].text === 'on its way', r[35].bg + ' ' + r[35].text);
ok('trying it is green', r[37].bg === r[35].bg && /^trying it/.test(r[37].text), r[37].text);
ok('silent is orange and says since when', r[36].bg === 'rgb(253, 240, 228)' && /^silent: last heard 1 h ago$/.test(r[36].text), r[36].bg + ' ' + r[36].text);
ok('nothing flashes on the first look', Object.values(r).every((x) => !x.flash));
const legend = await page.$$eval('.picolegend .chip', (c) => c.map((x) => x.innerText.trim()));
ok('the legend counts each colour', legend.join(' | ') === '1 rolled back | 1 silent over 10 min | 2 updating | 2 two or more behind | 1 one behind | 2 on the newest | 9 all', legend.join(' | '));

// the legend filters: a click shows only those rows, and marks the chip
const visible = () => page.$$eval('.picotable tbody tr', (trs) => trs.filter((t) => !t.hidden).map((t) => t.cells[1].textContent).join(' '));
const pressed = () => page.$$eval('.picolegend [aria-pressed="true"]', (c) => c.map((x) => x.innerText.trim()).join(' | '));
await page.click('.picolegend [data-pstate="busy"]');
ok('a click on "updating" shows only those bins', (await visible()) === '35 37', await visible());
ok('and the chip is marked', (await pressed()) === '2 updating', await pressed());
await page.click('.picolegend [data-pstate="fail"]');
ok('another chip: only the rolled back', (await visible()) === '34' && (await pressed()) === '1 rolled back', await visible());
// the same chip again: everything BUT those
const mode = (k) => page.$eval('.picolegend [data-pstate="' + k + '"]', (c) => c.dataset.mode + ' ' + c.getAttribute('aria-pressed') + ' ' + c.innerText.trim().replace(/\s+/g, ' '));
await page.click('.picolegend [data-pstate="fail"]');
ok('a second click inverts: every bin but the rolled back', (await visible()) === '30 31 32 33 35 36 37 38', await visible());
ok('and the chip says "all but"', (await mode('fail')) === 'not mixed ALL BUT 1 rolled back', await mode('fail'));
await page.click('.picolegend [data-pstate="fail"]');
ok('a third click: off, every bin', (await visible()).split(' ').length === 9 && (await mode('fail')) === 'off false 1 rolled back' && (await pressed()) === '9 all', await mode('fail'));
// the useful one: everything that is not on the newest
await page.click('.picolegend [data-pstate="ok"]'); await page.click('.picolegend [data-pstate="ok"]');
ok('"all but: on the newest" is every bin that still needs something', (await visible()) === '31 32 33 34 35 36 37', await visible());
await page.click('.picolegend [data-pstate="old"]');
ok('another chip while one is inverted: just that one, selected', (await visible()) === '32 33' && (await mode('ok')) === 'off false 2 on the newest', await visible());
await page.click('.picolegend [data-pstate=""]');
ok('"all" shows every bin', (await visible()).split(' ').length === 9);

// which Burrow, and whether it is safe to update through it now
ok('each row names its Burrow', r[31].burrow === 'burrow1' && !r[31].hold, r[31].burrow);
ok('a Burrow being updated: that cell is orange and says so; the row keeps its own colour', r[30].hold && /^burrow0 being updated to 3b3d50c$/.test(r[30].burrow.replace(/\s+/g, ' ')) && r[30].burrowBg === 'rgb(232, 118, 44)' && r[30].bg === 'rgb(255, 255, 255)', r[30].burrow + ' ' + r[30].burrowBg);
ok('a Burrow not heard for a while: orange too', r[38].hold && /^burrow3 not heard for 15 min$/.test(r[38].burrow.replace(/\s+/g, ' ')), r[38].burrow);
ok('a Burrow whose update is done is not marked', !r[32].hold);
ok('a Burrow that is down with no bin on it is not in the note (burrow2: nothing to wait for)', !/burrow2/.test(await page.textContent('#pico-hold')), await page.textContent('#pico-hold'));
ok('a note above the table names them', /Wait before updating bins on burrow0 \(being updated to 3b3d50c\), burrow3 \(not heard for 15 min\)/.test(await page.textContent('#pico-hold')), await page.textContent('#pico-hold'));
// the question is the site's own box, not the browser's grey one
let native = 0; page.on('dialog', (d) => { native++; d.dismiss(); });
const box = async () => ({ title: await page.textContent('dialog.wormbox h3'), text: (await page.textContent('dialog.wormbox .wb-text')).replace(/\s+/g, ' '),
  yes: await page.textContent('#wb-yes'), no: await page.textContent('#wb-no'), warn: await page.$eval('dialog.wormbox', (d) => d.classList.contains('warn')),
  worm: (await page.$('dialog.wormbox svg.wormart .wbody')) !== null, modal: await page.$eval('dialog.wormbox', (d) => d.matches(':modal')) });
await page.evaluate(() => window.scrollTo(0, 400));
const y0 = await page.evaluate(() => window.scrollY);
await page.click('.picotable tbody tr button[data-pico="u30"]');
await page.waitForSelector('dialog.wormbox[open]');
let q = await box();
ok('updating a bin on a busy Burrow: a "wait" box that says why', q.warn && /^Wait: not the best moment$/.test(q.title) && /^burrow0 is being updated to 3b3d50c\./.test(q.text) && q.yes === 'Update anyway' && q.no === 'I will wait', JSON.stringify(q));
ok('it is the site\'s own box, with the worm, over the page', q.worm && q.modal && native === 0);
await page.waitForTimeout(300); await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wormbox-warn.png') });
await page.keyboard.press('Escape');
await page.waitForSelector('dialog.wormbox', { state: 'detached' });
ok('Esc is "no": nothing is sent', posts.length === 0, posts.join());
await page.click('.picotable tbody tr button[data-pico="u31"]');
await page.waitForSelector('dialog.wormbox[open]');
await page.waitForTimeout(300); await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wormbox.png') });
q = await box();
ok('a bin on a steady Burrow: the plain question, with the bin\'s name', !q.warn && q.title === 'Update Bin 31?' && /^Bin 31 gets ddd4444 on its next push/.test(q.text) && q.yes === 'Update' && q.no === 'Not now', JSON.stringify(q));
await page.click('#wb-no');
await page.waitForSelector('dialog.wormbox', { state: 'detached' });
ok('"Not now": nothing is sent', posts.length === 0);
await page.click('.picotable tbody tr button[data-pico="u31"]');
await page.waitForSelector('dialog.wormbox[open]');
const y1 = await page.evaluate(() => window.scrollY);   // after the click brought the button into view
await page.click('#wb-yes');
await page.waitForFunction(() => window.__posted === undefined || true); await page.waitForTimeout(600);
ok('"Update": the request goes out', posts.length === 1 && /"uid":"u31","version":"ddd4444"/.test(posts[0]), posts.join());
ok('and the page stays where it was scrolled to (it used to jump to the top)', Math.abs((await page.evaluate(() => window.scrollY)) - y1) < 3 && y0 > 100, y1 + ' -> ' + await page.evaluate(() => window.scrollY));
await page.fill('#pico-commit', 'nope');
await page.click('#pico-release');
await page.waitForSelector('dialog.wormbox[open]');
ok('a missing commit: told in the same kind of box, one button', (await page.textContent('dialog.wormbox h3')) === 'Which commit?' && (await page.$('#wb-no')) === null);
await page.click('#wb-yes');
await page.waitForSelector('dialog.wormbox', { state: 'detached' });
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wormbox-page.png') });

// the next refresh: bin 35 arrived (green -> white), bin 32 was asked to update (yellow -> green)
await page.click('.picolegend [data-pstate="one"]'); await page.click('.picolegend [data-pstate="one"]');     // inverted: all but "one behind"
step = 1;
await page.click('.tabs button[data-tab="sessions"]'); await page.waitForTimeout(300);
await page.click('.tabs button[data-tab="edges"]'); await page.waitForSelector('.picotable tbody tr', { state: 'attached' });
r = await rows();
ok('the chip is still inverted after the refresh', (await page.$$eval('.picotable tbody tr', (trs) => trs.filter((t) => !t.hidden).map((t) => t.cells[1].textContent).join(' '))) === '30 32 33 34 35 36 37 38' && (await page.$eval('.picolegend [data-pstate="one"]', (c) => c.dataset.mode)) === 'not');
await page.click('.picolegend [data-pstate=""]');
ok('a bin that arrived is white now, and flashes', r[35].state === 'ok' && r[35].flash, JSON.stringify(r[35]));
ok('a bin just asked to update is green now, and flashes', r[32].state === 'busy' && r[32].flash, JSON.stringify(r[32]));
ok('the rows that did not change do not flash', !r[30].flash && !r[31].flash && !r[34].flash && !r[36].flash);
const vars = await page.$eval('.picotable tbody tr.pico-flash', (tr) => tr.getAttribute('style'));
ok('the flash goes between the old colour and the new', /--from: var\(--pico-(old|busy)\); --to: var\(--pico-(busy|ok)\)/.test(vars), vars);
const anim = await page.$eval('.picotable tbody tr.pico-flash td', (td) => getComputedStyle(td).animationName + ' ' + getComputedStyle(td).animationDuration);
ok('with an animation of a few seconds', anim === 'picoflash 3s', anim);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/picocolors.png'), fullPage: true });
// and the refresh after that: nothing changed, nothing flashes
await page.click('.tabs button[data-tab="sessions"]'); await page.waitForTimeout(300);
await page.click('.tabs button[data-tab="edges"]'); await page.waitForSelector('.picotable tbody tr', { state: 'attached' });
ok('no flash when nothing changed', Object.values(await rows()).every((x) => !x.flash));
// the newest instruction wins
step = 2;
await page.click('.tabs button[data-tab="sessions"]'); await page.waitForTimeout(300);
await page.click('.tabs button[data-tab="edges"]'); await page.waitForSelector('.picotable tbody tr', { state: 'attached' });
const want = await page.$$eval('.picotable tbody tr', (trs) => Object.fromEntries(trs.map((tr) => [tr.cells[1].textContent,
  tr.cells[9].textContent.trim() + (tr.querySelector('[data-pico-stop]') ? ' stop' : '')])));
ok('a bin\'s own target older than every bin\'s: it gets every bin\'s, and no stop of its own', want[31] === 'ccc3333' && want[33] === 'ccc3333', JSON.stringify(want));
ok('its own target set after every bin\'s: its own, with its stop', want[37] === 'bbb2222 stop', want[37]);

// sort by any column, filter by any column, update the ticked or the shown bins in one go
const order = () => page.$$eval('.picotable tbody tr', (trs) => trs.filter((t) => !t.hidden).map((t) => t.cells[1].textContent).join(' '));
ok('sorted by bin to start with', (await order()) === '30 31 32 33 34 35 36 37 38', await order());
await page.click('.picotable [data-sort="bin"]');
ok('the heading again: the other way', (await order()) === '38 37 36 35 34 33 32 31 30' && (await page.$eval('.picotable [data-sort="bin"]', (b) => b.closest('th').getAttribute('aria-sort'))) === 'descending', await order());
await page.click('.picotable [data-sort="code"]');
ok('by what it runs: the newest release first, then by bin', (await order()) === '30 35 36 38 31 34 37 32 33', await order());
await page.click('.picotable [data-sort="state"]');
const st0 = await page.$$eval('.picotable tbody tr', (trs) => trs.map((t) => t.dataset.state).join(' '));
ok('by state: rolled back first', /^fail /.test(st0), st0);
await page.click('.picotable [data-sort="bin"]');
const box0 = await page.$eval('[data-pico-many="shown"]', (b) => { const r = b.getBoundingClientRect(); return r.x + ',' + r.width; });
await page.selectOption('.picotable select[data-col="code"]', 'bbb2222');
ok('filtered by the release it runs', (await order()) === '31 34 37', await order());
ok('"Update shown" counts them', (await page.textContent('[data-pico-many="shown"]')) === 'Update shown (3)', await page.textContent('[data-pico-many="shown"]'));
ok('the list says how many run each', (await page.$$eval('.picotable select[data-col="code"] option', (o) => o.map((x) => x.textContent).join(' | '))) === 'all | ccc3333 (4) | bbb2222 (3) | aaa1111 (1) | 7235aa1 (1)',
  await page.$$eval('.picotable select[data-col="code"] option', (o) => o.map((x) => x.textContent).join(' | ')));
ok('"clear filters" shows once there is one', (await page.$eval('#pico-clear', (b) => b.style.visibility)) === 'visible');
await page.click('[data-pico-many="shown"]');
await page.waitForSelector('dialog.wormbox[open]');
q = await box();
ok('"Update shown": the box names them', /^The 3 bins shown \(Bin 31, Bin 34, Bin 37\) get ddd4444/.test(q.text) && q.yes === 'Update 3', JSON.stringify(q));
const n0 = posts.length;
await page.click('#wb-yes'); await page.waitForTimeout(600);
ok('and one request carries all three', posts.length === n0 + 1 && JSON.parse(posts[posts.length - 1]).uids.join() === 'u31,u34,u37' && JSON.parse(posts[posts.length - 1]).version === 'ddd4444', posts[posts.length - 1]);
ok('the filter stays after the refresh', (await order()) === '31 34 37', await order());
await page.selectOption('.picotable select[data-col="code"]', '');
await page.fill('#pico-f-bin', '30-32, 38');
ok('bin numbers and ranges', (await order()) === '30 31 32 38', await order());
await page.click('#pico-all');
ok('the box in the heading ticks every bin shown', (await page.textContent('[data-pico-many="sel"]')) === 'Update selected (4)', await page.textContent('[data-pico-many="sel"]'));
await page.fill('#pico-f-bin', '');
await page.click('.picotable tbody tr[data-uid="u36"] .pico-pick');
ok('ticked bins stay ticked when the filter changes; another adds one', (await page.textContent('[data-pico-many="sel"]')) === 'Update selected (5)' &&
  (await page.$eval('#pico-all', (c) => c.indeterminate)), await page.textContent('[data-pico-many="sel"]'));
const box1 = await page.$eval('[data-pico-many="shown"]', (b) => { const r = b.getBoundingClientRect(); return r.x + ',' + r.width; });
ok('the buttons do not move as their counts change', box0 === box1, box0 + ' vs ' + box1);
await page.click('[data-pico-many="sel"]');
await page.waitForSelector('dialog.wormbox[open]');
q = await box();
ok('"Update selected": the box names the ticked ones, and warns of the busy Burrows first', q.warn && /^Some are on burrow0 and burrow3, which are busy or not heard: .*The 5 ticked bins \(Bin 30, Bin 31, Bin 32, Bin 36, Bin 38\) get ddd4444/.test(q.text) && q.yes === 'Update anyway', q.text);
await page.click('#wb-yes'); await page.waitForTimeout(600);
ok('one request with the ticked bins', JSON.parse(posts[posts.length - 1]).uids.join() === 'u30,u31,u32,u36,u38', posts[posts.length - 1]);
ok('and then nothing is ticked', (await page.textContent('[data-pico-many="sel"]')) === 'Update selected (0)' && (await page.$eval('[data-pico-many="sel"]', (b) => b.disabled)));
await page.selectOption('.picotable select[data-col="state"]', 'ok'); await page.click('.picotable tbody tr[data-uid="u35"] .pico-pick');
await page.locator('#pico').screenshot({ path: path.resolve(import.meta.dirname, 'shots/pico-filters.png') });

// the class columns: team, teacher, period, group number (from the Classes page); filter and sort by them
await page.click('.tabs button[data-tab="edges"]'); await page.waitForSelector('.picotable tbody tr', { state: 'attached' });
await page.click('#pico-clear').catch(() => {});
let rc = await rows();
ok('a bin in a class shows its team, teacher, period and group', rc['31'].cls === 'Los Worms|Mrs. Burkhalter|1|2' && rc['33'].cls === 'The Worm Pro Bros|Mrs. Sliger|7|1', rc['31'].cls + ' / ' + rc['33'].cls);
ok('a bin in no class: dashes', rc['35'].cls === '–|–|–|–', rc['35'].cls);
await page.selectOption('select.pico-f[data-col="teacher"]', 'Mrs. Sliger');
ok('the teacher filter shows only her bins', (await visible()) === '33', await visible());
await page.selectOption('select.pico-f[data-col="teacher"]', '');
await page.fill('#pico-f-team', 'worm');
ok('the team filter matches any part of the name', (await visible()) === '31 33', await visible());
await page.fill('#pico-f-team', '');
await page.click('.picotable [data-sort="period"]');
ok('sorting by period: the classes in order, the bins in none last', (await visible()).startsWith('31 33'), await visible());
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'row colours OK');
process.exit(fails ? 1 : 0);
