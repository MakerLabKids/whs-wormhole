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
  { id: 1, bin: 40, kind: 'feed', day: '2026-12-08', food: 'coffee grounds', grams: 30, by_name: 'Mrs. B (teacher)', by_team: 2 },
  { id: 0, bin: 40, kind: 'condition', day: '2026-12-07', stars: 4, rater: 'kids', note: 'lively', by_name: 'Ana (Soil Keepers)', by_team: 7 },
  { id: -1, bin: 40, kind: 'lid', day: '2026-12-10', at: Math.floor(new Date(2026, 11, 10, 9, 12, 5).getTime() / 1000), secs: 34, by_name: 'the bin', by_team: null }] };
const posts = [], classPosts = [];
const CLASSES = () => ({ ok: true, now: T(), rows: [
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 1, tbin: 1, team: 'Soil Keepers', bin: 40 },
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 2, tbin: 7, team: 'Los Worms', bin: 31 },
    { teacher: 'Mrs. Burkhalter', period: 1, grp: 3, tbin: 3, team: 'No Pico Yet', bin: null }],
  picos: { 40: { uid: UID, name: 'Bin 40', team: 'Soil Keepers', period: 1, teacher: 'Mrs. Burkhalter', group: 1, tbin: 1, ts: T() - 30 } } });
let role = 'teacher';
const vis = (rows) => (role === 'team' ? rows.filter((r) => !(r.kind === 'condition' && r.rater === 'teacher')) : rows);   // as the website: a team never gets the teacher's
const sorted = (b) => (log[b] || []).sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : y.id - x.id));
const latest = () => { const o = {}; for (const b of Object.keys(log)) for (const r of vis(sorted(b))) { const k = r.kind === 'condition' ? r.rater : r.kind; o[b] = o[b] || {}; if (!o[b][k]) o[b][k] = r; } return o; };
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json(role === 'team' ? { ok: true, role: 'team', team: { id: 7, name: 'Soil Keepers', bin: 40 }, first_name: 'Ana' }
    : { ok: true, role: 'teacher', team: { id: 2, name: 'Mrs. B' }, first_name: 'Mrs. B' });
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, stats: null, classes: { 40: { team: 'Soil Keepers', period: 1, group: 1, tbin: 1, cls: 'Mrs. Burkhalter' } },
    bins: { [UID]: { ts: T() - 30, clk: 'ntp', edge: 'burrow0', room: 0, name: 'Bin 40', team: 'Soil Keepers', period: 1, bin: 40, d: { code: '2d4c1b4' } } } });
  if (u.pathname === '/api/public/shows') return json({ ok: true, files: [] });
  if (u.pathname === '/api/care' && q.method === 'POST') {
    let body = ''; q.on('data', (c) => { body += c; });
    q.on('end', () => {
      const b = JSON.parse(body); posts.push(b);
      if (b.action === 'delete') { for (const k of Object.keys(log)) log[k] = log[k].filter((r) => r.id !== b.id); return json({ ok: true, log: vis(sorted(40)) }); }
      (log[b.bin] = log[b.bin] || []).push({ id: id++, bin: b.bin, kind: b.kind, day: b.day, food: b.food || null, grams: b.grams || null, stars: b.stars || null,
        rater: b.kind === 'condition' ? (role === 'team' ? 'kids' : 'teacher') : null, note: b.note || null, by_name: role === 'team' ? 'Ana (Soil Keepers)' : 'Mrs. B (teacher)', by_team: role === 'team' ? 7 : 2 });
      json({ ok: true, log: vis(sorted(b.bin)) });
    }); return;
  }
  if (u.pathname === '/api/care') return u.searchParams.get('bin') ? json({ ok: true, log: vis(sorted(u.searchParams.get('bin'))) }) : json({ ok: true, latest: latest() });
  if (u.pathname === '/api/admin/classes' && q.method === 'POST') { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', () => { classPosts.push(JSON.parse(body)); json(CLASSES()); }); return; }
  if (u.pathname === '/api/admin/classes') return json(CLASSES());
  if (u.pathname === '/api/admin/classes-old') return json({ ok: true, now: T(), rows: [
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
ok('and when its lid was last opened, and for how long (the bin said so)', /lid last opened\s*Dec 10 09:12:05 for 34 s/.test(sum), sum);
ok('the form starts on today, with the last food and amount filled in', (await page.inputValue('.careform [name=day]')) === new Date().toLocaleDateString('en-CA') &&
  (await page.inputValue('.careform [name=food]')) === 'coffee grounds' && (await page.inputValue('.careform [name=grams]')) === '30');
await page.fill('.careform [name=food]', 'banana peel'); await page.fill('.careform [name=grams]', '52.5'); await page.fill('.careform [name=note]', 'chopped');
await page.click('.careform button[type=submit]');
await page.waitForFunction(() => /banana peel/.test(document.querySelector('.caresum').textContent));
const norm = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
ok('logging a feeding sends the bin, day, food, grams and note', norm(posts[0]) === norm({ bin: 40, kind: 'feed', day: new Date().toLocaleDateString('en-CA'), food: 'banana peel', grams: 52.5, note: 'chopped' }), JSON.stringify(posts[0]));
sum = await txt('.caresum');
ok('and the card shows it at once', /last fed\s*.* · banana peel · 52.5 g/.test(sum), sum);
await page.selectOption('.careform [name=kind]', 'weigh');
ok('a weighing has no food box', await page.isHidden('.careform .cf-food'));
await page.fill('.careform [name=grams]', '1830'); await page.click('.careform button[type=submit]');
await page.waitForFunction(() => /1.83 kg/.test(document.querySelector('.caresum').textContent));
sum = await txt('.caresum');
ok('a weighing: the new weight and the change since the last one', /bin weight\s*1.83 kg .*\+40 g since Dec 9/.test(sum), sum);
ok('the history lists every entry, newest first', (await page.$$('.caretable tbody tr')).length === 6);
ok('a lid opening is in the history', /lid off 09:12:05 for 34 s/.test((await page.textContent('.caretable')).replace(/\s+/g, ' ')));
// worm condition, as a teacher: their own row (clickable) and the kids' (read-only)
ok('a teacher sees a teacher row and the kids\' row', /teacher.*not rated yet.*only teachers see this one/.test(await txt('.cond')) && /kids.*Dec 7 · lively/.test(await txt('.cond')), await txt('.cond'));
ok('the kids\' stars are not clickable for the teacher', (await page.$$('.cond .condrow:nth-of-type(2) button.star')).length === 0 && (await page.$$('.cond .condrow:nth-of-type(2) .star.on')).length === 4);
await page.fill('.cond textarea', 'too wet: add paper');
await page.click('.cond .condrow:first-of-type button.star[data-stars="2"]');
await page.waitForFunction(() => document.querySelectorAll('.cond .condrow:first-of-type .star.on').length === 2);
ok('clicking the 2nd star logs 2 stars with the note', posts[posts.length - 1].kind === 'condition' && posts[posts.length - 1].stars === 2 && posts[posts.length - 1].note === 'too wet: add paper', JSON.stringify(posts[posts.length - 1]));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/care-stars.png'), clip: { x: 0, y: 560, width: 1280, height: 260 } });
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/care-bin.png'), fullPage: false });
const del = page.locator('.caretable tbody tr', { hasText: 'banana peel' }).locator('[data-care-del]');
const nPosts = posts.length, nRows = (await page.$$('.caretable tbody tr')).length;
await del.click();
ok('delete asks once more on the button itself (no confirm box)', (await del.textContent()) === 'delete it?' && posts.length === nPosts);
await del.click();
await page.waitForFunction((n) => document.querySelectorAll('.caretable tbody tr').length === n - 1, nRows);
ok('the second click deletes it', posts[posts.length - 1].action === 'delete');

// ---- the Classes page ----
await page.goto(W + '/admin/classes');
await page.waitForSelector('.cls-fed-td .clscare', { timeout: 15000 });
await page.waitForFunction(() => /coffee/.test(document.querySelector('tr[data-grp="1"] .cls-fed-td').textContent));
const careCell = async (g, k) => txt('tr[data-grp="' + g + '"] .cls-' + k + '-td');
const heads = (await page.$$eval('.clstable thead th', (t) => t.map((x) => x.textContent.trim())));
ok('no teacher\'s bin number column (it is the group number now)', heads.slice(0, 4).join('|') === 'group|team name|Pico number (on its lid)|on the Pico now' && !(await page.$('.cls-tbin')), heads.join('|'));
ok('the table has its own columns: worm condition, last fed, bin weight; log sits with remove', heads.slice(4).join('|') === 'worm condition (yours)|last fed|bin weight|' &&
  (await page.$$('tr[data-grp="1"] td.cls-acts .cls-care')).length === 1 && (await page.$$('tr[data-grp="1"] td.cls-acts .cls-del')).length === 1, heads.join('|'));
ok('each group: when it was last fed, with what, and its weight, in their columns', /Dec 8\s*coffee grounds · 30 g/.test(await careCell(1, 'fed')) && /1.83 kg\s*Dec \d+/.test(await careCell(1, 'wt')), (await careCell(1, 'fed')) + ' / ' + (await careCell(1, 'wt')));
ok('a group not fed yet says so', /not fed yet/.test(await careCell(2, 'fed')) && /not weighed yet/.test(await careCell(2, 'wt')));
ok('a group with no Pico: it needs one first, and has no log button', /needs a Pico/.test(await careCell(3, 'cond')) && !(await page.$('tr[data-grp="3"] .cls-care')));
await page.click('tr[data-grp="2"] .cls-care');
await page.waitForSelector('#clscareform');
ok('"log" opens the quick form under the table, for that group', /Log for group 2 · Los Worms \(Pico 31\)/.test(await txt('#clscare')));
await page.waitForFunction(() => /Nothing logged yet/.test(document.getElementById('clscarelog').textContent));
ok('under the form, everything logged for that group (nothing yet)', /Everything logged for Los Worms\s*Nothing logged yet/.test(await txt('#clscare')));
await page.fill('#clscareform [name=food]', 'apple scraps'); await page.fill('#clscareform [name=grams]', '25');
await page.click('#clscareform button[type=submit]');
await page.waitForFunction(() => /apple scraps/.test(document.querySelector('tr[data-grp="2"] .cls-fed-td').textContent));
await page.waitForFunction(() => document.querySelectorAll('#clscarelog .caretable tbody tr').length === 1);
ok('the new entry is at once in the list under the form', /apple scraps/.test(await txt('#clscarelog')));
ok('logging there sends Pico 31 and updates its row at once', posts[posts.length - 1].bin === 31 && /apple scraps · 25 g/.test(await careCell(2, 'fed')), JSON.stringify(posts[posts.length - 1]));
await page.click('#clscareform [name=kind]'); await page.selectOption('#clscareform [name=kind]', 'weigh'); await page.fill('#clscareform [name=grams]', '1500');
await page.click('#clscareform button[type=submit]');
await page.waitForFunction(() => /1.50 kg/.test(document.querySelector('tr[data-grp="2"] .cls-wt-td').textContent));
ok('a weight logged there keeps the feeding in the row (it used to drop everything else)', /apple scraps/.test(await careCell(2, 'fed')));
await page.waitForFunction(() => document.querySelectorAll('#clscarelog .caretable tbody tr').length === 2);
ok('the list under the form: both, newest first', /bin weight.*apple scraps/.test(await txt('#clscarelog')), await txt('#clscarelog'));
ok('no "Picos heard that are in no class yet" when there are none', !/Picos heard that are in no class yet/.test(await page.textContent('body')));
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/care-classes.png'), fullPage: true });
// the class page's stars: the teacher's own; hover tells their note and the kids'
const cell = page.locator('tr[data-grp="1"] .clscond');
ok('the class page shows the teacher\'s stars for each group', (await page.$$('tr[data-grp="1"] .clscond .star.on')).length === 2);
await cell.hover(); await page.waitForTimeout(600);
const tipNow = async () => (await page.evaluate(() => { const t = [...document.querySelectorAll('body > div')].find((d) => /Worm care/.test(d.textContent) && d.offsetParent !== null); return t ? t.textContent : ''; })).replace(/\s+/g, ' ');
const tipText = await tipNow();
ok('hovering the cell shows everything logged: feeding, weight, lid, their stars and note, the kids\' stars and note',
  /Fed: Dec 8 · coffee grounds · 30 g/.test(tipText) && /Bin weight: 1.83 kg \(Dec \d+\)/.test(tipText) && /Lid last opened: Dec 10 09:12:05 for 34 s/.test(tipText) &&
  /Your stars: ★★☆☆☆ \(.*\): too wet: add paper/.test(tipText) && /The kids' stars: ★★★★☆ \(Dec 7\): lively/.test(tipText), tipText);
const href1 = await page.getAttribute('tr[data-grp="1"] a.clsgrp', 'href');
ok('the group number links to its bin\'s page; a group with no Pico heard has no link', href1 === '/bin/' + UID && !(await page.$('tr[data-grp="2"] a.clsgrp')) && !(await page.$('tr[data-grp="3"] a.clsgrp')), href1);
await page.click('tr[data-grp="2"] .clscond button.star[data-stars="5"]');
await page.waitForFunction(() => document.querySelectorAll('tr[data-grp="2"] .clscond .star.on').length === 5);
ok('a star click on the class page logs for that group\'s Pico', posts[posts.length - 1].bin === 31 && posts[posts.length - 1].stars === 5);
await page.hover('tr[data-grp="2"] .cls-wt-td .clscare'); await page.waitForTimeout(600);
ok('and its hover card has the new stars, the feeding and the weight', /Your stars: ★★★★★/.test(await tipNow()) && /Fed: .*apple scraps · 25 g/.test(await tipNow()) && /Bin weight: 1.50 kg/.test(await tipNow()), await tipNow());

// as the bin's own team: only the kids' row, clickable; never the teacher's rating
role = 'team';
await page.goto(W + '/bin/' + UID);
await page.waitForSelector('.cond .condrow', { timeout: 15000 });
const condT = await txt('.cond');
ok('the team sees only the kids\' row, and it is theirs to click', !/teacher|too wet/.test(condT) && (await page.$$('.cond button.star')).length === 5, condT);
ok('nor the teacher\'s ratings in the history', !/too wet|teacher<\/small>/.test(await page.innerHTML('.caretable')));
await page.click('.cond button.star[data-stars="5"]');
await page.waitForFunction(() => document.querySelectorAll('.cond .star.on').length === 5);
ok('their click logs a kids\' rating', posts[posts.length - 1].stars === 5 && log[40].some((r) => r.rater === 'kids' && r.stars === 5));
ok('no page errors', errs.length === 0, errs.join(' | '));
// saving a class: each group's teacher's bin number is its group number (group 2 had 7: it becomes 2)
role = 'teacher';
await page.goto(W + '/admin/classes'); await page.waitForSelector('#clsf');
await page.click('#clsf button[type=submit]');
await page.waitForFunction(() => /Saved/.test(document.getElementById('clsmsg').textContent));
const saved = classPosts[classPosts.length - 1].rows.map((r) => [r.grp, r.tbin]);
ok('saving: each group\'s bin number is its group number; empty rows stay unsaved', JSON.stringify(saved) === '[[1,1],[2,2],[3,3]]', JSON.stringify(saved));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'feeding and weighing OK');
process.exit(fails ? 1 : 0);
