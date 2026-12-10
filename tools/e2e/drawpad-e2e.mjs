// The drawing pad on Make your own show (docs/drawpad.js in docs/shows.html), as a phone (iPhone 13, touch)
// and with a mouse: every tool draws what it should, frames, undo/redo, play, zoom and two-finger pinch,
// and what is drawn is the drawing the page previews and downloads (and the other way round).
//   cd tools/e2e && node drawpad-e2e.mjs
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const DOCS = path.resolve(HERE, '../../docs');
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.py': 'text/plain' };
const server = http.createServer((req, res) => {
  const p = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(8217, '127.0.0.1');
const U = 'http://127.0.0.1:8217/shows.html?surface=http://127.0.0.1:1';
const browser = await chromium.launch();

// ---- as a phone
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(U); await page.waitForTimeout(500);

// touch strokes: pointer events with pointerType touch, at screen dots (x 0..127, y 0..63)
await page.evaluate(() => {
  const cv = document.querySelector('#drawpad canvas');
  window.dot = (x, y) => { const r = cv.getBoundingClientRect(); return [r.left + (x + 0.5) * r.width / 128, r.top + (y + 0.5) * r.height / 64]; };
  window.touch = (type, id, x, y) => { const [cx, cy] = dot(x, y); cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true, isPrimary: id === 1 })); };
  window.stroke = (pts) => { touch('pointerdown', 1, ...pts[0]); for (const p of pts.slice(1)) touch('pointermove', 1, ...p); touch('pointerup', 1, ...pts[pts.length - 1]); };
  window.lit = (f) => { let n = 0; for (const v of f) for (let k = v; k; k &= k - 1) n++; return n; };
  window.isOn = (f, x, y) => (f[y * 16 + (x >> 3)] & (0x80 >> (x & 7))) !== 0;
  window.padF = () => { const b = out[0]; return b ? screenFrames()[0] : new Uint8Array(1024); };
});
const tool = (t) => page.tap(`#drawpad [data-tool="${t}"]`);
const size = (n) => page.tap(`#drawpad [data-size="${n}"]`);
const act = (a) => page.tap(`#drawpad [data-act="${a}"]`);
const outLen = () => page.evaluate(() => out.length);

ok('the pad is the first thing in step 1, before Piskel (closed on a phone)', await page.isVisible('#drawpad canvas') && !(await page.evaluate(() => document.getElementById('pk-more').open)));
ok('the Piskel buttons are hidden on a phone', !(await page.isVisible('#fromPiskel')) && !(await page.isVisible('#toPiskel')));
const narrow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, small: [...document.querySelectorAll('#drawpad .dp-bar button')].filter((b) => b.offsetParent && (b.offsetWidth < 44 || b.offsetHeight < 44)).length }));
ok('nothing wider than the phone, every button at least 44 px (a finger)', narrow.sw <= narrow.vw && narrow.small === 0, JSON.stringify(narrow));

// it starts with the Woodstock High logo; the orange "clear" link in the text presses the pad's Clear button
await page.waitForFunction(() => out.length === 1);
ok('the pad opens with the Woodstock High logo (one picture)', await page.evaluate(() => out.length === 1 && lit(screenFrames()[0]) > 200 && pad.frames().length === 1), await page.evaluate(() => lit(screenFrames()[0])));
await page.tap('a.padclear');
ok('the clear link in the text clears the screen', await page.evaluate(() => lit(padF()) === 0));
await act('undo');
ok('and Undo brings the logo back', await page.evaluate(() => lit(padF()) > 200));
await act('clear');

// pen
await tool('pen'); await size('1');
await page.evaluate(() => stroke([[10, 10], [20, 10]]));
let f = await page.evaluate(() => Array.from(padF()));
ok('a finger stroke with the pen draws a line of dots', await page.evaluate(() => { const f = padF(); return lit(f) === 11 && isOn(f, 10, 10) && isOn(f, 20, 10); }), await page.evaluate(() => lit(padF())));
ok('and it is the drawing: one frame, previewed, downloadable', await outLen() === 1 && /A picture/.test(await page.textContent('#stat')) && !(await page.getAttribute('#dl', 'class')).includes('off'));
await size('3'); await page.evaluate(() => stroke([[10, 30], [30, 30]]));
ok('a bigger pen draws a thicker line', await page.evaluate(() => { const f = padF(); return isOn(f, 20, 29) && isOn(f, 20, 31) && !isOn(f, 20, 33); }));
await act('undo'); await page.waitForTimeout(50);
ok('Undo takes the last stroke away', await page.evaluate(() => { const f = padF(); return lit(f) === 11; }));
await act('redo');
ok('Redo puts it back', await page.evaluate(() => isOn(padF(), 20, 31)));
await tool('eraser'); await page.evaluate(() => stroke([[15, 5], [15, 40]]));
ok('the eraser rubs out', await page.evaluate(() => { const f = padF(); return !isOn(f, 15, 10) && !isOn(f, 15, 30) && isOn(f, 10, 10); }));

// shapes
await act('clear'); await size('1');
await tool('line'); await page.evaluate(() => stroke([[0, 0], [60, 30], [127, 63]]));
ok('line: from where the finger went down to where it came up', await page.evaluate(() => { const f = padF(); return isOn(f, 0, 0) && isOn(f, 127, 63) && !isOn(f, 60, 15) && lit(f) >= 128 && lit(f) <= 130; }), await page.evaluate(() => lit(padF())));
await act('clear'); await tool('box'); await page.evaluate(() => stroke([[10, 10], [40, 30]]));
ok('box: an outline', await page.evaluate(() => { const f = padF(); return isOn(f, 10, 10) && isOn(f, 40, 30) && isOn(f, 25, 10) && !isOn(f, 25, 20); }));
await tool('fill'); await page.evaluate(() => stroke([[25, 20]]));
ok('fill: the inside of the box fills, the outside does not', await page.evaluate(() => { const f = padF(); return isOn(f, 25, 20) && isOn(f, 11, 11) && !isOn(f, 50, 50) && lit(f) === 31 * 21; }), await page.evaluate(() => lit(padF())));
await page.evaluate(() => stroke([[25, 20]]));
ok('fill on a lit part makes it dark', await page.evaluate(() => lit(padF()) === 0));
await page.check('#drawpad .dp-filled'); await tool('circle'); await page.evaluate(() => stroke([[44, 12], [84, 52]]));
ok('circle, filled: a round blob in the box dragged', await page.evaluate(() => { const f = padF(); return isOn(f, 64, 32) && !isOn(f, 45, 13) && isOn(f, 44, 32) && isOn(f, 64, 52); }));
await page.uncheck('#drawpad .dp-filled'); await act('clear');
await tool('words'); await page.fill('#drawpad .dp-text', 'HI'); await page.selectOption('#drawpad .dp-wscale', '2');
await page.evaluate(() => stroke([[30, 20], [64, 32]]));
const wordsOk = await page.evaluate(() => { const f = padF(), w = AnimKit.words('HI', 2), b = AnimKit.box(f); return lit(f) === lit(w) && Math.abs(b.cx - 64) <= 1 && Math.abs(b.cy - 32) <= 1; });
ok('words: big letters, placed where the finger lifts', wordsOk);
await tool('move'); await page.evaluate(() => stroke([[64, 32], [74, 22]]));
ok('move it: the whole drawing slides', await page.evaluate(() => { const b = AnimKit.box(padF()); return Math.abs(b.cx - 74) <= 1 && Math.abs(b.cy - 22) <= 1; }));

// frames
await act('dup'); await page.waitForTimeout(50);
ok('Copy frame: two frames, the second a copy', await outLen() === 2 && await page.evaluate(() => screenFrames()[1].every((v, i) => v === screenFrames()[0][i])));
await tool('move'); await page.evaluate(() => stroke([[64, 32], [54, 32]]));
const onion = await page.evaluate(() => { const c = document.querySelector('#drawpad canvas'), d = c.getContext('2d').getImageData(0, 0, 128, 64).data; let dim = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 80 && d[i + 2] < 120) dim++; return dim; });
ok('the frame before shows faintly behind (onion skin)', onion > 50, onion);
ok('the strip shows both frames, the second picked', await page.locator('#drawpad .dp-strip button').count() === 2 && await page.getAttribute('#drawpad .dp-strip button >> nth=1', 'class') === 'on');
await act('add'); await act('left');
ok('New frame, moved left: blank in the middle', await outLen() === 3 && await page.evaluate(() => lit(screenFrames()[1]) === 0 && lit(screenFrames()[2]) > 0));
await act('del');
ok('Delete frame', await outLen() === 2);
ok('a video: the preview says frames', /2 frames/.test(await page.textContent('#stat')), await page.textContent('#stat'));
await act('play'); await page.waitForTimeout(250);
ok('Play runs, and says Stop', /Stop/.test(await page.textContent('#drawpad [data-act="play"]')));
await act('play');
await page.tap('#drawpad .dp-strip button >> nth=0'); await act('flip');
ok('Flip mirrors the frame', await page.evaluate(() => { const b = AnimKit.box(screenFrames()[0]); return Math.abs(b.cx - (127 - 74)) <= 1; }));

// zoom: the window keeps its size (nothing on the page moves), the picture inside grows and scrolls
const where = () => page.evaluate(() => { const v = document.querySelector('#drawpad .dp-view').getBoundingClientRect(), s = document.querySelector('#drawpad .dp-strip').getBoundingClientRect(); return [Math.round(v.width), Math.round(v.height), Math.round(s.top - v.top)].join(); });
const w0 = await where();
ok('Zoom out and Zoom in look alike, and neither is greyed out', await page.evaluate(() => { const a = document.querySelector('#drawpad [data-act=zoomout]'), b = document.querySelector('#drawpad [data-act=zoomin]'); return !a.disabled && !b.disabled && /Zoom out/.test(a.textContent) && /Zoom in/.test(b.textContent) && a.querySelector('svg') && b.querySelector('svg'); }));
await act('zoomout');
ok('Zoom out at the whole screen says so (and nothing moves)', /whole screen/.test(await page.textContent('#drawpad .dp-note')) && await where() === w0);
await act('zoomin'); await act('zoomin');
ok('zooming does not change the size of the window or move what is below it', await where() === w0, w0 + ' / ' + await where());
const z = await page.evaluate(() => { const v = document.querySelector('#drawpad .dp-view'), c = v.querySelector('canvas'); return [c.offsetWidth / v.clientWidth, v.scrollWidth > v.clientWidth]; });
ok('Zoom makes the screen bigger, and it scrolls', z[0] > 2.5 && z[1], z.join(' '));
const before = await page.evaluate(() => Array.from(screenFrames()[0]).join());
const sl = await page.evaluate(() => { const v = document.querySelector('#drawpad .dp-view'), c = v.querySelector('canvas'); v.scrollLeft = 200; const s0 = v.scrollLeft, w0 = c.offsetWidth;
  // two fingers 30 dots apart move left together, a dot at a time, as fingers do
  // (screen positions fixed at the start: fingers are on the glass, the canvas slides under them)
  const [ax, ay] = dot(50, 30), [bx] = dot(80, 30), step = dot(51, 30)[0] - ax;
  const at = (type, id, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: ay, bubbles: true }));
  at('pointerdown', 1, ax); at('pointerdown', 2, bx);
  for (let k = 1; k <= 8; k++) { at('pointermove', 1, ax - k * step); at('pointermove', 2, bx - k * step); }
  at('pointerup', 1, ax - 8 * step); at('pointerup', 2, bx - 8 * step);
  return [s0, v.scrollLeft, w0, c.offsetWidth]; });
ok('two fingers slide the view and draw nothing', sl[1] > sl[0] && sl[2] === sl[3] && before === await page.evaluate(() => Array.from(screenFrames()[0]).join()), sl.join(' '));
const pz = await page.evaluate(() => { const c = document.querySelector('#drawpad canvas'), w0 = c.offsetWidth;
  touch('pointerdown', 1, 50, 30); touch('pointerdown', 2, 60, 30);
  for (let k = 1; k <= 6; k++) { touch('pointermove', 1, 50 - k, 30); touch('pointermove', 2, 60 + k, 30); }
  touch('pointerup', 1, 44, 30); touch('pointerup', 2, 66, 30);
  return [w0, c.offsetWidth]; });
ok('a pinch out zooms in', pz[1] > pz[0], pz.join(' '));

await act('zoomout'); await act('zoomout'); await page.evaluate(() => { while (pad.zoom() > 1) document.querySelector('#drawpad [data-act=zoomout]').click(); });
ok('zoomed back out: the window is the same size it started', await where() === w0, await where());

// Expand: the pad fills the browser window, the drawing window is bigger, zoom works there too; Smaller goes back
const vh0 = await page.evaluate(() => document.querySelector('#drawpad .dp-view').offsetHeight);
await act('big');
const bigv = await page.evaluate(() => { const d = document.querySelector('#drawpad .dp'), v = d.querySelector('.dp-view'), c = v.querySelector('canvas'); return { big: d.classList.contains('big'), h: v.offsetHeight, cw: c.offsetWidth, vw: v.clientWidth, label: d.querySelector('[data-act=big]').textContent.trim() }; });
ok('Expand makes the drawing window bigger (and the button says Smaller)', bigv.big && bigv.h > vh0 * 1.5 && bigv.label === 'Smaller', JSON.stringify(bigv) + ' was ' + vh0);
await act('zoomin');
ok('on an upright phone the picture fills the big window top to bottom (slide sideways to see it all)', bigv.cw > bigv.vw * 1.5, JSON.stringify(bigv));
ok('zoom works in the big window', await page.evaluate(() => { const v = document.querySelector('#drawpad .dp-view'); return v.querySelector('canvas').offsetWidth > v.clientWidth * 2.2; }));
await act('zoomout');
await page.evaluate(() => document.querySelector('#drawpad [data-act=big]').click());
ok('Smaller goes back to the normal window', await page.evaluate(() => !document.querySelector('#drawpad .dp').classList.contains('big')) && await where() === w0, await where());

// the other way: a copy from the gallery, an effect: the pad shows them
await page.evaluate(() => document.getElementById('start-h').scrollIntoView());
await page.waitForFunction(() => document.querySelectorAll('#gal-builtin .tile').length > 3);
await page.tap('#gal-builtin .tile >> nth=0'); await page.waitForTimeout(600);
ok('a gallery copy opens in the pad, every frame', await page.locator('#drawpad .dp-strip button').count() === 90 && await page.inputValue('#name') === 'big-worm-copy');
ok('and the page scrolls to the pad', await page.evaluate(() => { const r = document.getElementById('draw-h').getBoundingClientRect(); return r.top > -50 && r.top < 200; }));
// the slider under the window: drag it and the frames go by in the window, the strip slides along, the frame is picked
const scrub = await page.evaluate(() => {
  const pos = document.querySelector('#drawpad .dp-pos'), s = document.querySelector('#drawpad .dp-strip'), c = document.querySelector('#drawpad .dp-view canvas');
  const seen = [];
  for (const v of [10, 30, 60]) { pos.value = v; pos.dispatchEvent(new Event('input', { bubbles: true }));
    const on = s.querySelector('.on'), sr = s.getBoundingClientRect(), br = on.getBoundingClientRect();
    const d = c.getContext('2d').getImageData(0, 0, 128, 64).data, f = pad.frames()[v - 1]; let same = true;
    for (let i = 0; i < 128 * 64 && same; i++) if (((f[i >> 3] & (0x80 >> (i & 7))) !== 0) !== (d[i * 4 + 2] > 200)) same = false;
    seen.push({ idx: pad.index(), on: [...s.children].indexOf(on), inView: br.left >= sr.left && br.right <= sr.right, same, label: document.querySelector('#drawpad .dp-posl').textContent, sl: s.scrollLeft });
  }
  return seen; });
ok('the slider picks the frame, shows it big, and slides the strip so its thumbnail is in view and marked',
  scrub.every((x, i) => x.idx === [9, 29, 59][i] && x.on === x.idx && x.inView && x.same && x.label === 'Frame ' + (x.idx + 1) + ' of 90') && scrub[2].sl > scrub[0].sl, JSON.stringify(scrub));
await act('play'); await page.waitForTimeout(300);
const pl = await page.evaluate(() => document.querySelector('#drawpad .dp-pos').value);
await page.waitForTimeout(300);
ok('while it plays, the slider moves along', await page.evaluate(() => document.querySelector('#drawpad .dp-pos').value) !== pl);
await act('play');
await page.tap('#drawpad .dp-strip button >> nth=0'); await tool('pen'); await page.evaluate(() => stroke([[0, 0], [5, 0]]));
ok('drawing on the copy changes that frame only', await outLen() === 90 && await page.evaluate(() => isOn(screenFrames()[0], 3, 0)));
await act('undo');
ok('Undo after a gallery copy goes back to the copy', await page.evaluate(() => !isOn(screenFrames()[0], 3, 0)));
await page.selectOption('#an-effect', 'zoom in'); await page.check('input[name="an-put"][value="replace"]');
await page.fill('#an-n', '5'); await page.dispatchEvent('#an-n', 'input'); await page.tap('#an-go'); await page.waitForTimeout(200);
ok('an Animate effect shows up in the pad', await page.locator('#drawpad .dp-strip button').count() === 5);
await page.screenshot({ path: path.join(HERE, 'shots/drawpad-phone.png') });
ok('no errors on the page (phone)', errs.length === 0, errs.join(' | '));
await ctx.close();

// ---- with a mouse
const p2 = await browser.newPage({ viewport: { width: 1200, height: 900 } }); const errs2 = [];
p2.on('pageerror', (e) => errs2.push(String(e)));
await p2.goto(U); await p2.waitForFunction(() => out.length === 1); await p2.evaluate(() => document.querySelector('#drawpad [data-act=clear]').click());
ok('on a computer Piskel is there too, open', await p2.evaluate(() => document.getElementById('pk-more').open) && await p2.isVisible('#fromPiskel'));
const box = await p2.locator(".dp-view canvas").boundingBox();
await p2.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5); await p2.mouse.down();
await p2.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 10 }); await p2.mouse.up();
ok('on a computer: hovering the clear link makes the Clear button flash orange',
  await (async () => { await p2.hover('a.padclear'); const on = await p2.evaluate(() => document.querySelector('#drawpad [data-act=clear]').classList.contains('flash'));
    await p2.mouse.move(5, 5); const off = await p2.evaluate(() => !document.querySelector('#drawpad [data-act=clear]').classList.contains('flash')); return on && off; })());
ok('a mouse draws too', await p2.evaluate(() => out.length === 1 && (() => { let n = 0; for (const v of out[0]) for (let k = v; k; k &= k - 1) n++; return n; })() > 60));
await p2.screenshot({ path: path.join(HERE, 'shots/drawpad-desktop.png') });
ok('no errors on the page (computer)', errs2.length === 0, errs2.join(' | '));
await browser.close(); server.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
