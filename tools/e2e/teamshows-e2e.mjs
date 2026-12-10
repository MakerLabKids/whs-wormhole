// "send each team its two shows" on the Classes page, against a local Worker with a pretend Burrow.
// The lab guide's team shows (makerlabkids.github.io/.../shows/teams/) are served from docs/ here.
// Run with teamshows-e2e.sh.
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
const W = 'http://127.0.0.1:8787', SHOTS = process.env.SHOTS || '.';
const TEAMS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs/shows/teams');
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  (' + String(info).slice(0, 400) + ')' : '')); if (!cond) fails++; };
const post = (p, body, headers = {}) => fetch(W + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const T = () => Math.floor(Date.now() / 1000);
const U = (n) => 'bb0000000000' + String(n).padStart(4, '0');
const bin = (n) => ({ ts: T(), clk: 'ntp', room: 1, edge: 'burrow1', name: 'Bin ' + n, team: 'Bin ' + n, period: null, bin: n,
  d: { in_temp_c: 21, bin: { team: 'Bin ' + n, bin: n } } });
const snapshot = async () => { const bins = {}; for (const n of [42, 43, 44]) bins[U(n)] = bin(n); return (await post('/v1/edge/snapshot', { edge: 'burrow1', room: 1, ts: T(), clk: 'ntp', bins, status: {} }, { authorization: 'Bearer tok1' })).json(); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(TEAMS, f))).digest('hex');

let r = await post('/api/admin/bootstrap', { name: 'quincy', password: 'password123', bootstrap: 'bootstrap-me' });
ok('bootstrap admin', r.ok || r.status === 409, 'status ' + r.status);
await snapshot();

const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } }); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
let fetched = 0;
await page.route('https://makerlabkids.github.io/whs-wormhole/shows/teams/**', (route) => {
  const f = path.join(TEAMS, decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()));
  fetched++;
  if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }, body: fs.readFileSync(f) });
});
await page.goto(W + '/login'); await page.waitForTimeout(800);
await page.click('#staff'); await page.fill('#sn', 'quincy'); await page.fill('#pp', 'password123'); await page.click('#lf button[type=submit]');
await page.waitForTimeout(1200);
const api = (p, body) => page.evaluate(async ([p, body]) => { const r = await fetch(p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); return r.json(); }, [p, body]);

// four groups: two teams with shows (one by its short name), one with no show, one whose Pico was never heard
await api('/api/admin/classes', { action: 'save', rows: [
  { teacher: 'Sliger', period: 2, grp: 1, team: 'Worm Wizards', bin: 42 },
  { teacher: 'Sliger', period: 2, grp: 2, team: '#Builtlikeaworm-DT', bin: 43 },
  { teacher: 'Sliger', period: 2, grp: 3, team: 'No Such Team', bin: 44 },
  { teacher: 'Sliger', period: 2, grp: 4, team: 'Ghost Team', bin: 50 },
  { teacher: 'Sliger', period: 2, grp: 5, team: '', bin: null }] });
// bin 43 already has a show of its own, and a playlist
const tiny = Buffer.concat([Buffer.from('P4\n8 8\n'), Buffer.alloc(8, 0x18)]).toString('base64');
await api('/api/shows', { uid: U(43), name: 'my-cat', pbm: tiny });
await api('/api/shows', { uid: U(43), list: ['my-cat', 'Big Worm'] });

await page.goto(W + '/admin/classes'); await page.waitForSelector('#clsshows', { timeout: 15000 });
await page.click('#clsshows');
await page.waitForSelector('dialog.wormbox', { timeout: 8000 });
const text = await page.textContent('dialog.wormbox .wb-text');
ok('the box says which bins get their shows, and which are left out and why',
  /2 bins get/.test(text) && /Pico 42: Worm Wizards/.test(text) && /Pico 43: #Builtlikeaworm-DT/.test(text) &&
  /No Such Team \(Pico 44\): no team show by that name/.test(text) && /Ghost Team \(Pico 50\): that Pico has not been heard/.test(text), text);
await page.screenshot({ path: SHOTS + '/teamshows-ask.png' });
await page.click('#wb-yes');
await page.waitForFunction(() => /Pico 43 ✓/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 15000 });
ok('the page says it is done', /Pico 42 ✓ · Pico 43 ✓/.test(await page.textContent('#clsmsg')), await page.textContent('#clsmsg'));

const s42 = await api('/api/shows?uid=' + U(42)), s43 = await api('/api/shows?uid=' + U(43)), s44 = await api('/api/shows?uid=' + U(44));
const f = (s, n) => (s.files || []).find((x) => x.name === n);
ok('Worm Wizards\' bin has its name show and picture show, byte for byte', f(s42, 'team-name')?.sha256 === sha('worm-wizards-name.pbm') && f(s42, 'team-picture')?.sha256 === sha('worm-wizards-art.pbm'));
ok('and plays: team name, team picture, then the worm shows', JSON.stringify(s42.list) === JSON.stringify(['team-name', 'team-picture', ...s42.builtins]), JSON.stringify(s42.list));
ok('#Builtlikeaworm-DT found its shows by the shorter name', f(s43, 'team-name')?.sha256 === sha('builtlikeaworm-name.pbm'), JSON.stringify(s43.files.map((x) => x.name)));
ok('a bin with its own playlist: the team shows first, then what it had (its own show kept)', JSON.stringify(s43.list) === JSON.stringify(['team-name', 'team-picture', 'my-cat', 'Big Worm']) && f(s43, 'my-cat'), JSON.stringify(s43.list));
ok('the team with no show was left alone', !(s44.files || []).length && s44.list === null);
ok('the bins have a new rev to fetch', s42.rev > 0 && !s42.on_board);
const snap = await snapshot();
ok('the Burrow is told about both bins', JSON.stringify(snap).includes(U(42)) && JSON.stringify(snap).includes(U(43)));

// again: nothing doubles
await page.click('#clsshows'); await page.waitForSelector('dialog.wormbox'); await page.click('#wb-yes');
await page.waitForFunction(() => /Pico 43 ✓/.test(document.querySelector('#clsmsg').textContent) && !/Sending/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 15000 });
const again = await api('/api/shows?uid=' + U(43));
ok('sending again replaces them, the playlist does not grow', JSON.stringify(again.list) === JSON.stringify(['team-name', 'team-picture', 'my-cat', 'Big Worm']) && again.files.length === 3, JSON.stringify(again.list));
ok('no errors on the page', errs.length === 0, errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
