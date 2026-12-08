// The wall's advanced filters, part two: groups inside groups (the parentheses), NOT on a
// condition or on a group, filters saved by name on the browser, and filters an admin publishes
// as quick filters for everyone. In a real browser against a mock of the website:
//   cd tools/e2e && node wallnested-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n, edge, d) => ({ ts: T() - 20, clk: 'ntp', edge, room: 1, bin: n, team: 'Bin ' + n, period: 1,
  d: { parts: [], code: 'abc1234', bin: { bin: n, team: 'Bin ' + n, period: 1 }, ...d } });
const bins = {
  u31: bin(31, 'burrow0', { moist1_pct: 100, probe_temps_c: [18] }),                                     // moisture probe not connected
  u32: bin(32, 'burrow1', { moist1_pct: 40, probe_temps_c: [22], out_temp_c: 22.1, out_hum_pct: 40 }),   // BMP280-like: air temp, no pressure
  u33: bin(33, 'burrow1', { moist1_pct: 100, probe_temps_c: [26], out_temp_c: 23.0, out_press_hpa: 1012 }),
  u34: bin(34, 'burrow1', { moist1_pct: 55, probe_temps_c: [30] }),
  u35: bin(35, 'burrow0', { moist1_pct: 20, out_temp_c: 21.0 }),                                         // air temp, no pressure, no soil probe
};
let role = 'admin';
let published = [];
const posts = [];
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return role ? json({ ok: true, role, team: { id: 1, name: role }, first_name: role }) : json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, stats: null, bins });
  if (u.pathname === '/api/filters') return json({ ok: true, filters: published });
  if (u.pathname === '/api/admin/filters') {
    if (role !== 'admin') return json({ ok: false, error: 'admins only' }, 403);
    if (q.method === 'DELETE') { published = published.filter((f) => f.name !== u.searchParams.get('name')); return json({ ok: true, filters: published }); }
    let body = ''; q.on('data', (c) => { body += c; });
    q.on('end', () => { const b = JSON.parse(body); posts.push(b); published = published.filter((f) => f.name !== b.name).concat([{ name: b.name, def: b.def }]).sort((x, y) => x.name.localeCompare(y.name)); json({ ok: true, filters: published }); });
    return;
  }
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
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1100 } });
const errs = [];
async function open() {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => { errs.push('a browser box appeared: ' + d.message()); d.dismiss(); });
  await page.goto(W + '/'); await page.waitForSelector('#advbtn', { timeout: 15000 }); await page.waitForSelector('.tile', { state: 'attached' }); await page.waitForTimeout(400);
  return page;
}
let page = await open();
const shown = async () => (await page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.querySelector('.team').textContent.replace('Bin ', '')))).sort().join(' ');
const words = () => page.textContent('#advwords');
const setRule = async (p, f, op, a, b) => {
  await page.selectOption('.advp select[data-path="' + p + '"][data-p="f"]', f);
  await page.selectOption('.advp select[data-path="' + p + '"][data-p="op"]', op);
  const A = '.advp [data-path="' + p + '"][data-p="a"]';
  if (a !== undefined) { if (await page.$eval(A, (e) => e.tagName) === 'SELECT') await page.selectOption(A, a); else await page.fill(A, String(a)); }
  if (b !== undefined) await page.fill('.advp [data-path="' + p + '"][data-p="b"]', String(b));
};
const act = (a, p) => page.click('.advp button[data-act="' + a + '"][data-path="' + p + '"]');
const openPanel = async () => { await page.waitForSelector('#advbtn'); if (await page.$eval('.advp', (e) => e.hidden)) await page.click('#advbtn'); await page.waitForSelector('#advadd'); };
const answer = async (text) => { await page.waitForSelector('dialog.wormbox[open]'); if (text !== undefined) await page.fill('#wb-in', text); await page.click('#wb-yes'); await page.waitForSelector('dialog.wormbox', { state: 'detached' }); };

await openPanel();
// ---- "Moisture Sensor NOT Connected": soil moisture is exactly 100
await act('addrule', '');
await setRule('0', 'moist', 'eq', 100);
ok('soil moisture is exactly 100', (await shown()) === '31 33', await shown());
ok('said in words', (await words()) === 'soil moisture (any probe) is exactly 100 %', await words());

// ---- NOT on a condition
await act('not', '0');
ok('NOT on a condition turns it round', (await shown()) === '32 34 35', await shown());
ok('and the words say NOT', (await words()) === 'NOT soil moisture (any probe) is exactly 100 %', await words());
ok('the NOT button shows it is on', await page.$eval('.advp button[data-act="not"][data-path="0"]', (b) => b.getAttribute('aria-pressed') === 'true' && b.classList.contains('on')));
await act('not', '0');

// ---- a group inside: moisture is 100 AND (Burrow is burrow0 OR soil temp above 25)
await act('addgroup', '');
ok('a new group starts with one empty condition, and takes the other joiner', (await page.$$('.advgroup.nested')).length === 1 && (await page.$eval('.advp select[data-path="1"][data-p="gop"]', (s) => s.value)) === 'any');
ok('an unfinished group changes nothing', (await shown()) === '31 33', await shown());
await setRule('1.0', 'burrow', 'is', 'burrow0');
await act('addrule', '1');
await setRule('1.1', 'soil', 'gt', 25);
ok('A AND (B OR C)', (await shown()) === '31 33', await shown());
ok('the words carry the parentheses', (await words()) === 'soil moisture (any probe) is exactly 100 % AND (Burrow is burrow0 OR soil temp (any probe) is above 25 °C)', await words());
await setRule('1.1', 'soil', 'gt', 28);
ok('A AND (B OR C), C tightened', (await shown()) === '31', await shown());

// ---- NOT on the group: A AND NOT (B OR C)
await act('not', '1');
ok('A AND NOT (B OR C)', (await shown()) === '33', await shown());
ok('said so', /AND NOT \(Burrow is burrow0 OR soil temp \(any probe\) is above 28 °C\)$/.test(await words()), await words());
ok('the group is drawn as negated', (await page.$$('.advgroup.nested.negated')).length === 1);

// ---- the top joiner: A OR NOT (B OR C)
await page.selectOption('#advmatch', 'any');
ok('A OR NOT (B OR C)', (await shown()) === '31 32 33', await shown());
ok('the button counts the conditions, however nested', /advanced filters \(3\)/.test(await page.textContent('#advbtn')), await page.textContent('#advbtn'));

// ---- a group in a group
await act('addgroup', '1');
await setRule('1.2.0', 'code', 'is', 'abc1234');
ok('a third level', (await page.$$('.advgroup.nested .advgroup.nested')).length === 1 && /\(Burrow is burrow0 OR soil temp \(any probe\) is above 28 °C OR code version is abc1234\)/.test(await words()), await words());
await act('del', '1.2');
ok('removing the inner group', (await page.$$('.advgroup.nested .advgroup.nested')).length === 0 && (await shown()) === '31 32 33');
await act('del', '1');
ok('removing a group with what is in it', (await page.$$('.advgroup.nested')).length === 0 && (await shown()) === '31 33', await shown());

// ---- save by name, on this browser
await page.click('#advsaveas'); await answer('Moisture Sensor NOT Connected');
ok('saved: it is in "my filters"', (await page.$$eval('#advmine option', (o) => o.map((x) => x.textContent))).includes('Moisture Sensor NOT Connected'));
// build the second: "BMP280" = air temp has a reading AND air pressure has no reading
await page.click('#advclear');
await act('addrule', ''); await setRule('0', 'air', 'has');
await act('addrule', ''); await setRule('1', 'press', 'none');
ok('air temp has a reading AND air pressure has none', (await shown()) === '32 35', await shown());
await page.click('#advsaveas'); await answer('BMP280');
await page.click('#advclear');
ok('cleared: every bin', (await shown()) === '31 32 33 34 35');
await page.selectOption('#advmine', 'Moisture Sensor NOT Connected');
ok('opening a saved filter puts its conditions back', (await shown()) === '31 33' && (await words()) === 'soil moisture (any probe) is exactly 100 %', await words());
await page.selectOption('#advmine', 'BMP280');
ok('and the other one', (await shown()) === '32 35', await shown());
await page.close(); page = await open();
await openPanel();
ok('saved filters are still there after a reload', (await page.$$eval('#advmine option', (o) => o.map((x) => x.textContent))).filter((x) => /BMP280|Moisture/.test(x)).length === 2);

// ---- publish as a quick filter (admin)
ok('no quick filter dropdown while none is published', await page.$eval('#fquick', (s) => s.hidden));
await page.click('#advpublish');
await page.waitForSelector('dialog.wormbox[open]');
ok('publishing shows what the filter does before it asks for a name', /air temp has a reading AND air pressure has no reading/.test(await page.textContent('dialog.wormbox .wb-text')));
await answer('BMP280');
await page.waitForSelector('#fquick:not([hidden])');
ok('published: the request carried the tree', posts.length === 1 && posts[0].name === 'BMP280' && posts[0].def.root.items.length === 2 && posts[0].def.root.items[1].op === 'none', JSON.stringify(posts[0]).slice(0, 160));
ok('and the wall has a quick filter dropdown with it', (await page.$$eval('#fquick option', (o) => o.map((x) => x.textContent))).join('|') === 'quick filter…|BMP280');
await page.selectOption('#advmine', 'Moisture Sensor NOT Connected');
await page.click('#advpublish'); await answer('Moisture Sensor NOT Connected');
await page.click('#advclear');

// ---- anyone uses them, panel closed
role = null;
await page.close(); page = await open();
ok('a visitor who is not signed in gets the dropdown', (await page.$$eval('#fquick option', (o) => o.map((x) => x.textContent))).join('|') === 'quick filter…|BMP280|Moisture Sensor NOT Connected');
await page.selectOption('#fquick', 'Moisture Sensor NOT Connected');
ok('picking one filters the wall', (await shown()) === '31 33' && /^2 of 5 bins$/.test(await page.textContent('#shown')), await shown());
await page.selectOption('#fquick', 'BMP280');
ok('and the other', (await shown()) === '32 35', await shown());
await openPanel();
ok('a visitor can build and save filters, but has no publish button', (await page.$('#advsaveas')) !== null && (await page.$('#advpublish')) === null);
await act('addrule', ''); await setRule('0', 'burrow', 'is', 'burrow0');
ok('a quick filter and the panel together: both must pass', (await shown()) === '35', await shown());
await page.click('#advclear');
await page.selectOption('#fquick', '');
ok('no quick filter: every bin', (await shown()) === '31 32 33 34 35');
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wallnested-visitor.png') });

// ---- the admin takes one away
role = 'admin';
await page.close(); page = await open();
await page.selectOption('#fquick', 'BMP280');
const unpub = '.advp button[data-unpub="BMP280"]';
await openPanel();
await page.click(unpub); await answer();
await page.waitForFunction(() => document.querySelectorAll('#fquick option').length === 2);
ok('unpublished: gone from the dropdown, and the wall lets go of it', (await page.$$eval('#fquick option', (o) => o.map((x) => x.textContent))).join('|') === 'quick filter…|Moisture Sensor NOT Connected' && (await shown()) === '31 32 33 34 35', await shown());

// a picture of a nested filter for the record
await act('addrule', ''); await setRule('0', 'moist', 'eq', 100);
await act('addgroup', ''); await setRule('1.0', 'burrow', 'is', 'burrow0'); await act('addrule', '1'); await setRule('1.1', 'soil', 'gt', 28); await act('not', '1');
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/wallnested.png') });
await page.click('#advclear');

ok('no page errors, and never a browser box', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'nested filters OK');
process.exit(fails ? 1 : 0);
