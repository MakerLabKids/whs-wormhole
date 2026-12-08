// The newspapers, in a real browser against a mock of the website:  cd tools/e2e && node news-e2e.mjs
// Which paper opens for whom, the class papers and their looks, the World Worm, a story's whole
// report, the Friday edition, printing, the page counter, and the paper remembered for next time.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DASH = path.resolve(import.meta.dirname, '../../web/dash');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const FRIDAY = Date.UTC(2026, 11, 11, 17, 0, 0);      // Friday 11 December 2026, noon in New York
const STARTED = Date.now();
const T = () => Math.floor((FRIDAY + (Date.now() - STARTED)) / 1000);     // the mock lives on the browser's (fake) Friday
const IN = 'BME280 out (0x77)', DS = 'DS18B20 bus (GP22)', VL = 'VL53L0X compaction (0x29)', MO = 'moisture probe (GP26)';
const parts = (ok) => [IN, MO, VL, DS].map((name) => ({ name, ok: ok.includes(name) }));
let role = null;
const hits = [];
const days = ['2026-12-11', '2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05'];
const bin = (n, d, ok, age = 30) => ({ ts: T() - age, clk: 'ntp', edge: 'burrow1', room: 1, bin: n, team: 'Bin ' + n, d: { moist1_pct: 65, probe_temps_c: [21.5], surface_mm: 110, rssi: -50, parts: parts(ok || [MO, VL, DS]), bin: { bin: n }, ...d } });
const bins = {
  u31: bin(31, {}), u32: bin(32, { probe_temps_c: [33] }), u33: bin(33, { moist1_pct: 100 }), u34: bin(34, { moist1_pct: 12 }),
  u35: bin(35, { out_temp_c: 22, out_hum_pct: 85, out_press_hpa: 1020 }, [IN, MO, VL, DS]), u36: bin(36, {}, [MO, VL, DS]),
  u40: bin(40, { probe_temps_c: [19] }), u41: bin(41, { surface_mm: 140 }), u42: bin(42, {}, [MO, VL, DS], 3 * 3600),
  u50: bin(50, {}), u51: bin(51, { moist1_pct: 90 }),
};
const classes = (anon) => {
  const c = (team, period, group, cls) => ({ team, period, group, cls: anon ? cls[1] : cls[0] });
  return { 31: c('Soil Squad', 2, 1, ['Ms Rivera', 'Class B']), 32: c('Dirt Nerds', 2, 2, ['Ms Rivera', 'Class B']), 33: c('Wrigglers', 2, 3, ['Ms Rivera', 'Class B']),
    34: c('Humus Heroes', 2, 4, ['Ms Rivera', 'Class B']), 35: c('Castings Crew', 2, 5, ['Ms Rivera', 'Class B']), 36: c('Gizzard Gang', 2, 6, ['Ms Rivera', 'Class B']),
    40: c('Tunnel Vision', 3, 1, ['Mr Chen', 'Class A']), 41: c('The Burrowers', 3, 2, ['Mr Chen', 'Class A']), 42: c('Night Crawlers', 3, 3, ['Mr Chen', 'Class A']) };
};
const digest = () => {
  const b = {};
  for (const [uid, e] of Object.entries(bins)) {
    b[uid] = {};
    days.forEach((day, i) => { b[uid][day] = { soil_t: { min: 20, avg: 21 + (Number(e.bin) % 5) * 0.4 - i * 0.1, max: 23, n: 200, tmin: T() - 30000, tmax: T() - 9000, g: 0 }, moist: { min: 55, avg: 60 + (Number(e.bin) % 4) * 5, max: 70, n: 200, g: 0 },
      surface: { min: 100, avg: 100 + i * 6, max: 140, n: 200, g: 0 } }; });
  }
  return { ok: true, tz: 'America/New_York', today: days[0], days, bins: b };
};
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  const json = (o, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/api/me') {
    if (role === 'team') return json({ ok: true, role: 'team', team: { id: 9, name: 'Tunnel Vision', bin: 40, period: 3 }, first_name: 'Ada' });
    if (role === 'teacher') return json({ ok: true, role: 'teacher', team: { id: 2, name: 'Ms Rivera' }, first_name: 'Ms Rivera' });
    return json({ ok: false }, 401);
  }
  if (u.pathname === '/api/now') return json({ ts: T(), edges: {}, stats: null, bins, classes: classes(!role), parts_had: Object.fromEntries(Object.keys(bins).map((k) => [k, k === 'u36' ? [IN, MO, VL, DS] : [MO, VL, DS].concat(k === 'u35' ? [IN] : [])])) });
  if (u.pathname === '/api/news') return json(digest());
  if (u.pathname === '/api/news/art') return json({ ok: true, files: u.searchParams.get('uid') === 'u31' ? [{ name: 'worm', data: Buffer.concat([Buffer.from('P4\n8 8\n'), Buffer.from([0x18, 0x3c, 0x7e, 0xff, 0xff, 0x7e, 0x3c, 0x18])]).toString('base64') }] : [] });
  if (u.pathname === '/api/filters') return json({ ok: true, filters: [] });
  if (u.pathname === '/api/hit') { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { hits.push(JSON.parse(b)); json({ ok: true }); }); return; }
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/live')) return json({}, 404);
  let f = path.join(DASH, u.pathname);
  if (!f.startsWith(DASH) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DASH, 'index.html');
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const W = 'http://127.0.0.1:' + srv.address().port;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };

const browser = await chromium.launch();
const errs = [];
async function open(where, ctxOpts) {
  const ctx = ctxOpts || await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => { errs.push('browser box: ' + d.message()); d.dismiss(); });
  await page.clock.install({ time: FRIDAY }); await page.clock.resume();
  await page.goto(W + where); await page.waitForSelector('.np-mast', { timeout: 15000 }); await page.waitForTimeout(400);
  return page;
}
const title = (p) => p.textContent('.np-title h1');

// ---- a visitor who is not signed in: the World Worm
let page = await open('/news');
ok('signed out, first visit: the World Worm', /World Worm/.test(await title(page)), await title(page));
ok('it has a cover with a picture and a byline', (await page.$('.np-cover .np-art svg')) !== null && /^By /.test(await page.textContent('.np-cover .np-byline')));
const sections = await page.$$eval('.np-section', (s) => s.map((x) => x.textContent));
ok('the best, those needing a hand, and around the classes', sections.length >= 2 && sections.some((s) => /Classes/.test(s)), sections.join(' | '));
ok('needs a hand: worms have none', /Hand|Hands|Handless|Help/.test(sections.join(' ')), sections.join(' | '));
const round = await page.$$eval('.np-round li', (l) => l.map((x) => x.textContent));
ok('around the classes: one headline per class (teacher names hidden: Class A / B)', round.length === 2 && round.every((r) => /Class [AB], period/.test(r)), round.join(' | '));
ok('breaking news for the bin whose sensor went wrong or went quiet', /BREAKING|JUST IN|NEWSFLASH|URGENT|ALERT|STOP THE PRESSES|THIS JUST/.test(await page.textContent('.np-breaking').catch(() => '')));
ok('Friday: the Friday edition with the week in review', (await page.$('.np-friday')) !== null && /Week in Review/.test(await page.textContent('.np-week')) && /Warmest week/.test(await page.textContent('.np-week')));
const side = await page.$$eval('.np-side h4', (h) => h.map((x) => x.textContent));
ok('the fillers: facts, Wormoscopes, classifieds, letters, corrections and more', ['Did You Know?', 'Wormoscopes', 'Classifieds', 'Letters to the Editor', 'Corrections'].every((t) => side.includes(t)), side.join(' | '));
await page.waitForTimeout(500);
ok('the page was counted (the World Worm), by page and paper only', hits.some((h) => h.path === '/news' && h.key === 'world') && hits.every((h) => Object.keys(h).every((k) => k === 'path' || k === 'key')), JSON.stringify(hits));

// ---- pick a class paper
await page.selectOption('#np-pick', 'Class B|2');
await page.waitForFunction(() => location.pathname === '/news/c/Class%20B%7C2'); await page.waitForTimeout(400);
const nameB = await title(page), themeB = await page.$eval('.np', (e) => e.className);
ok('a class\'s own paper, its own name and look', !/World/.test(nameB) && /theme-/.test(themeB), nameB + ' / ' + themeB);
const storiesB = await page.$$eval('.np-story', (s) => s.map((x) => x.dataset.uid).sort());
ok('every bin of the class has a story', storiesB.join(' ') === 'u31 u32 u33 u34 u35 u36', storiesB.join(' '));
const cover = await page.$eval('.np-cover', (e) => e.dataset.uid);
ok('the cover is the most newsworthy (a stopped air sensor, an impossible probe, or an extreme)', ['u32', 'u33', 'u34', 'u36'].includes(cover), cover);
const text = await page.$$eval('.np-main .np-head, .np-main .np-lede, .np-main .np-super, .np-side p', (els) => els.map((e) => e.textContent).join(' '));   // the words, not the pictures' own styling
ok('no story says a placeholder or "undefined"', !/[{}]|undefined|NaN/.test(text));
ok('a superlative on a story', (await page.$$('.np-super')).length > 0);
await page.selectOption('#np-pick', 'Class A|3');
await page.waitForFunction(() => /Class%20A/.test(location.pathname)); await page.waitForTimeout(300);
const nameA = await title(page);
ok('the other class: a different paper', nameA !== nameB && !/World/.test(nameA), nameA + ' / ' + nameB);
ok('a silent bin is a story too', /Night Crawlers/.test(await page.textContent('.np-main')));
ok('only the bin that went quiet is silent', (await page.$$eval('.np-story', (s) => s.filter((x) => /Silent|Quiet|Off the Air|Missing Bin|Search Party|Not Answering|Where in the World/.test(x.querySelector('.np-head').textContent)).map((x) => x.dataset.uid))).join(' ') === 'u42', await page.$$eval('.np-story .np-head', (h) => h.map((x) => x.textContent).join(' | ')));
ok('both counted', hits.some((h) => h.key === 'Class B|2') && hits.some((h) => h.key === 'Class A|3'));

// ---- picture styles and the comics
{
  const styleOf = (p) => p.$eval('.np-cover .np-art svg', (s) => (s.getAttribute('class') || '').replace('newsart', '').trim()).catch(() => 'feature');
  const funStyle = (p) => p.$eval('.np-funnies .np-art svg', (s) => (s.getAttribute('class') || '').replace('newsart', '').trim());
  const styles = new Set();
  for (const k of ['world', 'Class B|2', 'Class A|3', 'unclaimed']) {
    await page.selectOption('#np-pick', k); await page.waitForTimeout(350);
    styles.add(await styleOf(page)); styles.add(await funStyle(page));
    const fun = await page.$('.np-funnies');
    ok('"' + k + '": a Funnies section with a cartoon, biology jokes and a Wormy & Gizzard strip with pictures', fun !== null && (await page.$$('.np-funnies .np-jokes p')).length === 3 &&
      (await page.$$('.np-funnies .np-panel svg')).length === 3 && (await page.$('.np-funnies .np-cartoon figcaption')) !== null);
    ok('"' + k + '": its comics drawn in its second style, not its first', (await funStyle(page)) !== (await styleOf(page)), (await styleOf(page)) + ' / ' + (await funStyle(page)));
  }
  ok('the papers between them use several picture styles', styles.size >= 3, [...styles].join(' '));
  await page.selectOption('#np-pick', 'Class A|3'); await page.waitForTimeout(300);
}

// ---- a story's whole report
await page.click('.np-story[data-uid="u41"]');
await page.waitForFunction(() => location.pathname === '/news/bin/u41'); await page.waitForSelector('.np-sensor');
const secs = await page.$$eval('.np-sensor h3', (h) => h.map((x) => x.textContent));
ok('a story opens the bin\'s whole report: sensor by sensor (never the ones it does not have)', secs.length >= 3 && !secs.some((s) => /air/i.test(s)), secs.join(' | '));
ok('with a week of history for each', (await page.$$('.np-sensor .np-spark')).length >= 2);
ok('and what to investigate', /Investigate/i.test(await page.textContent('.np-side')));
{
  const side = await page.textContent('.np-side');
  ok('and the bin\'s week: its record days, none that were the same every day', /The Week at The Burrowers/.test(side) && /Fullest day: \w+day/.test(side) && !/Wettest day|Driest day/.test(side), side);
}
ok('and a way back to its paper, and to its readings', (await page.$('a[href="/news/c/Class%20A%7C3"]')) !== null && (await page.$('a[href="/bin/u41"]')) !== null);
await page.goto(W + '/news/bin/u31'); await page.waitForSelector('.np-showgrid canvas', { timeout: 5000 });
ok('a bin with screen drawings shows them as Art From the Bin', (await page.$$('.np-showgrid canvas')).length === 1 && (await page.$eval('#np-shows', (e) => !e.hidden)));
await page.goBack(); await page.waitForTimeout(300);

// ---- print
await page.goto(W + '/news/c/Class%20B%7C2'); await page.waitForSelector('.np-cover');
await page.emulateMedia({ media: 'print' });
ok('printing shows the paper alone (no top bar, no picker)', await page.$eval('.top', (e) => getComputedStyle(e).display) === 'none' && await page.$eval('.np-tools', (e) => getComputedStyle(e).display) === 'none');
await page.emulateMedia({ media: 'screen' });
const visitorCtx = page.context();
await page.close();

// ---- the same visitor comes back: the paper they last read
page = await open('/news', visitorCtx);
ok('signed out, coming back: the paper last read', (await title(page)) === nameB, await title(page));
await page.close();

// ---- a signed-in team: its own class's paper, whatever was read last
role = 'team';
page = await open('/news', visitorCtx);
ok('a signed-in team: its own class (Tunnel Vision, Mr Chen period 3)', /Mr Chen, period 3/.test(await page.textContent('.np-right')), await page.textContent('.np-right'));
await page.close();
role = 'teacher';
page = await open('/news', visitorCtx);
ok('a signed-in teacher: their first period (Ms Rivera period 2)', /Ms Rivera, period 2/.test(await page.textContent('.np-right')), await page.textContent('.np-right'));
const unclaimed = await page.$$eval('#np-pick option', (o) => o.map((x) => x.textContent));
ok('bins in no class have their own paper in the list', unclaimed.some((t) => /Unclaimed Clarion/.test(t)), unclaimed.join(' | '));
await page.selectOption('#np-pick', 'unclaimed'); await page.waitForTimeout(300);
ok('The Unclaimed Clarion: the bins in no class', /Unclaimed Clarion/.test(await title(page)) && (await page.$$eval('.np-story', (s) => s.map((x) => x.dataset.uid).sort().join(' '))) === 'u50 u51');
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/news-unclaimed.png'), fullPage: false });
await page.goto(W + '/news/c/Ms%20Rivera%7C2'); await page.waitForSelector('.np-cover'); await page.waitForTimeout(300);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/news-class.png'), fullPage: true });
await page.goto(W + '/news/world'); await page.waitForSelector('.np-cover'); await page.waitForTimeout(300);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/news-world.png'), fullPage: true });
await page.goto(W + '/news/bin/u36'); await page.waitForSelector('.np-sensor'); await page.waitForTimeout(300);
await page.screenshot({ path: path.resolve(import.meta.dirname, 'shots/news-bin.png'), fullPage: true });
await page.close();

// ---- a feature picture, once one is listed, is used for a top story whose mood it fits
{
  const ctx2 = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  await ctx2.route('**/news/art/features.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [{ file: 'all.png', alt: 'a test feature', moods: ['hot', 'warm', 'happy', 'cool', 'cold', 'missing', 'confused', 'soggy', 'damp', 'thirsty', 'parched', 'stormy', 'sunny', 'hungry', 'full', 'curious', 'steamy', 'panic', 'sleepy', 'win'] }] }) }));
  let asked = false;
  await ctx2.route('**/news/art/features/all.png', (r) => { asked = true; r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }); });
  const p2 = await open('/news/world', ctx2);
  ok('a listed feature picture is the cover\'s picture; the other stories keep the layered pictures', (await p2.$('.np-cover img.np-feature[alt="a test feature"]')) !== null && (await p2.$$('.np-grid .np-art svg')).length > 0);
  await p2.waitForTimeout(300);
  ok('(and the browser fetched it)', asked);
  await p2.close();
}
// ---- with feature pictures in several styles, a paper uses one in its own style
{
  const ALL = ['hot', 'warm', 'happy', 'cool', 'cold', 'missing', 'confused', 'soggy', 'damp', 'thirsty', 'parched', 'stormy', 'sunny', 'hungry', 'full', 'curious', 'steamy', 'panic', 'sleepy', 'win'];
  const ctx3 = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  await ctx3.route('**/news/art/features.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: ['cartoon', 'stick', 'sticker', 'neon', 'cave'].map((s) => ({ file: s + '-x.png', style: s, moods: ALL, alt: s })) }) }));
  await ctx3.route('**/news/art/features/*.png', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
  const p4 = await open('/news/world', ctx3);
  ok('the World Worm (neon) uses the neon feature picture', (await p4.$eval('.np-cover img.np-feature', (i) => i.getAttribute('alt'))) === 'neon');
  const firstClass = await p4.$$eval('#np-pick option', (o) => o.map((x) => x.value).filter((v) => v !== 'world' && v !== 'unclaimed')[0]);
  await p4.selectOption('#np-pick', firstClass); await p4.waitForTimeout(400);
  const seen = await p4.evaluate(() => { const th = (document.querySelector('.np').className.match(/theme-(\w+)/) || [])[1]; const P = (window.News && window.News.copy.papers || []).find((p) => p.theme === th);
    return { th, art: P ? P.art : null, n: window.News ? window.News.copy.papers.length : -1, cls: document.querySelector('.np').className }; });
  const got = await p4.$eval('.np-cover img.np-feature', (i) => i.getAttribute('alt')).catch(() => 'no feature');
  ok('a class paper uses the feature picture in its own style', !!seen.art && got === seen.art[0], JSON.stringify(seen) + ' got ' + got);
  await p4.close();
}

// ---- a phone: one column, nothing wider than the screen
{
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const p3 = await open('/news/world', phone);
  const wide = await p3.evaluate(() => document.documentElement.scrollWidth);
  const culprits = await p3.evaluate(() => {
    const res = [];
    document.querySelectorAll('body *').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.right > 395 && r.width > 0 && !Array.from(e.children).some((c) => c.getBoundingClientRect().right > 395)) {
        res.push(e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + ' right=' + Math.round(r.right));
      }
    });
    const row = document.querySelector('.top .row'), top = document.querySelector('.top');
    return res.slice(0, 8).join(' | ') + ' || row: overflowX=' + getComputedStyle(row).overflowX + ' width=' + Math.round(row.getBoundingClientRect().width) +
      ' top: display=' + getComputedStyle(top).display + ' width=' + Math.round(top.getBoundingClientRect().width) + ' body=' + Math.round(document.body.getBoundingClientRect().width) +
      ' main=' + Math.round(document.querySelector('main').getBoundingClientRect().width) + ' np=' + Math.round(document.querySelector('.np').getBoundingClientRect().width);
  });
  ok('on a phone the paper fits the screen (no sideways scrolling)', wide <= 392, wide + ' ' + culprits);
  ok('on a phone the sidebar goes below the stories', await p3.$eval('.np-body', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length) === 1);
  await p3.screenshot({ path: path.resolve(import.meta.dirname, 'shots/news-phone.png'), fullPage: false });
  await p3.close();
}

// ---- from the wall: the menu and the nav
role = null;
page = await open('/news/world');
await page.click('.nav a[href="/"]'); await page.waitForSelector('#look');
await page.selectOption('#look', 'paper');
await page.waitForFunction(() => location.pathname === '/news');
ok('the wall\'s "newspapers" choice opens them', true);
ok('a "News" link in the top bar', (await page.$('.nav a[href="/news"]')) !== null);

ok('no page errors, never a browser box', errs.length === 0, errs.join(' | '));
await browser.close(); srv.close();
console.log(fails ? fails + ' FAILED' : 'newspapers OK');
process.exit(fails ? 1 : 0);
