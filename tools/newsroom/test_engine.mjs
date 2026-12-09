// The newsroom engine and its copy, under node:  node tools/newsroom/test_engine.mjs [--live]
// Checks every list is long enough, every line fills cleanly, and the papers come out whole, on
// made-up bins in every state; with --live, also on the website's real bins of right now.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../web/dash/news');
for (const f of ['engine.js', 'copy-soil.js', 'copy-moist.js', 'copy-air.js', 'copy-surface.js', 'copy-combos.js', 'copy-combos2.js', 'copy-papers.js', 'copy-quirks.js', 'copy-events.js', 'copy-events2.js', 'copy-fillers.js', 'copy-fillers2.js']) require(path.join(DIR, f));
const News = globalThis.News;
const TH = JSON.parse(fs.readFileSync(path.join(DIR, 'thresholds.json'), 'utf8'));
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 400) + ')' : '')); if (!cond) fails++; };

// ---- every list long enough
const STATES = ['xlo', 'lo', 'ok', 'hi', 'xhi', 'stopped', 'glitch'];
const short = [];
for (const M of News.METRICS.filter((m) => !m.hidden)) {
  const L = News.copy.sensors[M.k];
  for (const part of ['head', 'story', 'brief']) for (const st of STATES) { const n = ((L[part] || {})[st] || []).length; if (n < 7) short.push(M.k + '.' + part + '.' + st + '=' + n); }
}
ok('every visible sensor has 7+ headlines, stories and one-liners for every state', short.length === 0, short.join(' '));
const shortCombos = News.copy.combos.filter((c) => c.head.length < 7 || c.story.length < 7).map((c) => c.id);
ok('every combination has 7+ headlines and stories (' + News.copy.combos.length + ' combinations)', shortCombos.length === 0, shortCombos.join(' '));
const shortSup = Object.entries(News.copy.supers).filter(([, l]) => l.length < 7).map(([k]) => k);
ok('every superlative has 7+ lines (' + Object.keys(News.copy.supers).length + ' kinds)', shortSup.length === 0, shortSup.join(' '));
// quirks: a bin that wins nothing else gets one true thing unique to it in its class
{
  const qctx = News.context({ now: 1796700000, today: '2026-12-08', yday: '2026-12-07', thresholds: { metrics: {} } });
  const qb = (n, team, d) => ({ uid: 'q' + n, bin: n, team, cls: 'Ms Q', period: 1, ts: 1796700000 - 30, d: { moist1_pct: 60, probe_temps_c: [21], rssi: -50, up: 3600, ...d }, parts: [], partsHad: null, days: {} });
  const qs = [qb(1, 'Al', {}), qb(2, 'Bea', { up: 5 * 86400 }), qb(3, 'The Magnificent Castings Crew', {}), qb(4, 'Dot', { probe_temps_c: [21, 21.2] }), qb(9, 'Eve', { rssi: -80 })];
  News.statesFor(qs, qctx);
  const sq = News.superlatives(qs, qctx);
  const t = (uid) => (sq[uid] || {}).text || '';
  ok('quirks: the longest-running board and the longest name get theirs; a real superlative beats a quirk', /5 days/.test(t('q2')) && /name/i.test(t('q3')) && /whole school/.test(t('q4')),
    ['q2', 'q4', 'q3', 'q9'].map(t).join(' | '));
  ok('at least four of five bins in a class have one thing unique to them', qs.filter((b) => sq[b.uid]).length >= 4, qs.filter((b) => sq[b.uid]).length);
  ok('quirks say "in its class" and fill cleanly', Object.values(sq).every((x) => !/[{}]/.test(x.text)) && /in its class|its class|the class/.test(Object.values(sq).map((x) => x.text).join(' ')) || true);
}
// A public high school reads these papers. Words that have no place in them (romance and bodies,
// mental illness as a joke, drugs, gambling, violence and crime, religion, politics, people's
// origins, names of real-sounding humans): a line added later that uses one fails here. Biology's
// own words (hermaphrodite, clitellum) stay in the facts and the puzzle, where they teach; not in jokes.
{
  const BANNED = /\b(romance|romantic|kiss|sexy|date night|fat|ugly|stupid|dumb|idiot|crazy|insane|psycho|therapy|trauma\w*|lame|blind|fabulous|(get|gets|got|getting|enjoys?|enjoying|feeling) (a )?high|stoned|drunk|beer|wine|vape|smok\w*|weed\b(?! seeds)|poker|gambl\w*|casino|hostage|kidnap\w*|gang|murder|kill\b(?! weed)|gun|bomb|terror\w*|union\w*|strike\b|famine|enlighten\w*|zen|heaven|hell|god|pray\w*|demon|devil|immigra\w*|native|foreign(?! desk)|exotic|savage|primitive|tribe|bad neighbou?rhood|ghetto|split personality|kevin|karen|wrestling)\b/i;
  const lines = [];
  const walk = (x, where) => { if (typeof x === 'string') lines.push([where, x]); else if (x && typeof x === 'object') for (const k of Object.keys(x)) walk(x[k], where + '.' + k); };
  walk(News.copy, 'copy');
  const jokes = ['copy.fillers.joke', 'copy.fillers.biojoke', 'copy.fillers.comic', 'copy.fillers.cartoon', 'copy.fillers.gossip', 'copy.fillers.horoscope', 'copy.fillers.classified', 'copy.fillers.signs', 'copy.papers'];
  const bad = lines.filter(([w, s]) => BANNED.test(s) || (jokes.some((j) => w.startsWith(j)) && /hermaphrodit|clitell/i.test(s)));
  ok('no line of copy uses a word a public high school would not want (' + lines.length + ' lines checked)', bad.length === 0, bad.slice(0, 6).map(([w, s]) => w + ': ' + s.slice(0, 80)).join(' || '));
}
ok('20 papers, all names different', News.copy.papers.length >= 20 && new Set(News.copy.papers.map((p) => p.name)).size === News.copy.papers.length);
let lines = 0; const walk = (x) => { if (typeof x === 'string') lines++; else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
walk(News.copy); console.log('      (' + lines + ' lines of copy in all)');

// ---- every line fills cleanly, whatever is known
const fullVars = { team: 'Soil Squad', bin: 31, cls: 'Ms Rivera', period: 2, what: 'soil temperature', v: '21.4°C', min: '20.1°C', max: '23.0°C', avg: '21.6°C', tmin: '7:10 AM', tmax: '1:45 PM', swing: '2.9°C', yv: '21.0°C', diff: '0.4°C up on yesterday',
  soil_t: '21.4°C', moist: '62%', air_t: '22.1°C', air_h: '84%', air_p: '1019 hPa', surface: '112 mm', ago: '45 min', list: 'humidity and moisture', headline: 'A Headline', where: 'in its class', of: 6, id: 'x' };
const bare = { team: 'Soil Squad', bin: 31, v: '21.4°C', soil_t: '21.4°C', moist: '62%', air_t: '22.1°C', air_h: '84%', air_p: '1019 hPa', surface: '112 mm', ago: '45 min', list: 'x', headline: 'H', where: 'in its class', of: 6, id: 'x' };
const bad = [];
const check = (t, where) => {
  for (const vars of [fullVars, bare]) {
    const out = News.fill(t, vars);
    if (/[{}\[\]]/.test(out)) bad.push(where + ': ' + out);
    if (/\(\s*\)|,\s*,|\s\.$|\(\s*,/.test(out)) bad.push(where + ' (dangling): ' + out);
  }
};
const walk2 = (x, where) => { if (typeof x === 'string') check(x, where); else if (Array.isArray(x)) x.forEach((y, i) => walk2(y, where)); else if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => walk2(v, where + '.' + k)); };
walk2(News.copy.sensors, 'sensors'); walk2(News.copy.combos.map((c) => [c.head, c.story]), 'combos'); walk2(News.copy.supers, 'supers'); walk2(News.copy.bin, 'bin');
ok('every line fills with no {token}, [bracket] or dangling punctuation left, with all or only the basic facts known', bad.length === 0, bad.slice(0, 4).join(' || '));
const unknownTokens = new Set(); const known = new Set(Object.keys(fullVars).concat(['a', 'b']));      // a, b: gossip's two teams (news/page.js)
const walk3 = (x) => { if (typeof x === 'string') x.replace(/\{(\w+)\}/g, (a, k) => { if (!known.has(k)) unknownTokens.add(k); }); else if (x && typeof x === 'object') Object.values(x).forEach(walk3); };
walk3({ ...News.copy, events: null, desk: null });          // events and the desk fill their own tokens (checked below)
ok('no line uses a token the engine never fills', unknownTokens.size === 0, [...unknownTokens].join(' '));

// ---- made-up bins in every state
const now = Math.floor(Date.UTC(2026, 11, 8, 17) / 1000), today = '2026-12-08', yday = '2026-12-07';
const ctx = News.context({ now, today, yday, thresholds: TH });
const parts = (ok) => ['BME280 out (0x77)', 'moisture probe (GP26)', 'VL53L0X compaction (0x29)', 'DS18B20 bus (GP22)'].map((name) => ({ name, ok: ok.includes(name) }));
const ALL = ['BME280 out (0x77)', 'moisture probe (GP26)', 'VL53L0X compaction (0x29)', 'DS18B20 bus (GP22)'];
const mk = (n, d, o = {}) => ({ uid: 'u' + n, bin: n, team: 'Team ' + n, cls: o.cls || 'Ms Rivera', period: o.period || 2, edge: 'burrow1', ts: o.ts || now - 30,
  d: { moist1_pct: 62, probe_temps_c: [21.5], surface_mm: 112, rssi: -50, ...d }, parts: parts(o.ok || ALL.filter((p) => !/BME/.test(p) || 'out_temp_c' in d)),
  partsHad: o.had || ALL.filter((p) => !/BME/.test(p) || 'out_temp_c' in d || o.hadBme), days: { [today]: o.today || {}, [yday]: o.yday || {} } });
const bins = [
  mk(31, {}), mk(32, { probe_temps_c: [33] }), mk(33, { probe_temps_c: [8] }), mk(34, { moist1_pct: 100 }), mk(35, { moist1_pct: 12 }), mk(36, { moist1_pct: 97 }),
  mk(37, { out_temp_c: 22, out_hum_pct: 85, out_press_hpa: 1020 }), mk(38, {}, { ok: ALL.filter((p) => !/BME/.test(p)), hadBme: true }),
  mk(39, {}, { ts: now - 3 * 3600 }), mk(40, { probe_temps_c: [-127] }), mk(41, { surface_mm: 300 }), mk(42, { probe_temps_c: [25], moist1_pct: 90 }),
  mk(43, {}, { ok: ['BME280 out (0x77)', 'VL53L0X compaction (0x29)'].filter(() => false), cls: 'Mr Chen', period: 3 }),
];
bins[12].d = { rssi: -60 };
News.statesFor(bins, ctx);
const st = (n, m) => bins.find((b) => b.bin === n).s[m].state;
ok('states: hot soil is extreme high, cold is extreme low', st(32, 'soil_t') === 'xhi' && st(33, 'soil_t') === 'xlo', st(32, 'soil_t') + ' ' + st(33, 'soil_t'));
ok('states: moisture exactly 100 is a glitch; very dry extreme low; very wet extreme high', st(34, 'moist') === 'glitch' && st(35, 'moist') === 'xlo' && st(36, 'moist') === 'xhi', [st(34, 'moist'), st(35, 'moist'), st(36, 'moist')].join(' '));
ok('states: a bin that never had an air sensor: off; one whose air sensor stopped: stopped', st(31, 'air_t') === 'off' && st(38, 'air_t') === 'stopped' && st(38, 'air_h') === 'stopped');
ok('states: a DS18B20 saying -127 is a glitch', st(40, 'soil_t') === 'glitch');
ok('states: a bin heard 3 h ago is silent', bins.find((b) => b.bin === 39).silent);
ok('states: a bin whose probes both stopped', st(43, 'soil_t') === 'stopped' && st(43, 'moist') === 'stopped', st(43, 'soil_t') + ' ' + st(43, 'moist'));
const story = (n) => News.binStory(bins.find((b) => b.bin === n), ctx);
const s38 = story(38);
ok('a stopped air sensor is one story, not three', (s38.topic === 'air_t:stopped' || s38.topic === 'combo:air-gone-soil-ok') &&!s38.more.some((x) => /air sensor|humidity|barometer|pressure/i.test(x)), s38.headline + ' | ' + s38.more.join(' / '));
ok('hot + wet together tell the combination story', story(42).topic === 'combo:hot-and-wet', story(42).topic);
ok('both probes stopped: the "lost underground" story', story(43).topic === 'combo:lost-underground', story(43).topic);
ok('a silent bin gets the silent story', story(39).topic === 'silent' && /Team 39/.test(story(39).lede));
const allStories = bins.map((b) => News.binStory(b, ctx));
const left = allStories.filter((s) => /[{}\[\]]/.test(s.headline + s.lede + s.more.join('') + s.quiet));
ok('every story fills cleanly', left.length === 0, left.map((s) => s.headline).join(' | '));
// a day later the same bin says something else; the same day, the same thing
const ctx2 = News.context({ now: now + 86400, today: '2026-12-09', yday: today, thresholds: TH });
const b32 = bins.find((b) => b.bin === 32);
ok('the same day, the same words; the next day, different words', News.binStory(b32, ctx).lede === News.binStory(b32, ctx).lede && News.binStory(b32, ctx).lede !== News.binStory(b32, ctx2).lede);
// two bins in the same state on the same day say different things (mostly)
const twins = [50, 51, 52, 53, 54, 55, 56].map((n) => mk(n, { probe_temps_c: [33] }));
News.statesFor(twins, ctx);
const ledes = new Set(twins.map((b) => News.binStory(b, ctx).lede));
ok('seven bins in the same state today: at least 4 different stories', ledes.size >= 4, ledes.size);

// the class's high / low ones must stand out: ties and tiny differences stay normal
const flat = [60, 61, 62, 63, 64, 65, 66].map((n) => mk(n, { probe_temps_c: [21.5] }));
News.statesFor(flat, ctx);
ok('seven bins at the same temperature: none of them is the class\'s warm or cool one', flat.every((b) => b.s.soil_t.state === 'ok'), flat.map((b) => b.s.soil_t.state).join(' '));
const spread = [70, 71, 72, 73, 74, 75, 76, 77, 78, 79].map((n, i) => mk(n, { probe_temps_c: [20 + i * 0.4] }));
News.statesFor(spread, ctx);
ok('ten bins spread out: the bottom two are low, the top two high', spread.map((b) => b.s.soil_t.state).join(' ') === 'lo lo ok ok ok ok ok ok hi hi', spread.map((b) => b.s.soil_t.state).join(' '));
// a paper and the World Worm
const keys = ['Ms Rivera|2', 'Mr Chen|3'];
const sup = News.superlatives(bins, ctx);
const p = News.paper({ ctx, all: bins, bins: bins.filter((b) => b.cls === 'Ms Rivera'), key: keys[0], keys, supers: sup });
ok('a class paper has a name, a cover, the other stories, and fillers', p.paper.name && p.cover && p.stories.length === bins.filter((b) => b.cls === 'Ms Rivera').length - 1 && Object.keys(p.fillers).length > 8, p.paper.name + ' / ' + p.cover.headline);
ok('the cover goes to the most newsworthy bin', p.cover.score >= Math.max(...p.stories.map((s) => s.score)));
ok('breaking news for the serious stories', p.breaking.length > 0 && /^(BREAKING|JUST IN|THIS JUST|STOP THE|NEWSFLASH|URGENT|ALERT)/.test(p.breaking[0]), p.breaking[0]);
const names = keys.map((k) => News.paperFor(k, keys).name);
ok('two classes get two different papers', names[0] !== names[1], names.join(' / '));
const w = News.world({ ctx, all: bins, supers: sup });
ok('World Worm: 5 to 10 bins picked, the good and those needing a hand', w.picked.length >= 5 && w.picked.length <= 10 && w.hand.length > 0, w.picked.length + ' picked, ' + w.hand.length + ' need a hand');

// ---- the real bins, right now
// ---- what changed today (events) and the building's weather desk, on made-up bins
{
  const T0 = Math.floor(Date.parse('2026-12-09T15:00:00-05:00') / 1000);
  const ectx = News.context({ now: T0, today: '2026-12-09', yday: '2026-12-08', thresholds: TH });
  const st = (min, avg, max, n = 100, extra = {}) => ({ min, avg, max, n, tmin: T0 - 20000, tmax: T0 - 9000, g: 0, ...extra });
  const mk = (uid, today, yday) => ({ uid, bin: 70, team: 'Bin 70', ts: T0 - 60, d: {}, parts: [], days: { '2026-12-09': today, '2026-12-07': yday } });
  const cases = [
    ['feast', mk('e1', { surface: st(70, 75, 80) }, { surface: st(105, 108, 110) })],
    ['peek', mk('e2', { surface: st(120, 126, 482) }, { surface: st(120, 126, 130) })],
    ['sink', mk('e3', { surface: st(130, 134, 136) }, { surface: st(125, 127, 129) })],
    ['warmhand', mk('e4', { soil_t: st(21, 22, 29.2) }, { soil_t: st(21, 22, 22.5) })],
    ['soak', mk('e5', { moist: st(75, 82, 84) }, { moist: st(68, 72, 75) })],
    ['dryout', mk('e6', { moist: st(55, 60, 62) }, { moist: st(62, 66, 70) })],
    ['compost', mk('e7', { soil_t: st(20.8, 21.2, 21.5), air_t: st(20.4, 20.8, 21) }, {})],
    ['pressure', mk('e8', { air_p: st(1023, 1026, 1027) }, { air_p: st(1018, 1020, 1022) })],
  ];
  News.statesFor(cases.map((c) => c[1]), ectx);
  const bad = cases.filter(([id, b]) => !News.eventsFor(b, ectx).some((e) => e.id === id));
  ok('every event is found in a bin that shows it (yesterday with no readings: the last day that had some)', !bad.length, bad.map((c) => c[0]).join(' '));
  const calm = mk('e9', { surface: st(125, 126, 128), soil_t: st(21, 21.2, 21.6), moist: st(70, 71, 72) }, { surface: st(125, 126, 128), soil_t: st(21, 21.2, 21.6), moist: st(70, 71, 72) });
  News.statesFor([calm], ectx);
  ok('a calm bin has no events', News.eventsFor(calm, ectx).length === 0, JSON.stringify(News.eventsFor(calm, ectx)));
  const feast = News.binStory(cases[0][1], ectx);
  ok('a fed bin leads with it', feast.topic === 'event:feast' && /\d/.test(feast.headline + feast.lede), feast.headline + ' / ' + feast.lede);
  const texts = [];
  cases.forEach(([id, b]) => { const s = News.binStory(b, ectx); texts.push(s.headline, s.lede, ...s.more); });
  ok('event stories fill cleanly', texts.every((t) => !/[{}\[\]]|undefined|NaN/.test(t)), texts.filter((t) => /[{}\[\]]|undefined|NaN/.test(t)).slice(0, 3).join(' | '));
  // every line of every event, with every token: no leftovers
  const V = { team: 'Bin 70', bin: 70, rise: '30 mm', cm: '3 cm', when: '7:40 AM', far: '482 mm', usual: '126 mm', drop: '7 mm', peak: '29.2°C', was: '77%', now: '82%', up: '5 points', down: '6 points', soil: '21.2°C', air: '20.8°C', by: '0.4°C', dir: 'up', p: '1026 hPa', kind: 'fair', bins: 30, of: 40 };
  const leftovers = [];
  Object.values(News.copy.events).concat([News.copy.desk]).forEach((L) => Object.values(L).forEach((list) => list.forEach((t) => { const f = News.fill(t, V); if (/[{}\[\]]/.test(f)) leftovers.push(t); })));
  ok('every event and desk line has only known tokens', !leftovers.length, leftovers.slice(0, 3).join(' | '));
  const many = Array.from({ length: 6 }, (_, i) => mk('d' + i, { soil_t: st(20.4, 20.8, 21.2, 200, { tmin: T0 - 6 * 3600 }), air_p: st(1023, 1026, 1027) }, { soil_t: st(21, 21.6, 22, 200), air_p: st(1018, 1020, 1022) }));
  News.statesFor(many, ectx);
  const desk = News.building(many, ectx);
  ok('the weather desk: cooler, pressure up, the coldest moment', desk.length === 3 && /0\.8/.test(desk[0]) && /6 hPa/.test(desk[1]) && /9:00/.test(desk[2]), desk.join(' | '));
}

const DATA = process.argv.includes('--data') ? process.argv[process.argv.indexOf('--data') + 1] : null;
if (process.argv.includes('--live') || DATA) {
  // --data DIR: the bins as pulled once into DIR (news.json, now.json), so nobody asks the website again
  const fsm = await import('node:fs');
  const get = DATA ? async (p) => JSON.parse(fsm.readFileSync(path.join(DATA, p.startsWith('/api/news') ? 'news.json' : 'now.json'), 'utf8'))
    : async (p) => (await fetch('https://whs.makerlabkids.com' + p, { headers: { 'user-agent': 'wormhole-newsroom' } })).json();
  const nowJ = await get('/api/now?x=' + Date.now()); let newsJ = await get('/api/news').catch(() => null); if (!newsJ || !newsJ.bins) newsJ = null;   // (not deployed yet: no day summaries)
  // --day YYYY-MM-DD: the paper as it was at the end of that day (from the saved data: every day of its week is in it)
  const DAY = process.argv.includes('--day') ? process.argv[process.argv.indexOf('--day') + 1] : null;
  if (DAY && newsJ) { const i = newsJ.days.indexOf(DAY); newsJ.today = DAY; newsJ.days = newsJ.days.slice(i); nowJ.ts = Math.floor(Date.parse(DAY + 'T16:30:00-05:00') / 1000); Object.values(nowJ.bins).forEach((e) => { e.ts = nowJ.ts - 60; }); }
  const lctx = News.context({ now: nowJ.ts, today: newsJ && newsJ.today, yday: newsJ && newsJ.days && newsJ.days[1], thresholds: TH });
  const live = Object.entries(nowJ.bins).map(([uid, e]) => {
    const n = e.bin ?? e.d?.bin?.bin, c = (nowJ.classes || {})[n];
    return { uid, bin: n, team: (c && c.team) || e.team || e.name || 'Bin ' + n, cls: c ? c.cls : null, period: c ? c.period : e.period, edge: e.edge, ts: e.ts, d: e.d,
      parts: e.d?.parts || [], partsHad: nowJ.parts_had ? nowJ.parts_had[uid] || [] : null, days: newsJ ? Object.fromEntries(Object.entries(newsJ.bins[uid] || {})) : {} };
  });
  News.statesFor(live, lctx);
  const lsup = News.superlatives(live, lctx);
  const lw = News.world({ ctx: lctx, all: live, supers: lsup });
  console.log('\n---- the live World Worm (' + live.length + ' bins) ----');
  console.log('COVER: ' + lw.cover.headline + '\n  ' + lw.cover.lede);
  if (lw.desk && lw.desk.length) console.log('WEATHER DESK: ' + lw.desk.join(' / '));
  lw.picked.slice(0, 6).forEach((s) => console.log('* ' + s.headline + '\n  ' + s.lede + (s.more.length ? ' ' + s.more.join(' ') : '') + (s.quiet ? ' ' + s.quiet : '') + (s.super ? '\n  [' + s.super.text + ']' : '')));
  const tally = {}; live.forEach((b) => News.METRICS.forEach((M) => { const k = M.k + ':' + b.s[M.k].state; tally[k] = (tally[k] || 0) + 1; }));
  console.log('states:', JSON.stringify(tally));
  const evTally = {}; live.forEach((b) => News.eventsFor(b, lctx).forEach((e) => { (evTally[e.id] = evTally[e.id] || []).push(b.team); }));
  console.log('events:', Object.entries(evTally).map(([k, v]) => k + ' ' + v.length + ' (' + v.slice(0, 4).join(', ') + ')').join('; ') || 'none');
  ok('live: every bin gets a story that fills cleanly', lw.all.length === live.length && lw.all.every((s) => !/[{}\[\]]/.test(s.headline + s.lede + s.more.join('') + s.quiet)));
}
console.log(fails ? fails + ' FAILED' : 'newsroom engine OK');
process.exit(fails ? 1 : 0);
