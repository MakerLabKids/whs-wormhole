// The newspaper pictures, under node:  node tools/newsroom/test_art.mjs
// One sun at most, none at night, a hot story shows its sun; a page does not repeat a background,
// worm or object while it has another; a comic strip keeps one scene; every thing the copy mentions
// has a drawing; every line of copy makes a picture in every style.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../web/dash/news');
for (const f of ['engine.js', 'copy-soil.js', 'copy-moist.js', 'copy-air.js', 'copy-surface.js', 'copy-combos.js', 'copy-combos2.js', 'copy-papers.js', 'copy-quirks.js', 'copy-events.js', 'copy-events2.js', 'copy-fillers.js', 'copy-fillers2.js', 'art.js']) require(path.join(DIR, f));
const News = globalThis.News, art = News.art;
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  (' + String(info).slice(0, 400) + ')' : '')); if (!cond) fails++; };
const attr = (svg, a) => (svg.match(new RegExp(a + '="([^"]*)"')) || [])[1];
// suns you can see: the background's (unless the style hides it: neon) plus any in front
function suns(svg) {
  const all = (svg.match(/class="sunc"/g) || []).length;
  const i = svg.indexOf('<g class="bg">'), j = svg.indexOf('<g class="fg">');
  const inBg = (svg.slice(i, j).match(/class="sunc"/g) || []).length;
  return all - inBg + (/st-neon/.test(svg) ? 0 : inBg);
}
const MOODS = art.layers.moods, STYLES = art.styles, SUNNY = ['hot', 'warm', 'sunny', 'parched', 'thirsty'];

// ---- the sky
{
  const many = [], noSun = [], night = [];
  for (const mood of MOODS) for (const st of STYLES) for (let i = 0; i < 40; i++) {
    const texts = ['', 'The sun is out and it is sunny', 'A storm at night under the moon', 'Heatwave in the desert'];
    const svg = art(mood, 'seed' + i, { style: st, text: texts[i % 4] });
    const n = suns(svg), bg = attr(svg, 'data-bg');
    if (n > 1) many.push(mood + '/' + st + '/' + bg + ':' + n);
    if (SUNNY.includes(mood) && n !== 1) noSun.push(mood + '/' + st + '/' + bg);
    if ((bg === 'night' || bg === 'space') && n > 0) night.push(mood + '/' + st);
  }
  ok('never two suns in one picture (every mood, style and 40 seeds)', many.length === 0, many.slice(0, 8).join(' '));
  ok('a hot, warm, sunny or dry story always shows its one sun', noSun.length === 0, noSun.slice(0, 8).join(' '));
  ok('no sun at night or in space', night.length === 0, night.slice(0, 8).join(' '));
}
// ---- a page does not repeat itself
{
  const used = art.page(), bgs = [], objs = [];
  for (let i = 0; i < 6; i++) { const s = art('hot', 'story' + i, { used, style: 'cartoon' }); bgs.push(attr(s, 'data-bg')); objs.push(attr(s, 'data-obj')); }
  ok('six hot stories on a page: six different backgrounds', new Set(bgs).size === 6, bgs.join(' '));
  ok('and no object twice while there are others (5 for hot)', new Set(objs).size === 5, objs.join(' '));
  const u2 = art.page(), mixed = [];
  ['hot', 'happy', 'cold', 'soggy', 'hungry', 'missing', 'curious', 'win'].forEach((m, i) => mixed.push(attr(art(m, 's' + i, { used: u2 }), 'data-bg')));
  ok('eight stories of different moods: no background twice', new Set(mixed).size === 8, mixed.join(' '));
  const lone = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => attr(art('happy', 'x' + i), 'data-bg'));
  ok('(without a page memory pictures still vary by their seed)', new Set(lone).size >= 3, lone.join(' '));
}
// ---- the story's things
{
  const used = art.page();
  const s1 = art('thirsty', 'a', { text: 'Spray Bottle Wanted at Wormy Germy. Bring a spray bottle.', used });
  ok('a story that mentions a spray bottle shows one, on its own, no worm', attr(s1, 'data-obj') === 'spray' && attr(s1, 'data-hero') === '1' && !/class="wb"/.test(s1), attr(s1, 'data-obj') + ' hero ' + attr(s1, 'data-hero'));
  const s2 = art('parched', 'b', { text: 'Drought: bedding should feel like a wrung-out sponge.', used });
  ok('the next picture on the page takes a turn with a worm, the sponge beside it', attr(s2, 'data-obj') === 'cactus' || attr(s2, 'data-obj') === 'sponge', attr(s2, 'data-obj'));
  ok('(and that one has a worm)', /class="wb"/.test(s2) && attr(s2, 'data-hero') === '0');
  const s3 = art('hot', 'c', { text: 'Is the bin by the radiator?', used: art.page() });
  ok('a radiator story shows a radiator', attr(s3, 'data-obj') === 'radiator', attr(s3, 'data-obj'));
  const s4 = art('happy', 'd', { text: 'Camels Spotted Near the Soil Squad', used: art.page() });
  ok('a camel story is in the desert with a camel', attr(s4, 'data-obj') === 'camel' && attr(s4, 'data-bg') === 'desert', attr(s4, 'data-obj') + ' ' + attr(s4, 'data-bg'));
  // everything the copy names has a drawing
  const THINGS = ['spray bottle', 'sponge', 'ruler', 'banana', 'apple', 'eggshell', 'coffee', 'cardboard', 'shredded paper', 'fork', 'radiator', 'heater', 'window', 'lid', 'laser', 'probe', 'wire', 'cable',
    'plug', 'board', 'thermometer', 'barometer', 'magnifying glass', 'umbrella', 'penguin', 'camel', 'cactus', 'UFO', 'rocket', 'planet', 'trophy', 'hearts', 'towel', 'lifeboat', 'wellies', 'sock', 'scarf',
    'jumper', 'blanket', 'melon', 'lettuce', 'cucumber', 'carrot', 'pumpkin', 'citrus', 'onion', 'cocoon', 'bacteria', 'torch', 'kite', 'oven gloves', 'cup of tea', 'ice', 'fruit fly', 'mould', 'Wi-Fi',
    'grams', 'fan', 'glass', 'duck', 'sunglasses', 'garden', 'eggshells', 'egg boxes', 'duvet', 'microscope'];
  const copy = JSON.stringify(News.copy).toLowerCase();
  const named = THINGS.filter((t) => copy.includes(t.toLowerCase().replace(/s$/, '')));
  const missing = named.filter((t) => !art.mentions(t).length);
  ok('every thing the copy names (' + named.length + ' of them) has a drawing', missing.length === 0, missing.join(', '));
}
// ---- a comic strip keeps its scene
{
  const used = art.page(), sc = art.scene('curious', 'strip', { used });
  const panels = ['WORMY: They put a laser on our lid.', 'GIZZARD: A LASER?', 'WORMY: It measures how much we have eaten.'].map((p, i) => art(['curious', 'confused', 'happy'][i], 'p' + i, { scene: sc, text: p, used }));
  ok('a strip\'s three panels share one background', new Set(panels.map((s) => attr(s, 'data-bg'))).size === 1, panels.map((s) => attr(s, 'data-bg')).join(' '));
  ok('and the first panel shows the laser it talks about', attr(panels[0], 'data-obj') === 'laser', attr(panels[0], 'data-obj'));
}
// ---- every line of copy makes a picture, in every style
{
  const lines = [];
  const walk = (x) => { if (typeof x === 'string') lines.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  walk(News.copy.sensors); walk(News.copy.combos.map((c) => [c.head, c.story])); walk(News.copy.fillers.cartoon.map((c) => c.text)); walk(News.copy.fillers.comic);
  let bad = [], withThing = 0;
  lines.forEach((t, i) => {
    const st = STYLES[i % STYLES.length], mood = MOODS[i % MOODS.length];
    try { const s = art(mood, 'l' + i, { text: t, style: st }); if (!/^<svg[\s\S]*<\/svg>$/.test(s) || /undefined|NaN/.test(s)) bad.push(t.slice(0, 40)); if (art.mentions(t).length) withThing++; }
    catch (e) { bad.push(t.slice(0, 40) + ': ' + e.message); }
  });
  ok('all ' + lines.length + ' lines of story copy make a whole picture', bad.length === 0, bad.slice(0, 5).join(' || '));
  ok('most stories mention something with its own drawing (' + withThing + ' of ' + lines.length + ')', withThing > lines.length * 0.4, withThing);
}
console.log('objects: ' + art.objects.length + ', backgrounds: ' + art.layers.bg.length + ', pictures: ' + art.combos().toLocaleString());
console.log(fails ? fails + ' FAILED' : 'newspaper pictures OK');
process.exit(fails ? 1 : 0);
