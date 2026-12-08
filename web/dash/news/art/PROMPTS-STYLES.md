# Picture prompts for every style

Made by `node tools/newsroom/prompts.mjs` (edit the styles or subjects there and run it again).

The papers draw their own pictures in five styles. These prompts make **feature pictures** in the same five
styles: one per style and story mood, 100 in all. A paper's top story uses a feature picture in **that
paper's own style** when there is one for the story's mood, else one in any style, else its drawn picture.

## How to add one
1. Paste a prompt into your image tool. Every prompt in a style starts with the same look, so the set matches.
2. Save the picture (PNG or JPG) in `web/dash/news/art/features/` under the file name given.
3. Add its line to the `features` list in `web/dash/news/art/features.json`.
4. Commit and deploy. You don't need all 100: any you add are used; the rest fall back to drawn pictures.

Which papers use which style (their first style is for stories): see `web/dash/news/copy-papers.js`.

**Every prompt ends with:** Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.

## Cartoon (`cartoon`)

**The look:** Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show.

### cartoon-hot.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-hot.png", "style": "cartoon", "moods": ["hot"], "alt": "a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top" }`

### cartoon-warm.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-warm.png", "style": "cartoon", "moods": ["warm"], "alt": "a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine" }`

### cartoon-happy.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-happy.png", "style": "cartoon", "moods": ["happy"], "alt": "a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it" }`

### cartoon-cool.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-cool.png", "style": "cartoon", "moods": ["cool"], "alt": "a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low" }`

### cartoon-cold.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-cold.png", "style": "cartoon", "moods": ["cold"], "alt": "a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling" }`

### cartoon-missing.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-missing.png", "style": "cartoon", "moods": ["missing"], "alt": "a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin" }`

### cartoon-confused.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-confused.png", "style": "cartoon", "moods": ["confused"], "alt": "a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around" }`

### cartoon-soggy.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-soggy.png", "style": "cartoon", "moods": ["soggy"], "alt": "a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella" }`

### cartoon-damp.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm happily sliding through damp, moist soil with water droplets glistening. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-damp.png", "style": "cartoon", "moods": ["damp"], "alt": "a red wiggler worm happily sliding through damp, moist soil with water droplets glistening" }`

### cartoon-thirsty.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A thirsty red wiggler worm looking longingly at a single water drop on dry soil. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-thirsty.png", "style": "cartoon", "moods": ["thirsty"], "alt": "a thirsty red wiggler worm looking longingly at a single water drop on dry soil" }`

### cartoon-parched.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-parched.png", "style": "cartoon", "moods": ["parched"], "alt": "a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby" }`

### cartoon-stormy.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-stormy.png", "style": "cartoon", "moods": ["stormy"], "alt": "a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain" }`

### cartoon-sunny.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-sunny.png", "style": "cartoon", "moods": ["sunny"], "alt": "a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun" }`

### cartoon-hungry.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. Three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-hungry.png", "style": "cartoon", "moods": ["hungry"], "alt": "three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat" }`

### cartoon-full.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-full.png", "style": "cartoon", "moods": ["full"], "alt": "a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps" }`

### cartoon-curious.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A curious red wiggler worm peering through a microscope at friendly cartoon bacteria. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-curious.png", "style": "cartoon", "moods": ["curious"], "alt": "a curious red wiggler worm peering through a microscope at friendly cartoon bacteria" }`

### cartoon-steamy.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. Red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-steamy.png", "style": "cartoon", "moods": ["steamy"], "alt": "red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising" }`

### cartoon-panic.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-panic.png", "style": "cartoon", "moods": ["panic"], "alt": "a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it" }`

### cartoon-sleepy.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-sleepy.png", "style": "cartoon", "moods": ["sleepy"], "alt": "a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above" }`

### cartoon-win.png

```
Bright flat-colour children's cartoon, clean black outlines, simple shapes, soft shading, friendly and round, like a modern picture book or a kids' TV show. A proud red wiggler worm holding a golden trophy on a winner's podium with confetti. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cartoon-win.png", "style": "cartoon", "moods": ["win"], "alt": "a proud red wiggler worm holding a golden trophy on a winner's podium with confetti" }`

## Stick figure (`stick`)

**The look:** Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook.

### stick-hot.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-hot.png", "style": "stick", "moods": ["hot"], "alt": "a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top" }`

### stick-warm.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-warm.png", "style": "stick", "moods": ["warm"], "alt": "a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine" }`

### stick-happy.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-happy.png", "style": "stick", "moods": ["happy"], "alt": "a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it" }`

### stick-cool.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-cool.png", "style": "stick", "moods": ["cool"], "alt": "a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low" }`

### stick-cold.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-cold.png", "style": "stick", "moods": ["cold"], "alt": "a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling" }`

### stick-missing.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-missing.png", "style": "stick", "moods": ["missing"], "alt": "a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin" }`

### stick-confused.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-confused.png", "style": "stick", "moods": ["confused"], "alt": "a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around" }`

### stick-soggy.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-soggy.png", "style": "stick", "moods": ["soggy"], "alt": "a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella" }`

### stick-damp.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm happily sliding through damp, moist soil with water droplets glistening. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-damp.png", "style": "stick", "moods": ["damp"], "alt": "a red wiggler worm happily sliding through damp, moist soil with water droplets glistening" }`

### stick-thirsty.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A thirsty red wiggler worm looking longingly at a single water drop on dry soil. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-thirsty.png", "style": "stick", "moods": ["thirsty"], "alt": "a thirsty red wiggler worm looking longingly at a single water drop on dry soil" }`

### stick-parched.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-parched.png", "style": "stick", "moods": ["parched"], "alt": "a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby" }`

### stick-stormy.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-stormy.png", "style": "stick", "moods": ["stormy"], "alt": "a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain" }`

### stick-sunny.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-sunny.png", "style": "stick", "moods": ["sunny"], "alt": "a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun" }`

### stick-hungry.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. Three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-hungry.png", "style": "stick", "moods": ["hungry"], "alt": "three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat" }`

### stick-full.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-full.png", "style": "stick", "moods": ["full"], "alt": "a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps" }`

### stick-curious.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A curious red wiggler worm peering through a microscope at friendly cartoon bacteria. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-curious.png", "style": "stick", "moods": ["curious"], "alt": "a curious red wiggler worm peering through a microscope at friendly cartoon bacteria" }`

### stick-steamy.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. Red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-steamy.png", "style": "stick", "moods": ["steamy"], "alt": "red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising" }`

### stick-panic.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-panic.png", "style": "stick", "moods": ["panic"], "alt": "a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it" }`

### stick-sleepy.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-sleepy.png", "style": "stick", "moods": ["sleepy"], "alt": "a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above" }`

### stick-win.png

```
Black ink stick-figure drawing on plain white paper, single thin hand-drawn lines, slightly wobbly, no colour, no shading, no fill, like a doodle in the margin of a science notebook. A proud red wiggler worm holding a golden trophy on a winner's podium with confetti. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "stick-win.png", "style": "stick", "moods": ["win"], "alt": "a proud red wiggler worm holding a golden trophy on a winner's podium with confetti" }`

## Gross-out sticker (`sticker`)

**The look:** Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border.

### sticker-hot.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-hot.png", "style": "sticker", "moods": ["hot"], "alt": "a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top" }`

### sticker-warm.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-warm.png", "style": "sticker", "moods": ["warm"], "alt": "a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine" }`

### sticker-happy.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-happy.png", "style": "sticker", "moods": ["happy"], "alt": "a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it" }`

### sticker-cool.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-cool.png", "style": "sticker", "moods": ["cool"], "alt": "a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low" }`

### sticker-cold.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-cold.png", "style": "sticker", "moods": ["cold"], "alt": "a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling" }`

### sticker-missing.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-missing.png", "style": "sticker", "moods": ["missing"], "alt": "a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin" }`

### sticker-confused.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-confused.png", "style": "sticker", "moods": ["confused"], "alt": "a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around" }`

### sticker-soggy.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-soggy.png", "style": "sticker", "moods": ["soggy"], "alt": "a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella" }`

### sticker-damp.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm happily sliding through damp, moist soil with water droplets glistening. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-damp.png", "style": "sticker", "moods": ["damp"], "alt": "a red wiggler worm happily sliding through damp, moist soil with water droplets glistening" }`

### sticker-thirsty.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A thirsty red wiggler worm looking longingly at a single water drop on dry soil. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-thirsty.png", "style": "sticker", "moods": ["thirsty"], "alt": "a thirsty red wiggler worm looking longingly at a single water drop on dry soil" }`

### sticker-parched.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-parched.png", "style": "sticker", "moods": ["parched"], "alt": "a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby" }`

### sticker-stormy.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-stormy.png", "style": "sticker", "moods": ["stormy"], "alt": "a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain" }`

### sticker-sunny.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-sunny.png", "style": "sticker", "moods": ["sunny"], "alt": "a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun" }`

### sticker-hungry.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. Three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-hungry.png", "style": "sticker", "moods": ["hungry"], "alt": "three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat" }`

### sticker-full.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-full.png", "style": "sticker", "moods": ["full"], "alt": "a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps" }`

### sticker-curious.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A curious red wiggler worm peering through a microscope at friendly cartoon bacteria. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-curious.png", "style": "sticker", "moods": ["curious"], "alt": "a curious red wiggler worm peering through a microscope at friendly cartoon bacteria" }`

### sticker-steamy.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. Red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-steamy.png", "style": "sticker", "moods": ["steamy"], "alt": "red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising" }`

### sticker-panic.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-panic.png", "style": "sticker", "moods": ["panic"], "alt": "a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it" }`

### sticker-sleepy.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-sleepy.png", "style": "sticker", "moods": ["sleepy"], "alt": "a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above" }`

### sticker-win.png

```
Gross-out 1980s trading-sticker card illustration (an original character, not any existing brand), thick black outlines, saturated sickly greens, purples and hot pinks, exaggerated bulging bloodshot eyes, slime drips, flies and stink lines, glossy airbrushed shading, a rounded sticker-card border. A proud red wiggler worm holding a golden trophy on a winner's podium with confetti. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "sticker-win.png", "style": "sticker", "moods": ["win"], "alt": "a proud red wiggler worm holding a golden trophy on a winner's podium with confetti" }`

## Neon future (`neon`)

**The look:** Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials.

### neon-hot.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-hot.png", "style": "neon", "moods": ["hot"], "alt": "a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top" }`

### neon-warm.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-warm.png", "style": "neon", "moods": ["warm"], "alt": "a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine" }`

### neon-happy.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-happy.png", "style": "neon", "moods": ["happy"], "alt": "a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it" }`

### neon-cool.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-cool.png", "style": "neon", "moods": ["cool"], "alt": "a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low" }`

### neon-cold.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-cold.png", "style": "neon", "moods": ["cold"], "alt": "a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling" }`

### neon-missing.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-missing.png", "style": "neon", "moods": ["missing"], "alt": "a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin" }`

### neon-confused.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-confused.png", "style": "neon", "moods": ["confused"], "alt": "a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around" }`

### neon-soggy.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-soggy.png", "style": "neon", "moods": ["soggy"], "alt": "a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella" }`

### neon-damp.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm happily sliding through damp, moist soil with water droplets glistening. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-damp.png", "style": "neon", "moods": ["damp"], "alt": "a red wiggler worm happily sliding through damp, moist soil with water droplets glistening" }`

### neon-thirsty.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A thirsty red wiggler worm looking longingly at a single water drop on dry soil. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-thirsty.png", "style": "neon", "moods": ["thirsty"], "alt": "a thirsty red wiggler worm looking longingly at a single water drop on dry soil" }`

### neon-parched.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-parched.png", "style": "neon", "moods": ["parched"], "alt": "a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby" }`

### neon-stormy.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-stormy.png", "style": "neon", "moods": ["stormy"], "alt": "a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain" }`

### neon-sunny.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-sunny.png", "style": "neon", "moods": ["sunny"], "alt": "a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun" }`

### neon-hungry.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. Three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-hungry.png", "style": "neon", "moods": ["hungry"], "alt": "three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat" }`

### neon-full.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-full.png", "style": "neon", "moods": ["full"], "alt": "a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps" }`

### neon-curious.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A curious red wiggler worm peering through a microscope at friendly cartoon bacteria. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-curious.png", "style": "neon", "moods": ["curious"], "alt": "a curious red wiggler worm peering through a microscope at friendly cartoon bacteria" }`

### neon-steamy.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. Red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-steamy.png", "style": "neon", "moods": ["steamy"], "alt": "red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising" }`

### neon-panic.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-panic.png", "style": "neon", "moods": ["panic"], "alt": "a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it" }`

### neon-sleepy.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-sleepy.png", "style": "neon", "moods": ["sleepy"], "alt": "a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above" }`

### neon-win.png

```
Hyper-real glossy 3D render, futuristic synthwave world, chrome and iridescent surfaces, glowing neon cyan, magenta and violet light, a retro sun and a glowing grid floor, cinematic lighting, extremely detailed and sharp, photo-realistic materials. A proud red wiggler worm holding a golden trophy on a winner's podium with confetti. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "neon-win.png", "style": "neon", "moods": ["win"], "alt": "a proud red wiggler worm holding a golden trophy on a winner's podium with confetti" }`

## Cave painting (`cave`)

**The look:** Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade.

### cave-hot.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-hot.png", "style": "cave", "moods": ["hot"], "alt": "a red wiggler worm sweating in a heatwave on hot soil, fanning itself, a huge sun and a thermometer with the red line at the top" }`

### cave-warm.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-warm.png", "style": "cave", "moods": ["warm"], "alt": "a relaxed red wiggler worm wearing sunglasses lounging on warm soil in pleasant sunshine" }`

### cave-happy.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-happy.png", "style": "cave", "moods": ["happy"], "alt": "a smiling red wiggler worm in a cosy bin of dark soil, little hearts floating above it" }`

### cave-cool.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-cool.png", "style": "cave", "moods": ["cool"], "alt": "a red wiggler worm with a tiny knitted scarf, calm and a little chilly, on cool soil, a thermometer reading low" }`

### cave-cold.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-cold.png", "style": "cave", "moods": ["cold"], "alt": "a shivering red wiggler worm huddled with two friends in a snowy soil burrow, snowflakes falling" }`

### cave-missing.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-missing.png", "style": "cave", "moods": ["missing"], "alt": "a startled red wiggler worm watching a flying saucer beam a small electronic sensor up out of its worm bin" }`

### cave-confused.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-confused.png", "style": "cave", "moods": ["confused"], "alt": "a red wiggler worm detective with a magnifying glass puzzling over a strange reading on a small gadget, question marks floating around" }`

### cave-soggy.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-soggy.png", "style": "cave", "moods": ["soggy"], "alt": "a red wiggler worm wearing a snorkel in a flooded bin, a puddle of water, rain drops, an umbrella" }`

### cave-damp.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm happily sliding through damp, moist soil with water droplets glistening. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-damp.png", "style": "cave", "moods": ["damp"], "alt": "a red wiggler worm happily sliding through damp, moist soil with water droplets glistening" }`

### cave-thirsty.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A thirsty red wiggler worm looking longingly at a single water drop on dry soil. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-thirsty.png", "style": "cave", "moods": ["thirsty"], "alt": "a thirsty red wiggler worm looking longingly at a single water drop on dry soil" }`

### cave-parched.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-parched.png", "style": "cave", "moods": ["parched"], "alt": "a red wiggler worm crawling across cracked dry desert soil under a blazing sun, a cactus nearby" }`

### cave-stormy.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-stormy.png", "style": "cave", "moods": ["stormy"], "alt": "a red wiggler worm holding a leaf as an umbrella under dark storm clouds and rain" }`

### cave-sunny.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-sunny.png", "style": "cave", "moods": ["sunny"], "alt": "a cheerful red wiggler worm sunbathing under a clear blue sky with a bright sun" }`

### cave-hungry.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. Three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-hungry.png", "style": "cave", "moods": ["hungry"], "alt": "three hungry red wiggler worms gathered around a banana peel and an apple core, ready to eat" }`

### cave-full.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-full.png", "style": "cave", "moods": ["full"], "alt": "a contented, round-bellied red wiggler worm napping next to a pile of fruit and vegetable scraps" }`

### cave-curious.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A curious red wiggler worm peering through a microscope at friendly cartoon bacteria. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-curious.png", "style": "cave", "moods": ["curious"], "alt": "a curious red wiggler worm peering through a microscope at friendly cartoon bacteria" }`

### cave-steamy.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. Red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-steamy.png", "style": "cave", "moods": ["steamy"], "alt": "red wiggler worms relaxing in a steamy compost sauna with tiny towels, steam rising" }`

### cave-panic.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-panic.png", "style": "cave", "moods": ["panic"], "alt": "a red wiggler worm in a comic panic, eyes wide, with alarm bells and exclamation marks around it" }`

### cave-sleepy.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-sleepy.png", "style": "cave", "moods": ["sleepy"], "alt": "a red wiggler worm asleep under a blanket of shredded newspaper, a moon and Zzz above" }`

### cave-win.png

```
Prehistoric cave painting on rough limestone rock, red ochre, charcoal black and chalk white pigment, smudged finger-painted shapes, simple stylised figures, rock texture and cracks showing through, ancient and handmade. A proud red wiggler worm holding a golden trophy on a winner's podium with confetti. Wide landscape picture, 2:1 (about 1600 x 800), the worm(s) in the middle. No text, letters or numbers anywhere. Cheerful and kind: no worm is ever hurt or squashed. Red wigglers are pink-red with a lighter band about a third of the way along the body.
```
features.json: `{ "file": "cave-win.png", "style": "cave", "moods": ["win"], "alt": "a proud red wiggler worm holding a golden trophy on a winner's podium with confetti" }`

