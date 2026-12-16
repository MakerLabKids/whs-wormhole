// Feeding and weighing: the bin page's card (log, history, delete) and the Classes page's column with
// its quick form. In a real browser against a mock of the API:   cd tools/e2e && node care-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const UID = '1ae80a1c8ef28818';
let id = 3;
const log = { 40: [
  { id: 2, bin: 40, kind: 'weigh', day: '2026-12-09', grams: 1790, by_name: 'Soil Keepers', by_team: 7 },
  { id: 1, bin: 40, kind: 'feed', day: '2026-12-08', food: 'coffee grounds', grams: 30, by_name: 'Mrs. B (teacher)', by_team: 2 }] };
const posts = [];
const sorted = (b) => (log[b] || []).sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : y.id - x.id));
const latest = () => { const o = {}; for (const b of Object.keys(log)) for (const r of sorted(b)) { o[b] = o[b] || {}; if (!o[b][r.kind]) o[b][r.kind] = r; } return o; };
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'teacher', team: { id: 2, name: 'Mrs. B' }, first_name: 'Mrs. B' });
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, stats: null, classes: { 40: { team: 'Soil Keepers', period: 1, group: 1, tbin: 1, cls: 'Mrs. Burkhalter' } },
    bins: { [UID]: { ts: T() - 30, clk: 'ntp', edge: 'burrow0', room: 0, name: 'Bin 40', team: 'Soil Keepers', period: 1, bin: 40, d: { code: '2d4c1b4' } } } });
  if (u.pathname === '/api/public/shows') return json({ ok: true, files: [] });
  if (u.pathname === '/api/care' && q.method === 'POST') {
    let body = ''; q.on('data', (c) => { body += c; });
    q.on('end', () => {
      const b = JSON.parse(body); posts.push(b);
      if (b.action === 'delete') { for (const k of Object.keys(log)) log[k] = log[k].filter((r) => r.id !== b.id); return json({ ok: true, log: sorted(40) }); }
      (log[b.bin] = log[b.bin] || []).push({ id: id++, bin: b.bin, kind: b.kind, day: b.day, food: b.food || null, grams: b.grams, note: b.note || null, by_name: 'Mrs. B (teacher)', by_team: 2 });
      json({ ok: true, log: sorted(b.bin) });
    }); return;
  }
  if (u.pathname === '/api/care') return u.searchParams.get('bin') ? json({ ok: true, log: sorted(u.searchParams.get('bin')) }) : json({ ok: true, latest: latest() });
  if (u.pathname === '/api/admin/classes') return json({ ok: true, now: T(), rows: [
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 1, tbin: 1, team: 'Soil Keepers', bin: 40 },
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 2, tbin: 2, team: 'Los Worms', bin: 31 },
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 3, tbin: 3, team: 'No Pico Yet', bin: null }],
    picos: { 40: { uid: UID, name: 'Bin 40', team: 'Soil Keepers', period: 1, teacher: 'Mrs. Burkhalter', group: 1, tbin: 1, ts: T() - 30 } } });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({ ok: true }, 404);
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, colorScheme: 'light' });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');

// ---- the bin's page ----
await page.goto(W + '/bin/' + UID);
await page.waitForSelector('.carecard .caresum', { timeout: 15000 });
let sum = await txt('.caresum');
ok('the card says when it was last fed, with what and how much', /last fed\s*Dec 8 · coffee grounds · 30 g/.test(sum), sum);
ok('and the bin\'s weight', /bin weight\s*1.79 kg \(Dec 9\)/.test(sum), sum);
ok('the form starts on today, with the last food and amount filled in', (await page.inputValue('.careform [name=day]')) === new Date().toLocaleDateString('en-CA') &&
  (await page.inputValue('.careform [name=food]')) === 'coffee grounds' && (await page.inputValue('.careform [name=grams]')) === '30');
await page.fill('.careform [name=food]', 'banana peel'); await page.fill('.careform [name=grams]', '52.5'); await page.fill('.careform [name=note]', 'chopped');
await page.click('.careform button[type=submit]');
await page.waitForFunction(() => /banana peel/.test(document.querySelector('.caresum').textContent));
ok('logging a feeding sends the bin, day, food, grams and note', JSON.stringify(posts[0]) === JSON.stringify({ bin: 40, kind: 'feed', day: new Date().toLocaleDateString('en-CA'), food: 'banana peel', grams: 52.5, note: 'chopped' }), JSON.stringify(posts[0]));
sum = await txt('.caresum');
ok('and the card shows it at once', /last fed\s*.* · banana peel · 52.5 g/.test(sum), sum);
await page.selectOption('.careform [name=kind]', 'weigh');
ok('a weighing has no food box', await page.isHidden('.careform .cf-food'));
await page.fill('.careform [name=grams]', '1830'); await page.click('.careform button[type=submit]');
await page.waitForFunction(() => /1.83 kg/.test(document.querySelector('.caresum').textContent));
sum = await txt('.caresum');
ok('a weighing: the new weight and the change since the last one', /bin weight\s*1.83 kg .*\+40 g since Dec 9/.test(sum), sum);
ok('the history lists every entry, newest first', (await page.$$('.caretable tbody tr')).length === 4);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/care-bin.png'), fullPage: false });
const del = page.locator('.caretable [data-care-del]').first();
await del.click();
ok('delete asks once more on the button itself (no confirm box)', (await del.textContent()) === 'delete it?' && posts.length === 2);
await del.click();
await page.waitForFunction(() => document.querySelectorAll('.caretable tbody tr').length === 3);
ok('the second click deletes it', posts[2] && posts[2].action === 'delete');

// ---- the Classes page ----
await page.goto(W + '/admin/classes');
await page.waitForSelector('.cls-care-td .clscare', { timeout: 15000 });
await page.waitForFunction(() => /fed/.test(document.querySelector('tr[data-grp="1"] .cls-care-td').textContent));
const c1 = await txt('tr[data-grp="1"] .cls-care-td'), c2 = await txt('tr[data-grp="2"] .cls-care-td'), c3 = await txt('tr[data-grp="3"] .cls-care-td');
ok('each group: when it was last fed, with what, and its weight', /fed .* · coffee grounds · 30 g weighs 1.79 kg/.test(c1) || /fed .* · banana peel · 52.5 g/.test(c1), c1);
ok('a group not fed yet says so', /not fed yet.*not weighed yet/.test(c2), c2);
ok('a group with no Pico: it needs one first', /needs a Pico/.test(c3), c3);
await page.click('tr[data-grp="2"] .cls-care');
await page.waitForSelector('#clscareform');
ok('"log" opens the quick form under the table, for that group', /Log for group 2 · Los Worms \(Pico 31\)/.test(await txt('#clscare')));
await page.fill('#clscareform [name=food]', 'apple scraps'); await page.fill('#clscareform [name=grams]', '25');
await page.click('#clscareform button[type=submit]');
await page.waitForFunction(() => /apple scraps/.test(document.querySelector('tr[data-grp="2"] .cls-care-td').textContent));
ok('logging there sends Pico 31 and updates its row at once', posts[posts.length - 1].bin === 31 && /fed .* · apple scraps · 25 g/.test(await txt('tr[data-grp="2"] .cls-care-td')), JSON.stringify(posts[posts.length - 1]));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/care-classes.png'), fullPage: true });
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'feeding and weighing OK');
process.exit(fails ? 1 : 0);
