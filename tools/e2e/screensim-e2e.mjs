// The website's screen simulator (docs/screensim.js) against the board's own code: the recording in
// fixtures/screensim-ref.json is lib/picolab.py's Display playing the worm bin's cycle under MicroPython
// (tools/gen-screenkit.py). Every frame the board showed for 20 ms or more must be what the simulator
// draws at that moment, dot for dot. Then the Make-your-own-show page: the simulator plays a drawing,
// and the AI sections hide.
//   cd tools/e2e && node screensim-e2e.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const REF = JSON.parse(fs.readFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fixtures/screensim-ref.json'), 'utf8'));
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(8216, '127.0.0.1');
const U = 'http://127.0.0.1:8216';
const browser = await chromium.launch(); const page = await browser.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

// ---- dot for dot against the board
await page.goto(U + '/shows.html');
const bars = [0, 1, 2].map((i) => { const f = new Array(5 * 16).fill(0); for (let y = 0; y < 16; y++) for (let x = 0; x < (i + 1) * 13; x++) f[y * 5 + (x >> 3)] |= 0x80 >> (x & 7); return f; });
const checks = [];
for (let i = 0; i < REF.frames.length - 1; i++) {          // (the last one: the recording stops, its length is unknown)
  const [t, hex] = REF.frames[i], next = REF.frames[i + 1][0];
  if (next - t >= 20) checks.push([t + Math.floor((next - t) / 2), hex, t]);
}
const bad = await page.evaluate(({ cfg, bars, checks }) => {
  const sim = window.ScreenSim({ name: cfg.name, rows: cfg.rows, marquee: cfg.marquee, dataS: cfg.data_s,
    show: { frames: bars.map((f) => new Uint8Array(f)), w: 40, h: 16, fps: 5, holdMs: 1000 } });
  return checks.filter(([t, hex]) => window.ScreenSim.hex(sim.frameAt(t)) !== hex).map(([t, hex, t0]) => t0 + ':' + sim.phaseAt(t));
}, { cfg: REF.cfg, bars, checks });
ok('the simulator draws what the board drew, at the time it drew it (' + checks.length + ' frames: readings, the marquee crossing, a show, again)', bad.length === 0, bad.slice(0, 8).join(' '));
ok('the recording covers every part of the cycle', REF.frames.length > 300);

// ---- the page: the simulator plays the drawing in the bin's cycle
await page.click('#sample');
await page.waitForTimeout(300);
await page.fill('#sim-name', 'Dirt Nerds');
await page.fill('#sim-rows', 'SOIL: 21.3C\nMOIST: 62%\nDIST: 118 mm');
await page.click('#sim-skip');                       // straight to the show
await page.waitForTimeout(250);
const lit = async () => page.evaluate(() => { const c = document.getElementById('sim'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200) n++; return n; });
ok('the simulator shows the drawing in its turn', /show/i.test(await page.textContent('#sim-phase')) && (await lit()) > 100, await page.textContent('#sim-phase'));
await page.click('#sim-restart'); await page.waitForTimeout(250);
ok('and the readings with the name before it', /readings/i.test(await page.textContent('#sim-phase')) && (await lit()) > 100, await page.textContent('#sim-phase'));

// ---- the AI sections: there, and hidden by the switch or by ?ai=off (a school that does not want them)
ok('the AI help is on the page', await page.isVisible('.ai-only'));
await page.click('#ai-toggle');
ok('one click hides every AI section', !(await page.isVisible('.ai-only')));
await page.reload(); await page.waitForTimeout(200);
ok('and it stays hidden on the next visit', !(await page.isVisible('.ai-only')));
await page.click('#ai-toggle');
await page.goto(U + '/shows.html?ai=off'); await page.waitForTimeout(200);
ok('a link with ?ai=off has no AI sections, and no switch to bring them back', !(await page.isVisible('.ai-only')) && !(await page.isVisible('#ai-toggle')));
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close(); server.close();
console.log(fails ? fails + ' FAILED' : 'screen simulator OK');
process.exit(fails ? 1 : 0);
