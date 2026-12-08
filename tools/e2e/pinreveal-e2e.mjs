// A bin's PIN, revealed on its page to a signed-in teacher or admin, in a real browser against a mock:
//   cd tools/e2e && node pinreveal-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
let role = 'teacher';
const looked = [], messages = [];
const me = () => role === 'team' ? { ok: true, role: 'team', team: { id: 5, name: 'Wrigglers', bin: 67 }, first_name: 'Ada' }
  : role ? { ok: true, role, team: { id: 2, name: role }, first_name: role === 'admin' ? 'admin' : 'Ms Rivera' } : null;
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return me() ? json(me()) : json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, classes: {}, stats: null,
    bins: { u67: { ts: T() - 20, clk: 'ntp', edge: 'burrow1', room: 1, bin: 67, team: 'The Wrigglers', period: 1, d: { name: 'The Wrigglers', ip: '192.168.4.16', moist1_pct: 40, parts: [], bin: { bin: 67 } } } } });
  if (u.pathname === '/api/admin/pin') {
    if (!role || role === 'team') return json({ ok: false, error: 'teachers and admins only' }, role ? 403 : 401);
    looked.push(u.searchParams.get('uid'));
    return json({ ok: true, uid: 'u67', pin: '924', name: 'The Wrigglers', ip: '192.168.4.16', ts: T() - 20 });
  }
  if (u.pathname === '/api/messages') {
    if (q.method === 'POST') { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { messages.push(JSON.parse(b)); json({ ok: true, uid: 'u67', slots: [] }); }); return; }
    return json({ ok: true, uid: 'u67', slots: [] });
  }
  if (u.pathname === '/api/history') return json({ uid: 'u67', step: '5m', points: [] });
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({ ok: true });
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const errs = [];
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => { errs.push('a browser box: ' + d.message()); d.dismiss(); });
  await page.goto(W + '/bin/u67'); await page.waitForSelector('.binhead', { timeout: 15000 }); await page.waitForTimeout(600);
  return page;
}
for (const r of ['teacher', 'admin']) {
  role = r; looked.length = 0;
  const page = await open();
  ok(r + ': a "reveal PIN" button, the PIN not shown', (await page.textContent('#pinbtn')).trim() === 'reveal PIN' && !/924/.test(await page.textContent('.binhead')));
  await page.click('#pinbtn');
  await page.waitForFunction(() => /PIN\s*924/.test(document.querySelector('#pinbtn').textContent));
  ok(r + ': a click shows it', /PIN\s*924/.test(await page.textContent('#pinbtn')) && looked.length === 1);
  await page.hover('#pinbtn'); await page.waitForTimeout(150);
  const c = await page.$eval('.tipcard', (e) => e.innerText.replace(/\s+/g, ' '));
  ok(r + ': hovering says what it was worked out from', /The Wrigglers/.test(c) && /192\.168\.4\.16/.test(c) && /changes when the name or the address changes/.test(c) && /noted under your name/.test(c), c);
  await page.waitForTimeout(1500);
  ok(r + ': it stays shown while the page updates', /PIN\s*924/.test(await page.textContent('#pinbtn')));
  await page.click('#pinbtn');
  ok(r + ': a second click hides it', (await page.textContent('#pinbtn')).trim() === 'reveal PIN');
  await page.close();
}

// a teacher sending a message is not asked for the PIN: the worked-out one goes with it
role = 'teacher'; looked.length = 0;
let page = await open();
await page.evaluate(() => localStorage.setItem('pin:u67', '111'));      // an old PIN left on this browser must not be used
await page.waitForSelector('button.msg-save[data-i="0"]', { timeout: 10000 }).catch(() => null);
const save = await page.$('button.msg-save[data-i="0"]');
if (save) {
  await page.fill('input.msg-title >> nth=0', 'Water me');
  await save.click(); await page.waitForTimeout(800);
  ok('a teacher\'s message goes with the PIN worked out now, not an old one, without asking', messages.length === 1 && messages[0].pin === '924' && looked.length === 1, JSON.stringify(messages[0] || {}));
} else ok('the messages widget is on the page for a teacher', false, await page.$eval('body', (b) => b.innerText.slice(0, 300)));
await page.close();

// Projector mode: the button is not there, a shown PIN goes away, and a message still works unseen
role = 'teacher'; looked.length = 0; messages.length = 0;
page = await open();
await page.click('#pinbtn'); await page.waitForFunction(() => /924/.test(document.querySelector('#pinbtn').textContent));
await page.click('#proj'); await page.waitForTimeout(300);
ok('switching the projector on hides a shown PIN and its button', (await page.$('#pinbtn')) === null && !/924/.test(await page.textContent('body')));
looked.length = 0;
await page.reload(); await page.waitForSelector('.binhead'); await page.waitForTimeout(600);   // the projector choice is kept on the browser: the page opens in it
ok('a page opened in Projector mode has no "reveal PIN"', (await page.$eval('body', (b) => b.classList.contains('projector'))) && (await page.$('#pinbtn')) === null);
await page.waitForSelector('button.msg-save[data-i="0"]', { timeout: 10000 });
await page.fill('input.msg-title >> nth=0', 'Water me'); await page.click('button.msg-save[data-i="0"]'); await page.waitForTimeout(800);
ok('a message from the projector still goes with the PIN, never shown', messages.length === 1 && messages[0].pin === '924' && !/924/.test(await page.textContent('body')), JSON.stringify(messages[0] || {}));
await page.click('#proj'); await page.waitForTimeout(300);
ok('projector off: the button is back, the PIN still hidden until asked', (await page.textContent('#pinbtn')).trim() === 'reveal PIN');
await page.evaluate(() => localStorage.removeItem('dash.projector'));
await page.close();

// a team, and nobody: no button
for (const r of ['team', null]) {
  role = r; page = await open();
  ok((r || 'signed out') + ': no "reveal PIN" button', (await page.$('#pinbtn')) === null);
  await page.close();
}

ok('no page errors, never a browser box', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'PIN reveal OK');
process.exit(fails ? 1 : 0);
