// The wall's teacher filter (it used to be a room filter, which no teacher cares about), in a
// real browser against a mock of the website:
//   cd tools/e2e && node wallteacher-e2e.mjs
// Signed in, the class lists carry the teacher's name; signed out they carry a letter ("Class A"),
// as the website sends them: the filter offers whichever the visitor may see.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const T = () => Math.floor(Date.now() / 1000);
const bin = (n) => ({ ts: T() - 20, clk: 'ntp', edge: 'burrow1', room: 1, bin: n, team: 'Bin ' + n, d: { moist1_pct: 40, parts: [], bin: { bin: n } } });
let signedIn = false;
const cls = (a, b) => (signedIn ? a : b);
const now = () => ({ ts: T(), edges: {}, stats: null,
  bins: { u31: bin(31), u32: bin(32), u33: bin(33), u34: bin(34), u35: bin(35) },
  classes: {                                       // by Pico number; bin 35 is in nobody's list
    31: { team: 'Soil Squad', period: 1, group: 1, cls: cls('Ms Rivera', 'Class B') },
    32: { team: 'Dirt Nerds', period: 1, group: 2, cls: cls('Ms Rivera', 'Class B') },
    33: { team: 'Wrigglers', period: 2, group: 1, cls: cls('Mr Chen', 'Class A') },
    34: { team: 'Castings', period: 2, group: 2, cls: cls('Ms Rivera', 'Class B') },
  } });
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') return signedIn ? json({ ok: true, role: 'teacher', team: { id: 2, name: 'ms-rivera' }, first_name: 'Ms Rivera' }) : json({ ok: false }, 401);
  if (u.pathname === '/api/now') return json(now());
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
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
const errs = [];
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(W + '/'); await page.waitForSelector('.tile', { state: 'attached' }); await page.waitForTimeout(400);
  return page;
}
let page = await open();
const options = () => page.$$eval('#fteacher option', (o) => o.map((x) => x.textContent).join(' | '));
const shown = async () => (await page.$$eval('.wall .tile', (els) => els.filter((e) => !e.hidden).map((e) => e.querySelector('.team').textContent))).sort().join(', ');

ok('there is no room filter any more', (await page.$('#froom')) === null && (await page.$('#fteacher')) !== null);
ok('signed out: the classes by their letter, with how many bins each has', (await options()) === 'all classes | Class A (1) | Class B (3) | (no class yet) (1)', await options());
await page.selectOption('#fteacher', 'Class B');
ok('picking one shows that class', (await shown()) === 'Castings, Dirt Nerds, Soil Squad' && /^3 of 5 bins$/.test(await page.textContent('#shown')), await shown());
await page.selectOption('#fteacher', '(no class yet)');
ok('and the Picos in nobody\'s list can be found', (await shown()) === 'Bin 35', await shown());
await page.selectOption('#fteacher', 'Class A'); await page.selectOption('#fper', '2');
ok('with the period filter: both must pass', (await shown()) === 'Wrigglers', await shown());
await page.click('.statbar button[data-stat="active"]');
ok('a click on a number clears it, like the other quick filters', (await page.inputValue('#fteacher')) === '' && (await shown()).split(', ').length === 5);
await page.close();

signedIn = true;
page = await open();
ok('signed in: the teachers by name', (await options()) === 'all teachers | Mr Chen (1) | Ms Rivera (3) | (no class yet) (1)', await options());
await page.selectOption('#fteacher', 'Ms Rivera');
ok('one teacher\'s bins, across her periods', (await shown()) === 'Castings, Dirt Nerds, Soil Squad', await shown());
await page.selectOption('#fteacher', 'Mr Chen');
ok('and the other\'s', (await shown()) === 'Wrigglers', await shown());

ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'teacher filter OK');
process.exit(fails ? 1 : 0);
