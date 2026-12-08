// Admin, Teams: set a teacher's password (they forgot it). In a real browser against a mock:
//   cd tools/e2e && node staffpass-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const teams = [
  { id: 1, name: 'admin', role: 'admin', period: null, bin: null, room: null, disabled: 0 },
  { id: 2, name: 'Ms Rivera', role: 'teacher', period: null, bin: null, room: null, disabled: 0 },
  { id: 3, name: 'Soil Squad', role: 'team', period: 1, bin: 31, room: 1, disabled: 0 },
];
const resets = [];
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return json({ ok: true, role: 'admin', team: { id: 1, name: 'admin' }, first_name: 'admin' });
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, stats: null, bins: {} });
  if (u.pathname === '/api/admin/teams' && q.method === 'GET') return json({ ok: true, teams });
  const m = u.pathname.match(/^\/api\/admin\/teams\/(\d+)\/reset$/);
  if (m && q.method === 'POST') {
    let body = ''; q.on('data', (c) => { body += c; });
    q.on('end', () => {
      const b = body ? JSON.parse(body) : {}; resets.push({ id: Number(m[1]), body: b });
      const t = teams.find((x) => x.id === Number(m[1]));
      json({ ok: true, team: t, passphrase: b.password ? null : 'mossy-ember-sprout' });
    });
    return;
  }
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({ ok: true }, 200);
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
let native = 0; page.on('dialog', (d) => { native++; d.dismiss(); });
let reloads = 0; page.on('load', () => { reloads++; });
await page.goto(W + '/admin/teams'); await page.waitForSelector('button[data-act]', { timeout: 15000 });
const dlg = async () => ({ title: await page.textContent('dialog.wormbox h3'), text: (await page.textContent('dialog.wormbox .wb-text')).replace(/\s+/g, ' ') });

ok('teacher and admin rows have "set password…"; a team row keeps "reset passphrase"',
  (await page.$('button[data-act="setpw"][data-id="2"]')) !== null && (await page.$('button[data-act="setpw"][data-id="1"]')) !== null &&
  (await page.$('button[data-act="reset"][data-id="3"]')) !== null && (await page.$('button[data-act="setpw"][data-id="3"]')) === null);
await page.hover('button[data-act="setpw"][data-id="2"]');
await page.waitForSelector('.tipcard:not([hidden])');
ok('hovering says what it does', /signed out everywhere/.test(await page.textContent('.tipcard')));

// type one
await page.click('button[data-act="setpw"][data-id="2"]');
await page.waitForSelector('dialog.wormbox[open]');
let d = await dlg();
ok('it asks in the site\'s box, for that teacher', d.title === "Set Ms Rivera's password" && /8 or more characters/.test(d.text) && /signed out everywhere/.test(d.text) && !/that is you/.test(d.text), JSON.stringify(d));
await page.fill('#wb-in', 'short'); await page.click('#wb-yes');
await page.waitForSelector('dialog.wormbox[open]');
ok('too short: told, nothing sent', (await page.textContent('dialog.wormbox h3')) === 'Too short' && resets.length === 0);
await page.click('#wb-yes'); await page.waitForSelector('dialog.wormbox', { state: 'detached' });
await page.click('button[data-act="setpw"][data-id="2"]');
await page.waitForSelector('dialog.wormbox[open]');
await page.fill('#wb-in', '  worms-are-great  '); await page.click('#wb-yes');
await page.waitForSelector('dialog.wormbox[open]');
ok('a good one: sent for that teacher, trimmed', resets.length === 1 && resets[0].id === 2 && resets[0].body.password === 'worms-are-great', JSON.stringify(resets));
d = await dlg();
ok('and confirmed, saying to tell them in person', d.title === 'Password set' && /Ms Rivera signs in with the new password/.test(d.text) && /in person/.test(d.text), JSON.stringify(d));
await page.click('#wb-yes'); await page.waitForSelector('dialog.wormbox', { state: 'detached' });

// leave it empty: a made-up one, shown once
await page.click('button[data-act="setpw"][data-id="2"]');
await page.waitForSelector('dialog.wormbox[open]'); await page.click('#wb-yes');
await page.waitForSelector('#passtext');
ok('empty: a made-up one, shown once to copy or print', resets.length === 2 && !('password' in resets[1].body) && /mossy-ember-sprout/.test(await page.textContent('#passtext')) && /New password for Ms Rivera/.test(await page.textContent('#passnote')));

// cancel sends nothing
await page.click('button[data-act="setpw"][data-id="2"]');
await page.waitForSelector('dialog.wormbox[open]'); await page.fill('#wb-in', 'something-long'); await page.click('#wb-no');
await page.waitForSelector('dialog.wormbox', { state: 'detached' });
ok('"Never mind" sends nothing', resets.length === 2);

// your own account: it says so, and the page reloads after (you are signed out)
await page.click('button[data-act="setpw"][data-id="1"]');
await page.waitForSelector('dialog.wormbox[open]');
ok('your own: it warns that you will have to sign in again', /that is you/.test((await dlg()).text));
await page.fill('#wb-in', 'my-own-new-one'); await page.click('#wb-yes');
await page.waitForSelector('dialog.wormbox[open]');
const before = reloads;
await page.click('#wb-yes');
await page.waitForEvent('load', { timeout: 8000 });
ok('and the page reloads after', reloads === before + 1 && resets.length === 3 && resets[2].id === 1);

// a team's passphrase reset now asks first
await page.waitForSelector('button[data-act="reset"][data-id="3"]');
await page.click('button[data-act="reset"][data-id="3"]');
await page.waitForSelector('dialog.wormbox[open]');
ok('a team\'s passphrase reset asks first', /Reset the passphrase\?/.test(await page.textContent('dialog.wormbox h3')) && resets.length === 3);
await page.click('#wb-yes'); await page.waitForSelector('#passtext');
ok('and then resets it', resets.length === 4 && resets[3].id === 3);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/staffpass.png') });

ok('never a browser box, no page errors', native === 0 && errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'staff password OK');
process.exit(fails ? 1 : 0);
