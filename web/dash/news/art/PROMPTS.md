# Feature pictures for the newspapers

**See also `PROMPTS-STYLES.md`: 100 ready-to-paste prompts, one for every picture style (cartoon, stick
figure, gross-out sticker, neon future, cave painting) and story mood, with file names and the
features.json line for each. A paper prefers a feature picture in its own style.** The 20 below are
one-off showpieces in other styles.

The papers draw their own pictures in layers (news/art.js), so they always have one. A **feature
picture** is a finished piece of art used instead for a **top story** whose mood it fits. Twenty, each
in a different style, keeps the front pages surprising.

## How to add one
1. Make the picture from a prompt below (any image tool, or by hand). Landscape, about **1600 × 800**
   (2:1). Keep the worm(s) in the middle; the page may trim a little off the top and bottom.
2. Save it as **PNG or JPG** in `web/dash/news/art/features/` with the file name given.
3. Add it to `features.json` next to this file (copy an entry: `file`, `moods`, `alt`). The moods
   say which stories it suits (the list is in news/art.js: hot, warm, happy, cool, cold, missing,
   confused, soggy, damp, thirsty, parched, stormy, sunny, hungry, full, curious, steamy, panic, sleepy, win).
4. Commit and deploy. Nothing else changes: the page uses a picture once it is listed.

Rules for every picture: cheerful and kind (no worm is ever hurt or squashed), no text or letters in
the picture (the headline does the talking), red wigglers are pink-red with a lighter band (the
clitellum) a third of the way along, no eyes is scientifically right but eyes are allowed (it's a cartoon).

## The prompts

| # | file | moods | style | prompt |
|---|------|-------|-------|--------|
| 1 | heatwave.png | hot, parched | 1950s travel poster | A red wiggler worm in sunglasses fanning itself on a cracked desert of brown soil, a huge orange sun behind, bold flat colours, screen-print texture, retro travel poster style |
| 2 | blizzard.png | cold, cool | woodcut | A worm wrapped in a tiny knitted scarf huddled with two friends in a snowy soil burrow, falling snow, black and white woodcut print with one accent colour of red |
| 3 | flood.png | soggy, damp | watercolour | Three worms in a little walnut-shell boat floating on a puddle in a soil bin, rain falling, soft loose watercolour, children's picture book |
| 4 | abduction.png | missing | 1960s sci-fi pulp | A flying saucer beaming up a small electronic sensor from a worm bin at night while a startled worm watches, pulp magazine cover painting, dramatic lighting |
| 5 | detective.png | confused, curious | film noir | A worm in a trench coat and fedora with a magnifying glass examining a cable in a dark bin, single lamp light, black-and-white film noir |
| 6 | feast.png | happy, hungry, full | Dutch still life | A grand feast of banana peel, apple core and lettuce on a cardboard table with worms dining politely, oil painting in the style of a Dutch golden age still life |
| 7 | spacewalk.png | missing, panic | NASA mission patch | A worm astronaut floating above a planet made of soil, round embroidered mission patch style, stars, bold outline |
| 8 | lab.png | curious, confused | blueprint | A cutaway diagram of a worm bin with sensors, cables and labelled-looking parts (no real text), worm engineers with tiny hard hats, white lines on blueprint blue |
| 9 | storm.png | stormy | Japanese ukiyo-e | A great wave of soil and rain over a small worm bin, worms holding a leaf umbrella, ukiyo-e woodblock style |
| 10 | trophy.png | win, happy | sports trading card | A champion worm holding a golden trophy on a podium, confetti, glossy 1980s trading card style with a bold border (no text) |
| 11 | sauna.png | steamy, hot | cosy illustration | Worms relaxing in a steamy compost sauna with tiny towels, warm orange glow, cosy storybook illustration |
| 12 | desert.png | thirsty, parched | claymation | A thirsty worm crawling toward a single water drop on dry cracked soil, cactus nearby, claymation / plasticine look |
| 13 | sleepy.png | sleepy, cool | lullaby picture book | Worms asleep under a blanket of shredded newspaper, moon through the lid, soft pastel crayon |
| 14 | carnival.png | happy, win | circus poster | A worm strongman lifting a peanut shell, circus tent of cardboard, Victorian circus poster style |
| 15 | weatherman.png | stormy, sunny | TV weather report | A worm weather presenter pointing at a map of the bin with clouds and suns, bright 1990s TV graphics style |
| 16 | escape.png | soggy, panic | silent movie | Worms climbing up the wall of a flooded bin using a ladder made of matchsticks, sepia silent film still, dramatic poses |
| 17 | pixel.png | happy, curious | 16-bit pixel art | A worm hero in a 16-bit video game world of soil layers, collecting glowing coffee grounds, crisp pixel art |
| 18 | reporter.png | curious, happy | newspaper editorial cartoon | A worm journalist at a typewriter in a tiny newsroom under the soil, pen-and-ink editorial cartoon with cross-hatching |
| 19 | microbes.png | warm, steamy | scientific illustration | Friendly cartoon bacteria and fungi breaking down a banana peel, warm glow, a worm watching, detailed nature-journal illustration |
| 20 | opera.png | win, panic | opera poster | A worm singing dramatically on a stage of soil with a spotlight, art-nouveau opera poster style, swirling ornaments |
