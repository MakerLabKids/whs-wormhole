// Make your own show (docs/shows.html): start from a show that's already made, edit it in Piskel and
// back, and the Animate-it tools. A stub of the website's public shows API (another origin, as for
// real) serves one team's show.
//   cd tools/e2e && node showsgallery-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const DOCS = path.resolve(HERE, '../../docs');
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.py': 'text/plain' };
const docs = http.createServer((req, res) => {
  const p = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(8217, '127.0.0.1');
// the website's public shows: one team show (a copy of Conga under another name)
const TEAM = fs.readFileSync(path.join(DOCS, 'shows/conga.pbm'));
const SHA = crypto.createHash('sha256').update(TEAM).digest('hex');
const api = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), cors = { 'access-control-allow-origin': req.headers.origin || '*' };
  if (u.pathname === '/api/public/shows') { res.writeHead(200, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, files: [{ uid: 'abc123', name: 'dance-party', sha256: SHA, size: TEAM.length, frames: 100, w: 128, h: 64, set_at: 1 }] })); }
  if (u.pathname === '/api/public/now') { res.writeHead(200, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify({ bins: { abc123: { bin: 7, team: 'Dirt Vader' } } })); }
  if (u.pathname === '/api/public/shows/' + SHA) { res.writeHead(200, { ...cors, 'content-type': 'image/x-portable-bitmap' }); return res.end(TEAM); }
  res.writeHead(404, cors); res.end();
}).listen(8218, '127.0.0.1');
const U = 'http://127.0.0.1:8217', API = 'http://127.0.0.1:8218';
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const index = JSON.parse(fs.readFileSync(path.join(DOCS, 'shows/index.json'), 'utf8'));
const made = JSON.parse(fs.readFileSync(path.join(DOCS, 'shows/teams/index.json'), 'utf8'));

await page.goto(U + '/shows.html?surface=' + encodeURIComponent(API));
await page.waitForFunction(() => document.querySelectorAll('#gal-teams .tile').length > 0, null, { timeout: 8000 }).catch(() => {});
ok('every worm screen and logo has a tile', await page.locator('#gal-builtin .tile').count() === index.length, await page.locator('#gal-builtin .tile').count());
ok('every team-made show has a tile, and a link to its code', await page.locator('#gal-made .tile').count() === made.length &&
  await page.locator('#gal-made a', { hasText: 'see and change the code' }).count() === made.length, await page.locator('#gal-made .tile').count() + ' of ' + made.length);
ok('the teams\' shows from the website, named by bin and team', /Bin 7 · Dirt Vader/.test(await page.textContent('#gal-teams')), await page.textContent('#gal-teams'));
await page.locator('#gal-builtin .tile').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
const litOf = (sel) => page.evaluate((sel) => { const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200) n++; return n; }, sel);
ok('a tile shows a picture of its show', (await litOf('#gal-builtin .tile canvas')) > 50);

// point at it: it plays
const t0 = await page.evaluate(() => document.querySelector('#gal-builtin .tile canvas').toDataURL());
await page.hover('#gal-builtin .tile'); await page.waitForTimeout(400);
const t1 = await page.evaluate(() => document.querySelector('#gal-builtin .tile canvas').toDataURL());
ok('pointing at a tile plays it', t0 !== t1);

// click: a copy, under a new name
await page.click('#gal-builtin .tile'); await page.waitForTimeout(300);
ok('a click loads a copy into the converter, under a new name', await page.inputValue('#name') === 'big-worm-copy' && /A copy of/.test(await page.textContent('#stat')), await page.inputValue('#name') + ' / ' + await page.textContent('#stat'));
ok('with its frames and speed', /90 frames/.test(await page.textContent('#stat')) && await page.inputValue('#fps') === '20', await page.textContent('#stat'));
ok('the download is the copy', await page.getAttribute('#dl', 'download') === 'big-worm-copy.pbm');
const bytesOf = () => page.evaluate(async () => { const r = await fetch(document.getElementById('dl').href); return Array.from(new Uint8Array(await r.arrayBuffer())); });
const orig = await page.evaluate(async () => Array.from(new Uint8Array(await (await fetch('shows/big-worm.pbm')).arrayBuffer())));
const strip = (b) => { const t = Buffer.from(b).toString('latin1'); return t.replace(/# [^\n]*\n/g, ''); };
ok('the downloaded copy is the same show, dot for dot', strip(await bytesOf()) === strip(orig));

// the team show from the website
await page.click('#gal-teams .tile'); await page.waitForTimeout(300);
ok('a team\'s show from the website loads as a copy too', await page.inputValue('#name') === 'dance-party-copy' && /100 frames/.test(await page.textContent('#stat')), await page.inputValue('#name'));

// Edit it in Piskel and back
await page.click('#gal-builtin .tile >> nth=2'); await page.waitForTimeout(300);
const before = strip(await bytesOf());
await page.click('#toPiskel');
let pk = null;
for (let i = 0; i < 100 && !pk; i++) { pk = ctx.pages().find((p) => /piskel\/index\.html/.test(p.url())) || null; if (!pk) await page.waitForTimeout(100); }
await page.waitForFunction(() => /in Piskel now/i.test(document.getElementById('stat').textContent), null, { timeout: 30000 }).catch(() => {});
const inPk = await pk.evaluate(() => { const c = pskl.app.piskelController; return [c.getFrameCount(), c.getWidth(), c.getHeight(), c.getFPS(), c.getPiskel().getDescriptor().name]; });
ok('Edit it in Piskel puts every frame into Piskel at 128x64, at its speed and name', inPk[0] === 100 && inPk[1] === 128 && inPk[2] === 64 && inPk[3] === 20 && inPk[4] === 'wormhole-copy', inPk.join(' '));
await page.click('#fromPiskel'); await page.waitForTimeout(500);
ok('and Get my drawing from Piskel brings back exactly the same show', strip(await bytesOf()) === before && await page.inputValue('#name') === 'wormhole-copy');
await pk.evaluate(() => {                     // draw on frame 0: a 10x10 block in the corner
  const f = pskl.app.piskelController.getPiskel().getLayerAt(0).getFrameAt(0);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) f.setPixel(x, y, '#000000');
  $.publish(Events.PISKEL_RESET);
});
await page.click('#fromPiskel'); await page.waitForTimeout(500);
const corner = await page.evaluate(() => { const b = out[0], rb = Math.ceil(ow / 8); let n = 0; for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (b[y * rb + (x >> 3)] & (0x80 >> (x & 7))) n++; return n; });
ok('an edit made in Piskel comes back', corner === 100, corner);
await pk.close();

// Animate it
const frames = () => page.evaluate(() => out.length);
await page.fill('#an-text', 'HI\nWORM'); await page.click('#an-words'); await page.waitForTimeout(150);
ok('Words: one frame of big letters', await frames() === 1 && /Words: 1 frame/.test(await page.textContent('#an-done')), await page.textContent('#an-done'));
const wordsDots = await page.evaluate(() => { let n = 0; for (const v of out[0]) for (let k = v; k; k &= k - 1) n++; return n; });
ok('as big as they fit (two lines: scale 3, each font dot a 3x3 block)', wordsDots % 9 === 0 && wordsDots > 300, wordsDots);
await page.selectOption('#an-effect', 'explode and come back'); await page.fill('#an-n', '20'); await page.dispatchEvent('#an-n', 'input');
await page.click('#an-go'); await page.waitForTimeout(200);
ok('an effect is added after the frames there', await frames() === 21, await frames());
const lastSame = await page.evaluate(() => out[20].every((v, i) => v === out[0][i]));
ok('explode and come back ends where it started', lastSame);
await page.click('#an-undo'); await page.waitForTimeout(150);
ok('Undo goes back a step', await frames() === 1);
for (const e of await page.evaluate(() => AnimKit.EFFECTS)) {
  const n = await page.evaluate((e) => AnimKit.effect(e, out[0], 12, { ease: 'smooth', seed: 1, text: 'HI', scale: 'auto' }).length, e);
  ok('effect "' + e + '" makes frames', n > 0, n);
}
await page.selectOption('#an-effect', 'scroll in from the right');
await page.check('input[name="an-put"][value="replace"]'); await page.fill('#an-n', '3'); await page.dispatchEvent('#an-n', 'input');
await page.click('#an-go'); await page.waitForTimeout(150);
ok('Replace my frames', await frames() === 3);
await page.fill('#an-between', '8'); await page.dispatchEvent('#an-between', 'input');
await page.fill('#an-hold', '3'); await page.dispatchEvent('#an-hold', 'input');
await page.click('#an-keys'); await page.waitForTimeout(200);
ok('Keyframes: each pose held, in-betweens between, back to the first', await frames() === 3 * 3 + 3 * 8, await frames());
const smooth = await page.evaluate(() => {                 // an in-between is between: its dots' centre moves step by step
  const cx = (f) => { let s = 0, n = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) if (f[y * 16 + (x >> 3)] & (0x80 >> (x & 7))) { s += x; n++; } return n ? s / n : 0; };
  const xs = out.slice(13, 25).map(cx); return xs.every((x, i) => i === 0 || x <= xs[i - 1] + 0.5) && xs[0] > xs[xs.length - 1] + 10;   // pose 2 (half in) to pose 3 (in place): leftward
});
ok('the in-betweens move the dots steadily from one pose to the next', smooth);
await page.selectOption('#an-effect', 'typewriter'); await page.fill('#an-text', 'WORMS'); await page.click('#an-go'); await page.waitForTimeout(150);
const typed = await page.evaluate(() => { const w = AnimKit.words('WORMS', 'auto'); return [out.length, out[out.length - 1].every((v, i) => v === w[i])]; });
ok('typewriter types it out and ends on the whole words, in place', typed[0] >= 5 && typed[1], typed.join(' '));
ok('too many frames: only 100 kept, and it says so', await page.evaluate(() => { useFrames(new Array(150).fill(AnimKit.words('X', 2)), 'Test'); return out.length === 100 && /only the first 100/.test(document.getElementById('an-done').textContent); }));

// a link from a bin's page: ?show=<sha>
await page.goto(U + '/shows.html?surface=' + encodeURIComponent(API) + '&show=' + SHA + '&name=dance-party');
await page.waitForFunction(() => document.getElementById('name').value === 'dance-party-copy', null, { timeout: 8000 }).catch(() => {});
ok('a link from a bin\'s page opens a copy of that show', await page.inputValue('#name') === 'dance-party-copy');
await page.goto(U + '/shows.html?builtin=compost');
await page.waitForFunction(() => document.getElementById('name').value === 'compost-copy', null, { timeout: 8000 }).catch(() => {});
ok('?builtin= opens a copy of a worm screen', await page.inputValue('#name') === 'compost-copy');
await page.evaluate(() => document.getElementById('start-h').scrollIntoView()); await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(HERE, 'shots/shows-gallery.png'), fullPage: false });
await page.goto(U + '/shows.html#anim-h'); await page.waitForTimeout(400);
await page.screenshot({ path: path.join(HERE, 'shots/shows-animate.png') });

ok('no errors on the page', errs.length === 0, errs.join(' | '));
await browser.close(); docs.close(); api.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
