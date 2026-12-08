// Writes web/dash/news/art/PROMPTS-STYLES.md: a ready-to-paste image prompt for every picture style x
// story mood (5 x 20 = 100), each with the file name and the features.json line to add.
//   node tools/newsroom/prompts.mjs
// Edit STYLES (the look) or SUBJECTS (what happens in the picture) below and run it again.
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../web/dash/news/art/PROMPTS-STYLES.md');

// the look of each style: said once, the same in every prompt of that style, so the set matches
const STYLES = {
  cartoon: { name: 'Cartoon', look: 'Bright flat-colour children\'s cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids\' TV show' },
  stick: { name: 'Stick figure', look: 'Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook' },
  sticker: { name: 'Gross-out sticker', look: 'Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border' },
  neon: { name: 'Neon future', look: 'Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials' },
  cave: { name: 'Cave painting', look: 'Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade' },
};

// what happens in the picture, one per story mood (news/art.js MOODS); always kind, never a hurt worm
const SUBJECTS = {
  hot: 'a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top',
  warm: 'a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine',
  happy: 'a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it',
  cool: 'a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low',
  cold: 'a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling',
  missing: 'a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin',
  confused: 'a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around',
  soggy: 'a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella',
  damp: 'a red wiggler worm happily sliding through damp, moist soil with water droplets glistening',
  thirsty: 'a thirsty red wiggler worm looking longingly at a single water drop on dry soil',
  parched: 'a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby',
  stormy: 'a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain',
  sunny: 'a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun',
  hungry: 'three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat',
  full: 'a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps',
  curious: 'a curious red wiggler worm peering through a microscope at friendly cartoon bacteria',
  steamy: 'red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising',
  panic: 'a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it',
  sleepy: 'a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above',
  win: 'a proud red wiggler worm holding a golden trophy on a winner\'s podium with confetti',
};

const RULES = 'Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.';

let md = '# Picture prompts for every style\n\n' +
  'Made by `node tools/newsroom/prompts.mjs` (edit the styles or subjects there and run it again).\n\n' +
  'The papers draw their own pictures in five styles. These prompts make **feature pictures** in the same five\n' +
  'styles: one per style and story mood, 100 in all. A paper\'s top story uses a feature picture in **that\n' +
  'paper\'s own style** when there is one for the story\'s mood, else one in any style, else its drawn picture.\n\n' +
  '## How to add one\n' +
  '1. Paste a prompt into your image tool. Every prompt in a style starts with the same look, so the set matches.\n' +
  '2. Save the picture (PNG or JPG) in `web/dash/news/art/features/` under the file name given.\n' +
  '3. Add its line to the `features` list in `web/dash/news/art/features.json`.\n' +
  '4. Commit and deploy. You don\'t need all 100: any you add are used; the rest fall back to drawn pictures.\n\n' +
  'Which papers use which style (their first style is for stories): see `web/dash/news/copy-papers.js`.\n\n' +
  '**Every prompt ends with:** ' + RULES + '\n\n';
for (const [sk, st] of Object.entries(STYLES)) {
  md += '## ' + st.name + ' (`' + sk + '`)\n\n**The look:** ' + st.look + '.\n\n';
  for (const [mood, subj] of Object.entries(SUBJECTS)) {
    const file = sk + '-' + mood + '.png';
    md += '### ' + file + '\n\n```\n' + st.look + '. ' + subj.charAt(0).toUpperCase() + subj.slice(1) + '. ' + RULES + '\n```\n' +
      'features.json: `{ "file": "' + file + '", "style": "' + sk + '", "moods": ["' + mood + '"], "alt": "' + subj.replace(/"/g, "'") + '" }`\n\n';
  }
}
fs.writeFileSync(OUT, md);
console.log('wrote', OUT, '(' + Object.keys(STYLES).length * Object.keys(SUBJECTS).length + ' prompts)');
