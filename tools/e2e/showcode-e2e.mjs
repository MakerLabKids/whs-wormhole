// Change a show's code (docs/shows.html, #code): a team's MicroPython runs in the browser (docs/mpy/) and
// draws the same frames as the gallery's files; edits run, are kept, errors name the line, a loop that
// never ends is stopped, Use it puts the show in the drawing, Start over and Save the code work.
// As a phone (iPhone 13) and with a mouse.   cd tools/e2e && node showcode-e2e.mjs
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const DOCS = path.resolve(HERE, '../../docs');
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.json': 'application/json', '.wasm': 'application/wasm', '.py': 'text/plain' };
const server = http.createServer((req, res) => {
  const p = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(8217, '127.0.0.1');
const U = 'http://127.0.0.1:8217/shows.html?surface=http://127.0.0.1:1';
const browser = await chromium.launch();

const ctx = await browser.newContext({ ...devices['iPhone 13'], acceptDownloads: true });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(U);
await page.waitForFunction(() => document.getElementById('cd-text').value.length > 100);
ok('the code box opens with a team show (Worm Wizards)', await page.inputValue('#cd-pick') === 'worm-wizards.py' && /class Name/.test(await page.inputValue('#cd-text')));
ok('every team is in the list, and a new show of your own', await page.locator('#cd-pick option').count() === new Set(JSON.parse(fs.readFileSync(path.join(DOCS, 'shows/teams/index.json'))).map((e) => e.code)).size + 1);
const run = async () => { await page.tap('#cd-run'); await page.waitForFunction(() => !document.getElementById('cd-run').disabled, null, { timeout: 30000 }); };
await run();
const same = await page.evaluate(async () => {
  const want = [];
  for (const k of ['name', 'art']) want.push(parsePbm(new Uint8Array(await (await fetch('shows/teams/worm-wizards-' + k + '.pbm')).arrayBuffer())));
  return code.shows.length === 2 && code.shows.every((s, i) => s.frames.length === want[i].frames.length && s.fps === want[i].fps &&
    s.frames.every((f, k) => f.every((v, j) => v === want[i].frames[k][j])));
});
ok('Run draws the same frames, dot for dot, as the gallery file (both shows)', same);
ok('and plays them, saying what it is', /spell it out: 70 frames, 15 a second/.test(await page.textContent('#cd-stat')), await page.textContent('#cd-stat'));
ok('the two shows can be picked', await page.isVisible('#cd-show') && await page.locator('#cd-show option').count() === 2);
const lit = await page.evaluate(() => { const d = document.getElementById('cd-view').getContext('2d').getImageData(0, 0, 128, 64).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200) n++; return n; });
ok('the little screen shows it', lit > 0, lit);

// a new show of your own: change a number, run again
await page.selectOption('#cd-pick', '_blank.py');
await page.waitForFunction(() => /class MyShow/.test(document.getElementById('cd-text').value));
await run();
ok('the new-show template runs: 40 frames', await page.evaluate(() => code.shows[0].frames.length === 40));
await page.fill('#cd-text', (await page.inputValue('#cd-text')).replace('frames = 40', 'frames = 20'));
await run();
ok('change frames = 40 to 20, Run: 20 frames', await page.evaluate(() => code.shows[0].frames.length === 20), await page.textContent('#cd-stat'));
ok('a print() shows what it printed', await (async () => {
  await page.fill('#cd-text', (await page.inputValue('#cd-text')).replace('        x = t * 3', '        if t == 0: print("hello from frame", t)\n        x = t * 3'));
  await run(); return /hello from frame 0/.test(await page.textContent('#cd-out')) && await page.isVisible('#cd-out'); })());

// errors name the line
const good = await page.inputValue('#cd-text');
await page.fill('#cd-text', good.replace('        o.text("HI!", 4, 4, 1)', '        o.txt("HI!", 4, 4, 1)'));
await run();
const err = await page.evaluate(() => { const ta = document.getElementById('cd-text'); return [document.getElementById('cd-out').textContent, ta.value.slice(ta.selectionStart, ta.selectionEnd)]; });
ok('a mistake: the error says which line, and that line is picked out', /Line \d+ has a problem/.test(err[0]) && /txt/.test(err[0]) && /o\.txt/.test(err[1]), JSON.stringify(err));
ok('and Use it is off until it runs again', await page.isDisabled('#cd-use'));
await page.fill('#cd-text', 'while True:\n    pass\n');
await page.tap('#cd-run');
await page.waitForFunction(() => !document.getElementById('cd-run').disabled, null, { timeout: 20000 });
ok('a loop that never ends is stopped after 10 seconds, and says why', /loop that never ends/.test(await page.textContent('#cd-out')));
await page.fill('#cd-text', good); await run();
ok('and the next Run works again', await page.evaluate(() => code.shows[0] && code.shows[0].frames.length === 20) && !(await page.isDisabled('#cd-use')));

// kept in the browser; Use it; Save; Start over
await page.reload();
await page.waitForFunction(() => document.getElementById('cd-text').value.length > 100);
ok('after a reload the changed code is still there', await page.inputValue('#cd-pick') === '_blank.py' && /frames = 20/.test(await page.inputValue('#cd-text')));
await run();
await page.tap('#cd-use'); await page.waitForTimeout(300);
ok('Use it puts the show in the drawing: 20 frames, in the pad, with its speed and a name',
  await page.evaluate(() => out.length === 20 && pad.frames().length === 20 && $('fps').value === '15' && $('name').value === 'my-show'), await page.evaluate(() => [out.length, $('fps').value, $('name').value].join()));
const [dl] = await Promise.all([page.waitForEvent('download'), page.tap('#cd-save')]);
ok('Save the code downloads it as a .py file', dl.suggestedFilename() === 'my-show.py' && /frames = 20/.test(fs.readFileSync(await dl.path(), 'utf8')));
await page.tap('#cd-reset');
ok('Start over brings back the original and forgets the change', /frames = 40/.test(await page.inputValue('#cd-text')) && await page.evaluate(() => localStorage.getItem('cd:_blank.py') === null));

// from the gallery: "see and change the code"
await page.locator('#gal-made a', { hasText: 'see and change the code' }).nth(2).tap();
await page.waitForFunction(() => code.file !== '_blank.py' && Math.abs(document.getElementById('code-h').getBoundingClientRect().top) < 200, null, { timeout: 5000 }).catch(() => {});
const opened = await page.evaluate(() => [code.file, document.getElementById('code-h').getBoundingClientRect().top]);
ok('"see and change the code" under a team show opens its code here and scrolls to it', opened[0] !== '_blank.py' && opened[1] > -50 && opened[1] < 200, opened.join(' '));
ok('nothing wider than the phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await page.evaluate(() => document.getElementById('code-h').scrollIntoView());
await page.screenshot({ path: path.join(HERE, 'shots/showcode-phone.png') });
ok('no errors on the page', errs.length === 0, errs.join(' | '));
await browser.close(); server.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
