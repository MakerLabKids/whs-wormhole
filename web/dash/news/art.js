/* Newsroom art: pictures made of layers, so a few drawings make a great many pictures.
     background (the whole frame) + sky (one top corner: sun, moon, rain cloud, snow cloud)
     + either a worm (lower middle) with an object in the other top corner,
       or an object on its own, big, in the middle (no worm needed)
   The story's own words choose: every thing a story mentions (a spray bottle, a sponge, a radiator,
   the lid laser...) has a drawing, found by its words (OBJECTS below), and the place it names (a
   desert, the kitchen, space...) leans the background. Its mood fills in the rest.
   Rules: one sun at most, and none at night; a hot story shows its sun. A page remembers what it
   has drawn (News.art.page()), so no background, worm or object repeats on a page while there is
   another to use; a comic strip asks for the same scene in every panel on purpose (opts.scene).
   News.art(mood, seed, opts) -> an <svg> string (viewBox 0 0 400 240).
     opts.style  cartoon | stick | sticker | neon | cave
     opts.text   the story's words (headline and lede)
     opts.used   the page's memory, from News.art.page()
     opts.scene  a scene from News.art.scene(): the same background and sky in every panel
   Feature pictures (finished art) are separate: news/art/PROMPTS.md, PROMPTS-STYLES.md. */
(function (root) {
  'use strict';
  var News = root.News = root.News || {};
  var W = 400, H = 240;
  var PINK = '#E58A9C', PINK_D = '#C96F82', INK = '#2B1D14';

  /* ---------------------------------------------------------------- backgrounds (whole frame)
     has: the sky things a background already draws (so the sky layer never adds a second one) */
  var BG = {
    soil: { has: [], d: function () {
      return '<rect width="400" height="240" fill="#D9C7A7"/><rect y="70" width="400" height="170" fill="#8D5A3B"/><rect y="150" width="400" height="90" fill="#6E4329"/>' +
        dots(14, '#5A3520', 70, 230, 3) + '<path d="M0 70 Q100 58 200 70 T400 70" fill="none" stroke="#5C3A24" stroke-width="3"/>'; } },
    desert: { has: ['sun'], d: function () {
      return '<rect width="400" height="240" fill="#FBE3A2"/><circle class="sunc" cx="330" cy="50" r="34" fill="#FFD23F" stroke="#F2A51F" stroke-width="3"/><circle cx="330" cy="50" r="60" fill="#FFF3C4" opacity="0.5"/>' +
        '<path d="M0 150 Q80 110 170 150 T400 140 V240 H0Z" fill="#E7B862"/><path d="M0 190 Q120 160 240 195 T400 185 V240 H0Z" fill="#D49A44"/>' +
        '<path d="M40 120 q10 -6 20 0 M80 110 q10 -6 20 0" stroke="#E9A23B" stroke-width="2" fill="none" opacity="0.6"/>'; } },
    rain: { has: ['rain'], d: function () {
      var r = ''; for (var i = 0; i < 26; i++) { var x = (i * 37) % 400, y = (i * 53) % 120; r += '<line x1="' + x + '" y1="' + y + '" x2="' + (x - 6) + '" y2="' + (y + 16) + '" stroke="#7FA8C9" stroke-width="2"/>'; }
      return '<rect width="400" height="240" fill="#9FB4C4"/>' + r + '<rect y="160" width="400" height="80" fill="#6E4329"/><ellipse cx="120" cy="170" rx="60" ry="8" fill="#7FA8C9" opacity="0.7"/><ellipse cx="300" cy="180" rx="45" ry="6" fill="#7FA8C9" opacity="0.7"/>'; } },
    snow: { has: ['snow'], d: function () {
      return '<rect width="400" height="240" fill="#DCE8F2"/>' + dots(30, '#FFFFFF', 0, 150, 3) +
        '<path d="M0 160 Q100 140 200 160 T400 155 V240 H0Z" fill="#FFFFFF"/><path d="M0 200 Q150 185 300 205 T400 200 V240 H0Z" fill="#EEF4F9"/>'; } },
    night: { has: ['moon'], night: true, d: function () {
      return '<rect width="400" height="240" fill="#1F2A4D"/>' + dots(24, '#FFF7CC', 0, 120, 1.6) +
        '<circle cx="60" cy="45" r="22" fill="#FFF3B0"/><circle cx="70" cy="40" r="20" fill="#1F2A4D"/><rect y="170" width="400" height="70" fill="#3B2A1E"/>'; } },
    space: { has: ['planet'], night: true, d: function () {
      return '<rect width="400" height="240" fill="#0B0F24"/>' + dots(40, '#FFFFFF', 0, 240, 1.4) +
        '<circle cx="320" cy="190" r="70" fill="#C97B4A"/><ellipse cx="320" cy="190" rx="110" ry="16" fill="none" stroke="#E8C18A" stroke-width="5" transform="rotate(-12 320 190)"/>' +
        '<circle cx="300" cy="170" r="10" fill="#A9603A" opacity="0.6"/><circle cx="345" cy="205" r="14" fill="#A9603A" opacity="0.5"/>'; } },
    lab: { has: [], indoor: true, d: function () {
      var t = ''; for (var x = 0; x < 400; x += 40) t += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="150" stroke="#C9D6DF" stroke-width="1"/>';
      for (var y = 0; y < 150; y += 40) t += '<line x1="0" y1="' + y + '" x2="400" y2="' + y + '" stroke="#C9D6DF" stroke-width="1"/>';
      return '<rect width="400" height="240" fill="#EAF1F5"/>' + t + '<rect y="150" width="400" height="90" fill="#9AA8B3"/><rect y="150" width="400" height="8" fill="#7D8B96"/>'; } },
    newsroom: { has: [], indoor: true, d: function () {
      return '<rect width="400" height="240" fill="#F4EBD9"/><rect x="20" y="20" width="110" height="70" fill="#fff" stroke="#bfae8f"/>' +
        lines(28, 32, 90, 6, '#bfae8f') + '<rect x="270" y="30" width="100" height="60" fill="#fff" stroke="#bfae8f"/>' + lines(278, 40, 84, 5, '#bfae8f') +
        '<rect y="165" width="400" height="75" fill="#A57C52"/><rect y="165" width="400" height="6" fill="#8A6640"/>'; } },
    meadow: { has: ['sun'], d: function () {
      var g = ''; for (var i = 0; i < 40; i++) { var x = i * 10 + (i % 3) * 2; g += '<path d="M' + x + ' 160 l3 -12 l3 12" fill="#5E9E3A"/>'; }
      return '<rect width="400" height="240" fill="#BFE3F2"/><circle class="sunc" cx="340" cy="45" r="24" fill="#FFE07A"/><path d="M0 160 Q200 140 400 160 V240 H0Z" fill="#7CB342"/>' + g + '<rect y="190" width="400" height="50" fill="#6E4329"/>'; } },
    puddle: { has: [], d: function () {
      return '<rect width="400" height="240" fill="#B9D7E6"/><rect y="130" width="400" height="110" fill="#6E4329"/><ellipse cx="200" cy="190" rx="170" ry="34" fill="#6FA6C9"/>' +
        '<ellipse cx="160" cy="182" rx="40" ry="5" fill="#9CC4DD"/><ellipse cx="250" cy="196" rx="30" ry="4" fill="#9CC4DD"/>'; } },
    tunnels: { has: [], indoor: true, d: function () {      // a cut-away of the bin: layers and tunnels
      return '<rect width="400" height="240" fill="#7A4B2F"/><rect y="0" width="400" height="40" fill="#5C3A24"/><rect y="40" width="400" height="6" fill="#4A2E1C"/>' +
        '<path d="M20 90 q60 -30 120 10 t120 0 t120 -20" stroke="#4A2E1C" stroke-width="16" fill="none" stroke-linecap="round"/>' +
        '<path d="M60 200 q40 -40 100 -10 t140 10" stroke="#4A2E1C" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M300 60 q-20 50 20 100" stroke="#4A2E1C" stroke-width="12" fill="none" stroke-linecap="round"/>' +
        dots(22, '#9C6B45', 46, 236, 2.6) + dots(10, '#E8D9B5', 50, 230, 1.6); } },
    kitchen: { has: [], indoor: true, d: function () {
      var t = ''; for (var x = 0; x < 400; x += 32) for (var y = 0; y < 150; y += 32) t += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="30" height="30" fill="' + ((x + y) % 64 ? '#F7F1E3' : '#E8F0F2') + '"/>';
      return '<rect width="400" height="240" fill="#CFC6B4"/>' + t + '<rect y="150" width="400" height="20" fill="#B5834F"/><rect y="170" width="400" height="70" fill="#8C6239"/>' +
        '<rect x="30" y="180" width="70" height="50" rx="4" fill="#7A5330"/><rect x="300" y="180" width="70" height="50" rx="4" fill="#7A5330"/><circle cx="95" cy="205" r="3" fill="#D9C7A7"/><circle cx="305" cy="205" r="3" fill="#D9C7A7"/>'; } },
    classroom: { has: [], indoor: true, d: function () {      // a wall, a window with sky, a whiteboard
      return '<rect width="400" height="240" fill="#E9E2D0"/><rect x="250" y="20" width="120" height="90" fill="#BFE3F2" stroke="#8C7B5C" stroke-width="6"/><path d="M310 20 v90 M250 65 h120" stroke="#8C7B5C" stroke-width="4"/>' +
        '<rect x="24" y="24" width="160" height="80" fill="#FFFFFF" stroke="#9AA8B3" stroke-width="5"/><path d="M40 50 q20 -14 40 0 t40 0 M40 75 h70" stroke="#7FA8C9" stroke-width="3" fill="none"/>' +
        '<rect y="170" width="400" height="70" fill="#B9A27A"/><rect y="170" width="400" height="5" fill="#9C865E"/>'; } },
    radiator: { has: [], indoor: true, d: function () {      // a warm wall: radiator, heat shimmer
      var f = ''; for (var x = 40; x < 170; x += 14) f += '<rect x="' + x + '" y="110" width="10" height="70" rx="4" fill="#E8E2D6" stroke="#B3AA98" stroke-width="2"/>';
      return '<rect width="400" height="240" fill="#F2D6B3"/>' + f + '<rect x="36" y="176" width="138" height="8" fill="#B3AA98"/>' +
        '<path d="M60 100 q8 -10 0 -20 q-8 -10 0 -20 M100 100 q8 -10 0 -20 q-8 -10 0 -20 M140 100 q8 -10 0 -20 q-8 -10 0 -20" stroke="#E8875A" stroke-width="3" fill="none" opacity="0.7"/>' +
        '<rect y="190" width="400" height="50" fill="#A57C52"/>'; } },
    garden: { has: [], d: function () {      // vegetable rows under a soft sky
      var r = ''; [150, 175, 200, 225].forEach(function (y, i) { for (var x = 10 + (i % 2) * 20; x < 400; x += 40) r += '<path d="M' + x + ' ' + y + ' q6 -18 12 0 q4 -14 10 0" fill="#5E9E3A" stroke="#3D6E22" stroke-width="1.2"/>'; });
      return '<rect width="400" height="240" fill="#CFE8F0"/><path d="M0 130 Q200 110 400 130 V240 H0Z" fill="#7A5236"/>' + r + '<g fill="#fff" opacity="0.8"><ellipse cx="90" cy="40" rx="40" ry="12"/><ellipse cx="260" cy="60" rx="50" ry="10"/></g>'; } },
    mountains: { has: [], d: function () {
      return '<rect width="400" height="240" fill="#BCD8EC"/><path d="M-10 200 L90 60 L170 170 L250 40 L360 190 L410 120 V240 H-10Z" fill="#8A97A8"/>' +
        '<path d="M90 60 L72 86 L88 82 L100 92 L108 86Z M250 40 L228 72 L246 66 L258 78 L270 66Z" fill="#FFFFFF"/><rect y="200" width="400" height="40" fill="#6E8B5A"/>'; } },
    frost: { has: ['snow'], indoor: true, d: function () {      // inside, by a frosty window
      return '<rect width="400" height="240" fill="#E4E0D6"/><rect x="60" y="14" width="280" height="150" fill="#DCEBF5" stroke="#8C7B5C" stroke-width="8"/><path d="M200 14 v150 M60 89 h280" stroke="#8C7B5C" stroke-width="5"/>' +
        dots(26, '#FFFFFF', 18, 160, 2.6) + '<path d="M64 160 q30 -26 60 0 q30 -20 60 0 M206 160 q30 -24 60 0 q30 -18 70 0" fill="#FFFFFF" opacity="0.9"/><rect y="176" width="400" height="64" fill="#A57C52"/>'; } },
    compost: { has: [], d: function () {      // a steaming heap
      return '<rect width="400" height="240" fill="#D8D2C0"/><path d="M20 230 Q90 90 200 80 Q310 90 380 230Z" fill="#6E4329"/>' + dots(30, '#4A2E1C', 110, 228, 3) + dots(10, '#9BC45A', 100, 220, 3) +
        '<path d="M150 74 q10 -14 0 -28 q-10 -14 0 -28 M200 66 q10 -14 0 -28 q-10 -14 0 -28 M250 74 q10 -14 0 -28 q-10 -14 0 -28" stroke="#FFFFFF" stroke-width="4" fill="none" opacity="0.7"/>'; } },
    beach: { has: [], d: function () {
      return '<rect width="400" height="240" fill="#BFE6F5"/><rect y="110" width="400" height="50" fill="#4FA3C7"/><path d="M0 120 q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#FFFFFF" stroke-width="2" fill="none"/>' +
        '<path d="M0 160 Q200 140 400 165 V240 H0Z" fill="#EBD39A"/>' + dots(16, '#C9AE6E', 170, 236, 1.6); } }
  };
  function dots(n, c, y0, y1, r) { var s = ''; for (var i = 0; i < n; i++) { var x = (i * 97 + 31) % 400, y = y0 + ((i * 61 + 17) % Math.max(1, y1 - y0)); s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r * (0.6 + (i % 3) * 0.3)).toFixed(1) + '" fill="' + c + '"/>'; } return s; }
  function lines(x, y, w, n, c) { var s = ''; for (var i = 0; i < n; i++) s += '<line x1="' + x + '" y1="' + (y + i * 9) + '" x2="' + (x + w * (i % 2 ? 0.7 : 1)) + '" y2="' + (y + i * 9) + '" stroke="' + c + '" stroke-width="3"/>'; return s; }

  /* ---------------------------------------------------------------- worms (lower middle: x 90-310, y 120-230) */
  function worm(o) {
    o = o || {};
    var x = o.x || 200, y = o.y || 190, s = o.s || 1, col = o.col || PINK, flip = o.flip ? -1 : 1;
    // (class names: the picture styles restyle each part: wb body, wd its segments, wband the band, wh head, wf face)
    var body = '<path class="wb" d="M-90 10 Q-60 -25 -30 8 T30 8 T75 -6" fill="none" stroke="' + col + '" stroke-width="22" stroke-linecap="round"/>' +
      '<path class="wd" d="M-90 10 Q-60 -25 -30 8 T30 8 T75 -6" fill="none" stroke="' + PINK_D + '" stroke-width="22" stroke-linecap="round" stroke-dasharray="2 9" opacity="0.45"/>' +
      '<path class="wband" d="M8 0 q4 12 0 20" stroke="' + PINK_D + '" stroke-width="9" fill="none" opacity="0.8"/>';
    var head = '<circle class="wh" cx="82" cy="-10" r="17" fill="' + col + '"/>';
    var face = o.face || 'happy', f = '';
    var eyes = '<circle cx="77" cy="-15" r="3.2" fill="' + INK + '"/><circle cx="89" cy="-15" r="3.2" fill="' + INK + '"/>';
    if (face === 'happy') f = eyes + '<path d="M75 -5 q8 7 16 0" stroke="' + INK + '" stroke-width="2.5" fill="none"/>';
    if (face === 'sad') f = eyes + '<path d="M75 -1 q8 -7 16 0" stroke="' + INK + '" stroke-width="2.5" fill="none"/>';
    if (face === 'sleepy') f = '<path d="M73 -15 q4 3 8 0 M85 -15 q4 3 8 0" stroke="' + INK + '" stroke-width="2.5" fill="none"/><path d="M78 -3 h10" stroke="' + INK + '" stroke-width="2.5"/>';
    if (face === 'shock') f = '<circle cx="77" cy="-16" r="4.5" fill="#fff" stroke="' + INK + '" stroke-width="1.5"/><circle cx="89" cy="-16" r="4.5" fill="#fff" stroke="' + INK + '" stroke-width="1.5"/><circle cx="77" cy="-16" r="1.8" fill="' + INK + '"/><circle cx="89" cy="-16" r="1.8" fill="' + INK + '"/><ellipse cx="83" cy="-2" rx="4" ry="5" fill="' + INK + '"/>';
    if (face === 'worried') f = eyes + '<path d="M73 -21 l7 3 M93 -21 l-7 3" stroke="' + INK + '" stroke-width="2"/><path d="M76 -2 q4 -3 7 0 q4 3 7 0" stroke="' + INK + '" stroke-width="2.2" fill="none"/>';
    if (face === 'cool') f = '<rect x="70" y="-20" width="26" height="8" rx="3" fill="' + INK + '"/><path d="M75 -5 q8 6 16 0" stroke="' + INK + '" stroke-width="2.5" fill="none"/>';
    if (face === 'proud') f = eyes + '<path d="M74 -6 q9 10 18 0 z" fill="' + INK + '"/>';
    var extra = o.extra || '';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s * flip) + ' ' + s + ')">' + body + head + '<g class="wf">' + f + extra + '</g>' +
      '<g class="gross" transform="translate(82 -10)">' + GROSS + '</g></g>';
  }
  /* the gross-out sticker style's extras around a worm's head (hidden in every other style):
     bloodshot eyes, a slime drip, stink lines and two flies */
  var GROSS = '<path d="M-9 -8 l-4 -3 M-5 -9 l-2 -4 M7 -8 l4 -3 M3 -9 l2 -4" stroke="#D62828" stroke-width="1.2"/>' +
    '<path d="M2 10 q2 14 -1 22 q-3 5 -5 0 q1 -8 0 -16" fill="#8BD346" stroke="#3E7C17" stroke-width="1.5"/>' +
    '<path d="M-26 -30 q-6 -8 0 -16 q6 -8 0 -16 M-14 -36 q-6 -8 0 -16 M26 -30 q6 -8 0 -16 q-6 -8 0 -16" stroke="#7BA05B" stroke-width="2.5" fill="none" opacity="0.85"/>' +
    '<g fill="#111"><circle cx="-40" cy="-46" r="3"/><circle cx="38" cy="-56" r="3"/></g><g fill="#DCEFFB" opacity="0.8"><ellipse cx="-43" cy="-50" rx="4" ry="2.5"/><ellipse cx="-37" cy="-50" rx="4" ry="2.5"/><ellipse cx="35" cy="-60" rx="4" ry="2.5"/><ellipse cx="41" cy="-60" rx="4" ry="2.5"/></g>';
  var DROP = function (dx, dy) { return '<path d="M' + dx + ' ' + dy + ' q4 7 0 10 q-4 -3 0 -10z" fill="#7FC8F0" stroke="#3E8FBF" stroke-width="1"/>'; };
  var WORMS = {
    happy: function () { return worm({ face: 'happy' }); },
    proud: function () { return worm({ face: 'proud', extra: '<path d="M70 -27 l5 -10 l5 6 l5 -9 l5 9 l5 -6 l5 10z" fill="#F2C230" stroke="#B88A10" stroke-width="1.5"/>' }); },
    sweaty: function () { return worm({ face: 'worried', col: '#EF8A8A', extra: DROP(100, -30) + DROP(62, -28) + DROP(106, -8) }); },
    shiver: function () { return worm({ face: 'worried', col: '#C9A3C9', extra: '<path d="M-110 -10 l6 6 l-6 6 l6 6 M110 -40 l6 6 l-6 6 l6 6" stroke="#6B8CB0" stroke-width="2.5" fill="none"/><path d="M60 -30 q22 -14 44 0" stroke="#D84B4B" stroke-width="7" fill="none"/>' }); },
    sad: function () { return worm({ face: 'sad', col: '#D99AA7', extra: DROP(73, -6) }); },
    sleepy: function () { return worm({ face: 'sleepy', extra: '<text x="102" y="-30" font-family="Georgia,serif" font-size="18" font-weight="bold" fill="' + INK + '">z</text><text x="114" y="-44" font-family="Georgia,serif" font-size="14" font-weight="bold" fill="' + INK + '">z</text>' }); },
    shock: function () { return worm({ face: 'shock', extra: '<path d="M70 -34 l-4 -8 M83 -36 v-9 M96 -34 l4 -8" stroke="' + INK + '" stroke-width="2.5"/>' }); },
    cool: function () { return worm({ face: 'cool' }); },
    detective: function () { return worm({ face: 'happy', extra: '<path d="M64 -24 h38 l-6 -12 h-26z" fill="#7A5C3A"/><rect x="60" y="-26" width="46" height="5" fill="#5C4329"/><circle cx="118" cy="4" r="11" fill="none" stroke="' + INK + '" stroke-width="3.5"/><circle cx="118" cy="4" r="8" fill="#DCEFFb" opacity="0.6"/><path d="M110 12 l-10 12" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' }); },
    astronaut: function () { return worm({ face: 'shock', extra: '<circle cx="83" cy="-12" r="27" fill="#DCEFFB" opacity="0.45" stroke="#9AB2C4" stroke-width="3"/><path d="M60 -36 q24 -18 48 0" stroke="#fff" stroke-width="3" fill="none" opacity="0.8"/>' }); },
    reading: function () { return worm({ face: 'happy', extra: '<g transform="rotate(-8 108 -2)"><rect x="96" y="-22" width="40" height="30" fill="#F7F2E5" stroke="' + INK + '" stroke-width="1.5"/><line x1="100" y1="-15" x2="132" y2="-15" stroke="' + INK + '" stroke-width="3"/><line x1="100" y1="-8" x2="128" y2="-8" stroke="#8a7f6f" stroke-width="1.5"/><line x1="100" y1="-3" x2="130" y2="-3" stroke="#8a7f6f" stroke-width="1.5"/><line x1="100" y1="2" x2="124" y2="2" stroke="#8a7f6f" stroke-width="1.5"/></g>' }); },
    snorkel: function () { return worm({ face: 'worried', extra: '<rect x="68" y="-22" width="30" height="10" rx="4" fill="#7FC8F0" stroke="' + INK + '" stroke-width="1.5"/><path d="M98 -16 h8 v-26" stroke="#F28C28" stroke-width="5" fill="none"/>' }); },
    crowd: function () { return worm({ x: 140, y: 200, s: 0.62, face: 'happy' }) + worm({ x: 230, y: 175, s: 0.55, face: 'shock', col: '#E79BAB', flip: true }) + worm({ x: 285, y: 210, s: 0.5, face: 'happy', col: '#D97F92' }); }
  };

  /* ---------------------------------------------------------------- objects (each drawn in a 110 x 100 box)
     re: the words in a story that mean this thing. A story shows the first thing it mentions (or
     the next, when that one is already on the page). Order matters only where words overlap. */
  var S2 = ' stroke="' + INK + '" stroke-width="2"';
  function thermo(c, f) {
    return '<rect x="45" y="10" width="20" height="70" rx="10" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><rect x="50" y="' + (75 - 60 * f).toFixed(0) + '" width="10" height="' + (60 * f + 5).toFixed(0) + '" fill="' + c + '"/><circle cx="55" cy="85" r="14" fill="' + c + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      [20, 35, 50, 65].map(function (y) { return '<line x1="65" y1="' + y + '" x2="72" y2="' + y + '" stroke="' + INK + '" stroke-width="2"/>'; }).join('');
  }
  function no(inner) { return inner + '<circle cx="55" cy="50" r="44" fill="none" stroke="#D62828" stroke-width="7"/><path d="M24 19 L86 81" stroke="#D62828" stroke-width="7"/>'; }
  var OBJECTS = [
    { id: 'spray', re: /spray|mist\b|misting|spritz/i, d: function () { return '<rect x="36" y="38" width="38" height="58" rx="8" fill="#7FC8F0"' + S2 + '/><rect x="36" y="56" width="38" height="16" fill="#FFFFFF" opacity="0.7"/><path d="M44 38 v-12 h26 l10 6 v6 z" fill="#F28C28"' + S2 + '/><path d="M70 30 l12 14" stroke="' + INK + '" stroke-width="4"/>' + dots2([[92, 22], [100, 30], [96, 14], [106, 20], [104, 38]], '#7FC8F0'); } },
    { id: 'sponge', re: /sponge|wrung/i, d: function () { return '<rect x="14" y="30" width="82" height="50" rx="10" fill="#FFD23F"' + S2 + '/><rect x="14" y="30" width="82" height="14" rx="6" fill="#6DB33F"' + S2 + '/>' + dots2([[30, 58], [48, 66], [66, 56], [82, 68], [40, 72], [74, 74]], '#E0B21F') + '<path d="M40 86 q4 7 0 10 q-4 -3 0 -10z M70 88 q4 7 0 10 q-4 -3 0 -10z" fill="#7FC8F0"/>'; } },
    { id: 'ruler', re: /ruler|millimetre/i, d: function () { var t = ''; for (var i = 0; i < 11; i++) t += '<line x1="' + (14 + i * 8) + '" y1="44" x2="' + (14 + i * 8) + '" y2="' + (i % 5 ? 52 : 58) + '" stroke="' + INK + '" stroke-width="1.5"/>'; return '<g transform="rotate(-20 55 50)"><rect x="8" y="40" width="96" height="26" fill="#F2C230"' + S2 + '/>' + t + '</g>'; } },
    { id: 'banana', re: /banana/i, d: function () { return '<path d="M20 30 q10 50 70 50 q-50 -10 -58 -54z" fill="#F7D84A"' + S2 + '/><path d="M32 28 q-14 20 -20 40 M36 30 q2 24 -6 46 M40 28 q20 10 30 30" stroke="#C9A227" stroke-width="3" fill="none"/><circle cx="50" cy="66" r="3" fill="#7A5C3A"/><circle cx="64" cy="72" r="2.5" fill="#7A5C3A"/><rect x="18" y="20" width="10" height="10" fill="#7A5C3A"/>'; } },
    { id: 'apple', re: /apple/i, d: function () { return '<path d="M55 30 q-30 -10 -32 22 q0 30 32 36 q32 -6 32 -36 q-2 -32 -32 -22z" fill="#D84B4B" stroke="#8E2525" stroke-width="2"/><path d="M55 30 q2 -14 10 -18" stroke="#5C4329" stroke-width="3" fill="none"/><path d="M60 18 q14 -8 20 4 q-12 6 -20 -4z" fill="#6DB33F"/><path d="M78 56 a9 9 0 1 1 0 14 a6 6 0 1 0 0 -14z" fill="#F4EBD9"/>'; } },
    { id: 'eggshell', re: /eggshell|egg box|calcium|grit/i, d: function () { return '<path d="M18 70 q0 -40 22 -40 q22 0 22 40 l-6 -6 l-6 6 l-6 -6 l-6 6 l-6 -6 l-6 6z" fill="#F7F2E5"' + S2 + '/><path d="M54 84 q0 -26 20 -26 q20 0 20 26z" fill="#F7F2E5"' + S2 + '/><path d="M54 84 l6 -6 l6 6 l6 -6 l6 6 l6 -6 l6 6" fill="none"' + S2 + '/>' + dots2([[30, 92], [44, 94], [86, 94]], '#E8DCC0'); } },
    { id: 'coffee', re: /coffee/i, d: function () { return '<path d="M30 36 h50 l-6 56 h-38z" fill="#FFFFFF"' + S2 + '/><rect x="27" y="28" width="56" height="10" rx="3" fill="#7A5C3A"' + S2 + '/><rect x="33" y="54" width="44" height="18" fill="#C98B5A"/><path d="M45 22 q6 -8 0 -16 M60 22 q6 -8 0 -16" stroke="#9AA8B3" stroke-width="3" fill="none"/>'; } },
    { id: 'cardboard', re: /cardboard|box\b/i, d: function () { return '<path d="M16 44 h78 v48 h-78z" fill="#C99A64"' + S2 + '/><path d="M16 44 l12 -18 h78 l-12 18z" fill="#DDB27C"' + S2 + '/><path d="M94 44 l12 -18 v48 l-12 18z" fill="#B5844E"' + S2 + '/><path d="M40 44 v-10 M70 44 l-4 -12" stroke="' + INK + '" stroke-width="1.5"/><rect x="40" y="60" width="30" height="8" fill="#F2E3C6"/>'; } },
    { id: 'paper', re: /shredded|newspaper|bedding of paper|dry paper|\bpaper\b/i, d: function () { var s = ''; for (var i = 0; i < 7; i++) s += '<path d="M' + (16 + i * 12) + ' 20 q' + (i % 2 ? 6 : -6) + ' 30 0 70" stroke="#F7F2E5" stroke-width="9" fill="none"/><path d="M' + (16 + i * 12) + ' 20 q' + (i % 2 ? 6 : -6) + ' 30 0 70" stroke="#9A8F7A" stroke-width="1" fill="none" stroke-dasharray="6 4"/>'; return s; } },
    { id: 'fork', re: /\bfork\b|fluff/i, d: function () { return '<rect x="50" y="6" width="10" height="46" rx="4" fill="#A57C52"' + S2 + '/><path d="M30 52 h50 v8 h-50z" fill="#9AA8B3"' + S2 + '/><path d="M32 60 v32 M48 60 v32 M64 60 v32 M80 60 v32" stroke="#7D8B96" stroke-width="5" stroke-linecap="round"/>'; } },
    { id: 'radiator', re: /radiator|heater/i, d: function () { var f = ''; for (var x = 14; x < 100; x += 14) f += '<rect x="' + x + '" y="40" width="10" height="52" rx="4" fill="#E8E2D6"' + S2 + '/>'; return f + '<path d="M28 32 q6 -8 0 -16 q-6 -8 0 -16 M56 32 q6 -8 0 -16 q-6 -8 0 -16 M84 32 q6 -8 0 -16 q-6 -8 0 -16" stroke="#E8875A" stroke-width="3" fill="none"/>'; } },
    { id: 'window', re: /window|windowsill|glass\b/i, d: function () { return '<rect x="14" y="10" width="82" height="80" fill="#BFE3F2" stroke="#8C7B5C" stroke-width="6"/><path d="M55 10 v80 M14 50 h82" stroke="#8C7B5C" stroke-width="4"/><path d="M22 20 l14 14 M62 20 l10 10" stroke="#FFFFFF" stroke-width="3"/>'; } },
    { id: 'lid', re: /\blid\b|\blids\b/i, d: function () { return '<rect x="8" y="44" width="94" height="18" rx="5" fill="#4F7A9A"' + S2 + '/><rect x="40" y="34" width="30" height="12" rx="4" fill="#3E6280"' + S2 + '/><rect x="14" y="62" width="82" height="30" fill="#6E4329" opacity="0.9"/><path d="M14 62 v30 M96 62 v30" stroke="' + INK + '" stroke-width="2"/>'; } },
    { id: 'laser', re: /laser|distance sensor|surface sensor/i, d: function () { return '<rect x="30" y="10" width="50" height="22" rx="3" fill="#2E7D4F"' + S2 + '/><rect x="48" y="14" width="14" height="10" fill="#111"/><path d="M55 32 L44 94 M55 32 L66 94" stroke="#FF3B3B" stroke-width="2" opacity="0.6"/><path d="M55 32 V94" stroke="#FF3B3B" stroke-width="3"/><ellipse cx="55" cy="94" rx="14" ry="4" fill="#FF3B3B" opacity="0.6"/>'; } },
    { id: 'probe', re: /probe/i, d: function () { return '<path d="M40 10 h30 v36 l-6 50 h-18 l-6 -50z" fill="#1F1F1F"' + S2 + '/><rect x="44" y="16" width="22" height="12" fill="#3E8FBF"/><path d="M48 50 v36 M62 50 v36" stroke="#D9B44A" stroke-width="2"/><path d="M55 10 q0 -8 20 -8" stroke="#D62828" stroke-width="3" fill="none"/>'; } },
    { id: 'plug', re: /wire|cable|plug|connector|unplugged|connection|power/i, d: function () { return '<path d="M6 80 q30 -40 50 -10 q16 24 30 -20" stroke="#2B2B2B" stroke-width="5" fill="none"/><rect x="80" y="30" width="22" height="26" rx="4" fill="#F2F2F2"' + S2 + '/><path d="M86 30 v-12 M96 30 v-12" stroke="#B88A10" stroke-width="4"/><path d="M60 14 l-6 10 h8 l-6 10" stroke="#F2C230" stroke-width="3" fill="none"/>'; } },
    { id: 'board', re: /\bboard\b|\bchip\b|resistor/i, d: function () { var p = ''; for (var x = 22; x < 92; x += 10) p += '<rect x="' + x + '" y="20" width="4" height="8" fill="#C9A227"/><rect x="' + x + '" y="72" width="4" height="8" fill="#C9A227"/>'; return '<rect x="14" y="26" width="82" height="48" rx="4" fill="#2E7D4F"' + S2 + '/><rect x="36" y="38" width="34" height="24" fill="#222"/>' + p + '<path d="M20 34 h12 M80 66 h10" stroke="#C9A227" stroke-width="2"/><circle cx="86" cy="36" r="3" fill="#FF3B3B"/>'; } },
    { id: 'thermohot', re: /thermometer.*(hot|warm|heat)|heatwave|scorch|sizzl/i, d: function () { return thermo('#D84B4B', 0.9); } },
    { id: 'thermocold', re: /thermometer.*(cold|cool|frost)|freez/i, d: function () { return thermo('#3E8FBF', 0.18); } },
    { id: 'thermo', re: /thermometer|temperature probe/i, d: function () { return thermo('#D84B4B', 0.5); } },
    { id: 'barometer', re: /barometer/i, d: function () { return '<circle cx="55" cy="50" r="40" fill="#F7F2E5" stroke="#B88A10" stroke-width="6"/>' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { var a = Math.PI * (0.8 + i * 0.233); return '<line x1="' + (55 + Math.cos(a) * 30).toFixed(1) + '" y1="' + (50 + Math.sin(a) * 30).toFixed(1) + '" x2="' + (55 + Math.cos(a) * 36).toFixed(1) + '" y2="' + (50 + Math.sin(a) * 36).toFixed(1) + '" stroke="' + INK + '" stroke-width="2"/>'; }).join('') + '<path d="M55 50 L30 34" stroke="#D62828" stroke-width="4" stroke-linecap="round"/><circle cx="55" cy="50" r="5" fill="' + INK + '"/>'; } },
    { id: 'magnifier', re: /detective|investigat|magnifying|clue|mystery/i, d: function () { return '<circle cx="45" cy="42" r="26" fill="#DCEFFB" fill-opacity="0.6" stroke="' + INK + '" stroke-width="6"/><path d="M64 62 l30 30" stroke="#7A5C3A" stroke-width="11" stroke-linecap="round"/><path d="M32 30 q8 -8 18 -6" stroke="#FFFFFF" stroke-width="4" fill="none"/>'; } },
    { id: 'umbrella', re: /umbrella/i, d: function () { return '<path d="M10 55 q45 -55 90 0z" fill="#E05A5A" stroke="' + INK + '" stroke-width="2"/><path d="M10 55 q11 -10 22 0 q11 -10 23 0 q11 -10 22 0 q11 -10 23 0" fill="#F4EBD9" stroke="' + INK + '" stroke-width="2"/><path d="M55 55 v38 q0 8 -8 6" stroke="' + INK + '" stroke-width="3" fill="none"/>'; } },
    { id: 'penguin', re: /penguin|antarctic|polar/i, d: function () { return '<ellipse cx="55" cy="58" rx="26" ry="36" fill="#222"/><ellipse cx="55" cy="64" rx="17" ry="27" fill="#FFFFFF"/><circle cx="48" cy="38" r="3" fill="#FFFFFF"/><circle cx="62" cy="38" r="3" fill="#FFFFFF"/><path d="M50 46 l5 6 l5 -6z" fill="#F28C28"/><path d="M42 94 h10 M58 94 h10" stroke="#F28C28" stroke-width="5"/><path d="M30 58 q-10 14 -4 22 M80 58 q10 14 4 22" stroke="#222" stroke-width="7" fill="none" stroke-linecap="round"/>'; } },
    { id: 'camel', re: /camel/i, d: function () { return '<path d="M14 66 q4 -20 20 -22 q8 -22 20 0 q10 -22 22 0 q14 0 16 -14 l8 0 l4 10 l-8 4 q-2 20 -14 24 v24 h-6 v-22 h-30 v22 h-6 v-24 q-14 -4 -16 -18 z" fill="#D9A25F"' + S2 + '/><circle cx="96" cy="34" r="2" fill="' + INK + '"/>'; } },
    { id: 'cactus', re: /desert|cactus|sahara|drought/i, d: function () { return '<path d="M50 95 v-60 q0 -10 8 -10 q8 0 8 10 v60z" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/><path d="M50 60 h-12 q-6 0 -6 -8 v-12 q0 -6 6 -6 q6 0 6 6 v10 h6" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/><path d="M66 70 h10 q6 0 6 -8 v-8 q0 -6 -6 -6 q-6 0 -6 6 v8 h-4" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/>'; } },
    { id: 'ufo', re: /alien|ufo|abduct|saucer|humming/i, d: function () { return '<path d="M20 70 L45 100 M90 70 L65 100" stroke="#FFF59D" stroke-width="10" opacity="0.5"/><ellipse cx="55" cy="58" rx="46" ry="13" fill="#9AA8B3" stroke="' + INK + '" stroke-width="2"/><path d="M33 52 q22 -34 44 0z" fill="#BDE7F7" stroke="' + INK + '" stroke-width="2"/><circle cx="30" cy="60" r="3" fill="#FFE07A"/><circle cx="55" cy="63" r="3" fill="#FFE07A"/><circle cx="80" cy="60" r="3" fill="#FFE07A"/>'; } },
    { id: 'rocket', re: /rocket|launched|houston|space station|astronaut|spaceship/i, d: function () { return '<path d="M55 6 q18 20 14 62 h-28 q-4 -42 14 -62z" fill="#F2F2F2"' + S2 + '/><circle cx="55" cy="36" r="8" fill="#7FC8F0"' + S2 + '/><path d="M41 54 l-14 20 h14z M69 54 l14 20 h-14z" fill="#D62828"' + S2 + '/><path d="M46 68 q9 30 18 0" fill="#F28C28"/><path d="M50 68 q5 18 10 0" fill="#FFD23F"/>'; } },
    { id: 'planet', re: /planet|mars|venus|black hole|universe/i, d: function () { return '<circle cx="55" cy="50" r="28" fill="#C97B4A"/><ellipse cx="55" cy="50" rx="48" ry="10" fill="none" stroke="#E8C18A" stroke-width="5" transform="rotate(-15 55 50)"/><circle cx="46" cy="42" r="6" fill="#A9603A" opacity="0.6"/>'; } },
    { id: 'trophy', re: /trophy|award|champion|crown|wins\b|winner|gold star|\brecord\b/i, d: function () { return '<path d="M35 20 h40 v20 q0 22 -20 26 q-20 -4 -20 -26z" fill="#F2C230" stroke="#B88A10" stroke-width="2"/><path d="M35 26 h-10 q0 16 12 16 M75 26 h10 q0 16 -12 16" fill="none" stroke="#B88A10" stroke-width="3"/><rect x="48" y="66" width="14" height="14" fill="#B88A10"/><rect x="36" y="80" width="38" height="8" fill="#7A5C3A"/><text x="55" y="45" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="bold" fill="#7A5C10">1</text>'; } },
    { id: 'hearts', re: /hearts|aortic/i, d: function () { return [[20, 30], [50, 20], [80, 32], [32, 62], [68, 62]].map(function (p) { return '<path transform="translate(' + (p[0] - 10) + ' ' + (p[1] - 8) + ')" d="M10 18 L2 9 a5 5 0 0 1 8 -6 a5 5 0 0 1 8 6z" fill="#E0475F" stroke="#A82B40" stroke-width="1.2"/>'; }).join(''); } },
    { id: 'towel', re: /towel|sauna|steam room/i, d: function () { return '<path d="M20 40 h70 v50 h-70z" fill="#7FC8F0"' + S2 + '/><path d="M20 40 h70 v12 h-70z" fill="#FFFFFF"' + S2 + '/><path d="M20 80 h70" stroke="#FFFFFF" stroke-width="4"/><path d="M36 30 q6 -8 0 -16 q-6 -8 0 -16 M56 30 q6 -8 0 -16 q-6 -8 0 -16 M76 30 q6 -8 0 -16 q-6 -8 0 -16" stroke="#9AA8B3" stroke-width="3" fill="none"/>'; } },
    { id: 'lifering', re: /lifeboat|rescue|flood|swamp|wetland|sos\b/i, d: function () { return '<circle cx="55" cy="52" r="38" fill="#FFFFFF"' + S2 + '/><circle cx="55" cy="52" r="18" fill="#7FC8F0"' + S2 + '/><path d="M55 14 v20 M55 70 v20 M17 52 h20 M73 52 h20" stroke="#D62828" stroke-width="12"/><circle cx="55" cy="52" r="38" fill="none"' + S2 + '/>'; } },
    { id: 'sock', re: /\bsocks?\b/i, d: function () { return '<path d="M40 8 h30 v50 q0 10 8 16 l12 8 q8 6 2 14 q-6 6 -16 2 l-30 -18 q-8 -6 -6 -16z" fill="#E58A9C"' + S2 + '/><path d="M40 8 h30 v12 h-30z" fill="#FFFFFF"' + S2 + '/><path d="M40 34 h30 M40 46 h30" stroke="#FFFFFF" stroke-width="4"/>'; } },
    { id: 'wellies', re: /wellies|boots|hiking/i, d: function () { return '<path d="M18 16 h22 v58 q0 8 8 8 h12 v12 h-42z" fill="#2E7D4F"' + S2 + '/><path d="M58 16 h22 v58 q0 8 8 8 h12 v12 h-42z" fill="#D62828"' + S2 + '/>'; } },
    { id: 'scarf', re: /scarf|jumper|sweater|jacket|hats? on/i, d: function () { return '<path d="M16 30 q39 24 78 0 v16 q-39 24 -78 0z" fill="#D84B4B"' + S2 + '/><path d="M70 46 l6 44 h16 l-8 -46z" fill="#D84B4B"' + S2 + '/><path d="M74 90 v8 M80 90 v8 M86 90 v8 M26 36 v12 M40 42 v12 M56 44 v12" stroke="#FFFFFF" stroke-width="3"/>'; } },
    { id: 'blanket', re: /blanket|duvet|nap\b|snooze|hibernat/i, d: function () { var q = ''; for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) q += '<rect x="' + (12 + i * 22) + '" y="' + (24 + j * 22) + '" width="22" height="22" fill="' + ['#E58A9C', '#7FC8F0', '#F2C230', '#9BC45A'][(i + j) % 4] + '" stroke="#FFFFFF" stroke-width="2"/>'; return q + '<rect x="12" y="24" width="88" height="66" fill="none"' + S2 + '/>'; } },
    { id: 'melon', re: /melon|rind/i, d: function () { return '<path d="M10 40 a45 45 0 0 0 90 0z" fill="#3D8E3A"' + S2 + '/><path d="M18 40 a37 37 0 0 0 74 0z" fill="#F07C7C"/>' + dots2([[40, 54], [55, 62], [70, 54], [48, 46], [62, 46]], '#222'); } },
    { id: 'lettuce', re: /lettuce|cabbage|salad|vegetable|veg\b|scraps/i, d: function () { return '<path d="M55 90 q-44 -6 -40 -40 q4 -30 40 -34 q36 4 40 34 q4 34 -40 40z" fill="#7CC24A"' + S2 + '/><path d="M55 88 v-64 M55 70 l-20 -16 M55 56 l18 -14 M55 76 l20 -12" stroke="#4E8C2A" stroke-width="3" fill="none"/>'; } },
    { id: 'cucumber', re: /cucumber/i, d: function () { return '<rect x="10" y="38" width="90" height="26" rx="13" fill="#3D8E3A"' + S2 + '/>' + dots2([[26, 46], [44, 56], [62, 46], [80, 56]], '#9BC45A') + '<circle cx="86" cy="76" r="14" fill="#CDE8A6" stroke="#3D8E3A" stroke-width="4"/>'; } },
    { id: 'carrot', re: /carrot/i, d: function () { return '<path d="M30 26 l56 56 q6 6 -2 4 l-66 -40 q-6 -14 12 -20z" fill="#F28C28"' + S2 + '/><path d="M26 26 q-10 -18 -2 -20 q6 8 6 18 q-4 -16 6 -18 q4 10 -2 20" fill="#6DB33F"/><path d="M40 44 l8 -2 M54 58 l8 -2" stroke="#C96A18" stroke-width="2"/>'; } },
    { id: 'pumpkin', re: /pumpkin/i, d: function () { return '<ellipse cx="55" cy="58" rx="42" ry="32" fill="#F28C28"' + S2 + '/><path d="M55 26 q-16 32 0 64 M55 26 q16 32 0 64 M30 34 q-10 24 4 50 M80 34 q10 24 -4 50" stroke="#C96A18" stroke-width="2" fill="none"/><path d="M52 26 q0 -14 8 -16" stroke="#4E8C2A" stroke-width="6" fill="none"/>'; } },
    { id: 'citrus', re: /citrus|orange peel|onion|acid/i, d: function () { return no('<circle cx="55" cy="52" r="26" fill="#F7A531"' + S2 + '/><path d="M55 26 v52 M29 52 h52 M37 34 l36 36 M73 34 l-36 36" stroke="#FFE6A6" stroke-width="2"/>'); } },
    { id: 'cocoon', re: /cocoon|hatch|baby worms/i, d: function () { return '<path d="M55 16 q30 18 0 70 q-30 -52 0 -70z" fill="#E6C65A"' + S2 + '/><path d="M55 16 v-6 M55 86 v6" stroke="' + INK + '" stroke-width="3"/><path d="M48 40 q7 6 14 0 M46 56 q9 6 18 0" stroke="#B89A2E" stroke-width="2" fill="none"/>'; } },
    { id: 'microscope', re: /bacteria|microbe|fungi|fungus|microscope|science desk|scientist/i, d: function () { return '<rect x="20" y="86" width="70" height="10" rx="3" fill="#555"' + S2 + '/><path d="M46 86 v-14 h24 v14" fill="#777"' + S2 + '/><path d="M40 70 l20 -50 l12 5 l-20 50z" fill="#9AA8B3"' + S2 + '/><rect x="56" y="14" width="18" height="10" transform="rotate(22 65 19)" fill="#333"/><rect x="30" y="70" width="50" height="6" fill="#555"/><circle cx="88" cy="40" r="8" fill="#9BC45A" opacity="0.8"/><circle cx="98" cy="54" r="5" fill="#E58A9C" opacity="0.8"/>'; } },
    { id: 'torch', re: /torch|flashlight|bright light|shine/i, d: function () { return '<path d="M8 60 l40 -10 v20z" fill="#FFF59D" opacity="0.9"/><rect x="48" y="48" width="50" height="24" rx="6" fill="#3E6280"' + S2 + '/><rect x="44" y="44" width="10" height="32" rx="3" fill="#9AA8B3"' + S2 + '/><rect x="70" y="54" width="10" height="6" fill="#F2C230"/>'; } },
    { id: 'kite', re: /kite/i, d: function () { return '<path d="M55 6 l26 34 l-26 40 l-26 -40z" fill="#E05A5A"' + S2 + '/><path d="M55 6 v74 M29 40 h52" stroke="' + INK + '" stroke-width="1.5"/><path d="M55 80 q-10 8 0 12 q10 4 -4 8" stroke="' + INK + '" stroke-width="2" fill="none"/>'; } },
    { id: 'ovenglove', re: /oven glove|well-done|cooking|cook\b/i, d: function () { return '<path d="M30 92 v-50 q0 -26 24 -26 q22 0 22 24 v12 l10 -10 q8 -4 10 4 l-14 20 v26z" fill="#D84B4B"' + S2 + '/><rect x="26" y="86" width="56" height="10" rx="3" fill="#F4EBD9"' + S2 + '/>'; } },
    { id: 'teacup', re: /cup of tea|teacup|\btea\b/i, d: function () { return '<path d="M22 44 h56 v14 q0 30 -28 30 q-28 0 -28 -30z" fill="#FFFFFF"' + S2 + '/><path d="M78 50 q16 0 14 14 q-2 10 -16 8" fill="none"' + S2 + '/><path d="M40 36 q6 -8 0 -16 M58 36 q6 -8 0 -16" stroke="#9AA8B3" stroke-width="3" fill="none"/><ellipse cx="50" cy="92" rx="36" ry="5" fill="#E8DCC0"' + S2 + '/>'; } },
    { id: 'icecube', re: /\bice\b|ice age|icicle/i, d: function () { return '<path d="M28 36 l26 -14 l30 12 v38 l-28 14 l-28 -14z" fill="#CFEFFF"' + S2 + '/><path d="M28 36 l28 12 l28 -14 M56 48 v38" fill="none"' + S2 + '/><path d="M36 44 l10 4" stroke="#FFFFFF" stroke-width="4"/>'; } },
    { id: 'fruitfly', re: /fruit fl|flies\b/i, d: function () { return [[30, 40], [70, 30], [55, 70]].map(function (p) { return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="9" ry="6" fill="#5C4329"/><circle cx="' + (p[0] + 9) + '" cy="' + p[1] + '" r="4" fill="#D62828"/><ellipse cx="' + (p[0] - 3) + '" cy="' + (p[1] - 8) + '" rx="8" ry="5" fill="#DCEFFB" opacity="0.85" stroke="#9AB2C4"/>'; }).join('') + '<path d="M20 60 q10 -10 20 0 M74 52 q10 -10 20 0" stroke="#9AA8B3" stroke-width="1.5" fill="none" stroke-dasharray="3 3"/>'; } },
    { id: 'mould', re: /mould|mold|fuzzy|fungus/i, d: function () { return '<ellipse cx="55" cy="70" rx="44" ry="18" fill="#C9A26B"' + S2 + '/>' + [[34, 60, 12], [54, 54, 16], [76, 60, 11], [44, 70, 9], [66, 72, 9]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="#E8F2E0" stroke="#9BC45A" stroke-width="2" stroke-dasharray="2 2"/>'; }).join(''); } },
    { id: 'signal', re: /wi-?fi|signal|dbm|radio silence|off the air|reporter|correspondent/i, d: function () { return [14, 28, 42, 56].map(function (r, i) { return '<path d="M' + (55 - r) + ' ' + (80 - r * 0.6) + ' q' + r + ' ' + (-r * 0.9) + ' ' + (2 * r) + ' 0" stroke="' + (i < 2 ? '#2E7DBC' : '#9AB2C4') + '" stroke-width="5" fill="none" stroke-linecap="round"/>'; }).join('') + '<circle cx="55" cy="82" r="6" fill="#2E7DBC"/>'; } },
    { id: 'scales', re: /weigh|grams/i, d: function () { return '<rect x="14" y="60" width="82" height="30" rx="6" fill="#EAF1F5"' + S2 + '/><rect x="34" y="68" width="42" height="14" fill="#9BE3B0"' + S2 + '/><path d="M20 58 h70 l-8 -10 h-54z" fill="#9AA8B3"' + S2 + '/><circle cx="55" cy="38" r="12" fill="#D84B4B"' + S2 + '/>'; } },
    { id: 'fan', re: /\bfan\b|air flow|breeze/i, d: function () { return '<circle cx="55" cy="50" r="38" fill="#EAF1F5" stroke="#7D8B96" stroke-width="3"/><g fill="#9AB2C4">' + [0, 120, 240].map(function (a) { return '<ellipse cx="55" cy="30" rx="10" ry="20" transform="rotate(' + a + ' 55 50)"/>'; }).join('') + '</g><circle cx="55" cy="50" r="6" fill="#7D8B96"/><path d="M90 30 q10 4 0 8 M95 45 q10 4 0 8" stroke="#9AB2C4" stroke-width="2" fill="none"/>'; } },
    { id: 'wrench', re: /re-?seat|fix\b|repair|wiggle/i, d: function () { return '<path d="M30 80 l35 -35 a16 16 0 1 0 -10 -10 l-35 35 a7 7 0 0 0 10 10z" fill="#9AA8B3" stroke="' + INK + '" stroke-width="2"/><path d="M68 18 l-6 10 l8 8 l10 -6" fill="#EAF1F5"/>'; } },
    { id: 'drops', re: /drip|droplet|condensation|dew\b|puddle/i, d: function () { return [[25, 20], [55, 45], [85, 15], [40, 75], [80, 70]].map(function (p) { return '<path d="M' + p[0] + ' ' + p[1] + ' q8 13 0 19 q-8 -6 0 -19z" fill="#7FC8F0" stroke="#3E8FBF" stroke-width="1.5"/>'; }).join(''); } },
    { id: 'glass', re: /drink|water glass|glasses|thirst/i, d: function () { return '<path d="M30 14 h50 l-6 80 h-38z" fill="#DCEFFB" fill-opacity="0.6"' + S2 + '/><path d="M33 44 h44 l-4 50 h-36z" fill="#7FC8F0"/><path d="M38 20 l4 60" stroke="#FFFFFF" stroke-width="3"/>'; } },
    { id: 'question', re: /impossible|nonsense|confused|fiction|baffled/i, d: function () { return '<text x="15" y="70" font-family="Georgia,serif" font-size="62" font-weight="bold" fill="#7A5CC2">?</text><text x="60" y="50" font-family="Georgia,serif" font-size="42" font-weight="bold" fill="#B08FE0">?</text><text x="80" y="90" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#7A5CC2">!</text>'; } },
    { id: 'snowflake', re: /snow|frost|blizzard/i, d: function () { var s = ''; [[30, 30, 14], [80, 55, 18], [40, 80, 10]].forEach(function (p) { for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; s += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + (p[0] + Math.cos(a) * p[2]).toFixed(1) + '" y2="' + (p[1] + Math.sin(a) * p[2]).toFixed(1) + '" stroke="#5B8DB8" stroke-width="2.5"/>'; } }); return s; } },
    { id: 'duck', re: /duck/i, d: function () { return '<ellipse cx="52" cy="64" rx="34" ry="20" fill="#FFD23F"' + S2 + '/><circle cx="76" cy="36" r="16" fill="#FFD23F"' + S2 + '/><path d="M90 36 l14 4 l-14 4z" fill="#F28C28"' + S2 + '/><circle cx="80" cy="32" r="2.5" fill="' + INK + '"/><path d="M34 60 q14 10 30 0" stroke="#E0B21F" stroke-width="3" fill="none"/>'; } },
    { id: 'sunglasses', re: /sunglasses|sunscreen|beach|seaside|holiday/i, d: function () { return '<path d="M10 40 h90" stroke="' + INK + '" stroke-width="4"/><path d="M14 40 h34 q0 26 -17 26 q-17 0 -17 -26z M62 40 h34 q0 26 -17 26 q-17 0 -17 -26z" fill="#222"/><path d="M20 46 l8 -2 M68 46 l8 -2" stroke="#7FC8F0" stroke-width="3"/>'; } },
    { id: 'trowel', re: /garden|harvest|plant/i, d: function () { return '<path d="M30 20 q-14 30 10 50 l14 -14 q-4 -30 -24 -36z" fill="#9AA8B3"' + S2 + '/><path d="M50 60 l34 30" stroke="#A57C52" stroke-width="10" stroke-linecap="round"/>'; } }
  ];
  function dots2(ps, c) { return ps.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="' + c + '"/>'; }).join(''); }
  var OBJ = {}; OBJECTS.forEach(function (o) { OBJ[o.id] = o; });

  /* sky things (a top corner); a background or style that already has one is not given another */
  var SKY = {
    sun: function () { var r = ''; for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; r += '<line x1="' + (55 + Math.cos(a) * 34).toFixed(1) + '" y1="' + (50 + Math.sin(a) * 34).toFixed(1) + '" x2="' + (55 + Math.cos(a) * 46).toFixed(1) + '" y2="' + (50 + Math.sin(a) * 46).toFixed(1) + '" stroke="#F2A51F" stroke-width="5" stroke-linecap="round"/>'; } return r + '<circle class="sunc" cx="55" cy="50" r="26" fill="#FFD23F" stroke="#F2A51F" stroke-width="3"/>'; },
    moon: function () { return '<path class="moonc" d="M50 14 a32 32 0 1 0 30 52 a26 26 0 1 1 -30 -52z" fill="#FFF3B0" stroke="#E0C860" stroke-width="2"/>'; },
    rain: function () { return '<g fill="#FFFFFF" stroke="#9AB2C4" stroke-width="2"><circle cx="35" cy="45" r="20"/><circle cx="60" cy="32" r="26"/><circle cx="85" cy="48" r="18"/><rect x="30" y="45" width="62" height="20" stroke="none"/></g>' + [30, 52, 74].map(function (x) { return '<line x1="' + x + '" y1="74" x2="' + (x - 5) + '" y2="90" stroke="#3E8FBF" stroke-width="3"/>'; }).join(''); },
    snow: function () { return '<g fill="#FFFFFF" stroke="#9AB2C4" stroke-width="2"><circle cx="35" cy="45" r="20"/><circle cx="60" cy="32" r="26"/><circle cx="85" cy="48" r="18"/><rect x="30" y="45" width="62" height="20" stroke="none"/></g>' + [[30, 80], [55, 88], [80, 78]].map(function (p) { return '<path d="M' + (p[0] - 5) + ' ' + p[1] + ' h10 M' + p[0] + ' ' + (p[1] - 5) + ' v10" stroke="#5B8DB8" stroke-width="2.5"/>'; }).join(''); }
  };
  var SUN_MOODS = { hot: 1, warm: 1, sunny: 1, parched: 1, thirsty: 1 };
  function skyFor(mood, text) {
    if (SUN_MOODS[mood]) return 'sun';
    if (mood === 'stormy' || mood === 'soggy') return 'rain';
    if (mood === 'cold') return 'snow';
    if (mood === 'sleepy') return 'moon';
    if (/\bsun(ny|light|shine)?\b|heatwave|sunbath/i.test(text)) return 'sun';
    if (/\bstorm|\brain(ing|y)?\b|showers/i.test(text)) return 'rain';
    if (/\bsnow|blizzard/i.test(text)) return 'snow';
    if (/\bnight|\bmoon/i.test(text)) return 'moon';
    return null;
  }
  // a place a story names leans the background
  var PLACES = [[/desert|sahara|camel|dust/i, 'desert'], [/space|planet|alien|ufo|houston|mars|venus|galaxy/i, 'space'], [/beach|seaside|holiday|sea\b/i, 'beach'],
    [/mountain|everest/i, 'mountains'], [/kitchen|menu|chef|recipe|buffet/i, 'kitchen'], [/radiator|heater/i, 'radiator'], [/window|classroom/i, 'classroom'],
    [/garden|plant|harvest/i, 'garden'], [/tunnel|underground|dig deeper/i, 'tunnels'], [/compost heap|hot compost|furnace|steam/i, 'compost'], [/frost|freez|ice/i, 'frost'],
    [/snow|polar|arctic|antarctic|penguin/i, 'snow'], [/swamp|flood|puddle|wetland|lake/i, 'puddle'], [/rain|storm/i, 'rain'], [/scien|lab\b|experiment|microscope/i, 'lab'], [/editor|newspaper|reporter/i, 'newsroom'], [/night|moon/i, 'night']];

  /* ---------------------------------------------------------------- what goes with each mood */
  var MOODS = {
    hot: { bg: ['desert', 'radiator', 'soil', 'meadow', 'compost', 'beach'], worm: ['sweaty', 'shock', 'cool'], prop: ['thermohot', 'fan', 'cactus', 'radiator', 'towel'] },
    warm: { bg: ['meadow', 'soil', 'beach', 'garden', 'radiator', 'desert'], worm: ['cool', 'happy', 'sweaty'], prop: ['thermohot', 'fan', 'sunglasses'] },
    happy: { bg: ['meadow', 'soil', 'newsroom', 'garden', 'tunnels', 'kitchen', 'classroom'], worm: ['happy', 'proud', 'reading', 'crowd'], prop: ['hearts', 'trophy', 'apple', 'banana', 'cocoon'] },
    cool: { bg: ['snow', 'frost', 'night', 'soil', 'mountains', 'classroom'], worm: ['shiver', 'sleepy', 'happy'], prop: ['thermocold', 'snowflake', 'scarf', 'blanket'] },
    cold: { bg: ['snow', 'frost', 'mountains', 'night'], worm: ['shiver', 'sleepy', 'sad'], prop: ['thermocold', 'scarf', 'penguin', 'icecube', 'blanket'] },
    missing: { bg: ['space', 'night', 'lab', 'tunnels', 'classroom'], worm: ['astronaut', 'detective', 'shock'], prop: ['ufo', 'question', 'wrench', 'signal', 'plug', 'magnifier', 'rocket'] },
    confused: { bg: ['lab', 'space', 'newsroom', 'classroom', 'tunnels'], worm: ['detective', 'shock', 'reading'], prop: ['question', 'wrench', 'magnifier', 'board', 'planet'] },
    soggy: { bg: ['puddle', 'rain', 'tunnels', 'beach'], worm: ['snorkel', 'sad', 'shock'], prop: ['umbrella', 'drops', 'lifering', 'wellies', 'duck'] },
    damp: { bg: ['rain', 'puddle', 'soil', 'garden', 'tunnels'], worm: ['snorkel', 'happy', 'sad'], prop: ['drops', 'umbrella', 'sponge', 'spray'] },
    thirsty: { bg: ['desert', 'soil', 'garden', 'radiator', 'meadow'], worm: ['sad', 'sweaty'], prop: ['cactus', 'spray', 'glass', 'sponge'] },
    parched: { bg: ['desert', 'meadow', 'radiator', 'beach'], worm: ['sad', 'sweaty', 'shock'], prop: ['cactus', 'thermohot', 'spray', 'glass', 'camel'] },
    stormy: { bg: ['rain', 'night', 'mountains', 'classroom', 'beach'], worm: ['shock', 'snorkel', 'reading'], prop: ['umbrella', 'barometer', 'kite', 'wellies'] },
    sunny: { bg: ['meadow', 'desert', 'beach', 'garden', 'mountains'], worm: ['cool', 'happy'], prop: ['trophy', 'sunglasses', 'kite'] },
    hungry: { bg: ['soil', 'newsroom', 'meadow', 'kitchen', 'garden', 'tunnels'], worm: ['sad', 'happy', 'crowd'], prop: ['apple', 'banana', 'carrot', 'lettuce', 'melon', 'pumpkin'] },
    full: { bg: ['soil', 'meadow', 'kitchen', 'compost', 'garden'], worm: ['proud', 'happy', 'sleepy'], prop: ['apple', 'hearts', 'pumpkin', 'lettuce', 'scales'] },
    curious: { bg: ['lab', 'newsroom', 'soil', 'classroom', 'tunnels', 'kitchen'], worm: ['detective', 'reading', 'shock'], prop: ['question', 'signal', 'microscope', 'magnifier', 'ruler'] },
    steamy: { bg: ['rain', 'compost', 'puddle', 'radiator', 'beach'], worm: ['sweaty', 'snorkel'], prop: ['towel', 'thermohot', 'drops', 'fan'] },
    panic: { bg: ['desert', 'space', 'rain', 'radiator', 'puddle'], worm: ['shock', 'crowd', 'sweaty'], prop: ['question', 'thermohot', 'hearts', 'lifering'] },
    sleepy: { bg: ['night', 'soil', 'tunnels', 'frost'], worm: ['sleepy', 'reading'], prop: ['hearts', 'signal', 'blanket'] },
    win: { bg: ['meadow', 'newsroom', 'night', 'classroom', 'garden'], worm: ['proud', 'cool', 'crowd'], prop: ['trophy', 'hearts', 'scales'] }
  };
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---------------------------------------------------------------- picture styles
     The same layers, drawn five ways. A style may add its own backdrop, restyle every shape (CSS in
     the picture, scoped to the style's class: presentation attributes give way to CSS), add filters
     (outline, glow, sketchy wobble, rock texture) and its own extras. The background always shows,
     in the style's own way (as line drawing, as glowing wireframe, scratched into rock), so pictures
     in one style still differ.
       cartoon   flat colours and outlines (as drawn)
       stick     black-and-white stick figures: every shape a sketchy black line on white
       sticker   gross-out trading sticker: thick black outlines, sickly saturated colours, slime,
                 flies and stink lines, inside a sticker-card border (an original look, no one's characters)
       neon      hyper-colour future: dark synthwave sky, glowing grid floor, the scene as neon wireframe;
                 a sunny picture gets the big striped synthwave sun instead of a corner sun
       cave      cave painting: red ochre and charcoal on rough rock */
  var STYLES = {
    cartoon: { css: '.st-cartoon .gross{display:none}' },
    stick: {
      bg: '<rect width="400" height="240" fill="#FFFFFF"/>',
      defs: '<filter id="st-sketch"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>',
      css: '.st-stick .gross,.st-stick .wd{display:none}.st-stick .bg{filter:url(#st-sketch)}.st-stick .bg *{fill:none!important;stroke:#111!important;stroke-width:1.3px!important;opacity:.5!important}' +
        '.st-stick .fg *{fill:none!important;stroke:#111!important;stroke-width:2.6px!important;stroke-linecap:round;stroke-linejoin:round;opacity:1!important}' +
        '.st-stick .fg .wh{fill:#fff!important}.st-stick .fg .wf circle{fill:#111!important}.st-stick .fg text{fill:#111!important;stroke:none!important}.st-stick .fg{filter:url(#st-sketch)}'
    },
    sticker: {
      defs: '<filter id="st-outline" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="3" result="d"/><feFlood flood-color="#111"/><feComposite in2="d" operator="in" result="o"/>' +
        '<feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
        '<filter id="st-sickly"><feColorMatrix type="hueRotate" values="55"/><feColorMatrix type="saturate" values="1.7"/></filter>',
      css: '.st-sticker .bg{filter:url(#st-sickly)}.st-sticker .fg{filter:url(#st-outline)}.st-sticker .wb{stroke:#9ACD32!important}.st-sticker .wh{fill:#9ACD32!important}.st-sticker .wd{stroke:#5E8C1E!important;opacity:.7!important}',
      over: '<rect x="5" y="5" width="390" height="230" rx="18" fill="none" stroke="#FF3EA5" stroke-width="10"/><rect x="12" y="12" width="376" height="216" rx="13" fill="none" stroke="#111" stroke-width="3"/>' +
        '<path d="M368 10 l5 10 l11 -3 l-5 10 l10 6 l-11 3 l2 11 l-10 -5 l-6 10 l-4 -11 l-11 2 l6 -9 l-9 -7 l11 -2 l-1 -11 l9 7z" fill="#FFE600" stroke="#111" stroke-width="2"/>'
    },
    neon: {
      bg: '<rect width="400" height="240" fill="url(#st-sky)"/><rect y="150" width="400" height="90" fill="#0D0221"/>' +
        [0, 1, 2, 3, 4, 5].map(function (i) { var y = 150 + Math.pow(i / 5, 1.8) * 90; return '<line x1="0" y1="' + y.toFixed(1) + '" x2="400" y2="' + y.toFixed(1) + '" stroke="#FF2E97" stroke-width="1.5" opacity="0.8"/>'; }).join('') +
        [-6, -4, -2, 0, 2, 4, 6].map(function (i) { return '<line x1="' + (200 + i * 14) + '" y1="150" x2="' + (200 + i * 90) + '" y2="240" stroke="#FF2E97" stroke-width="1.5" opacity="0.8"/>'; }).join(''),
      sun: '<circle class="sunc" cx="200" cy="138" r="62" fill="url(#st-sun)"/>' + [112, 122, 132, 142].map(function (y, i) { return '<rect x="130" y="' + y + '" width="140" height="' + (3 + i) + '" fill="#2A0845"/>'; }).join(''),
      defs: '<linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B0033"/><stop offset="0.7" stop-color="#3A0A5C"/><stop offset="1" stop-color="#8A1A6E"/></linearGradient>' +
        '<linearGradient id="st-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE600"/><stop offset="1" stop-color="#FF2E97"/></linearGradient>' +
        '<linearGradient id="st-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00F0FF"/><stop offset="0.5" stop-color="#E0FBFF"/><stop offset="1" stop-color="#B026FF"/></linearGradient>' +
        '<filter id="st-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
      css: '.st-neon .gross,.st-neon .bg .sunc{display:none}.st-neon .bg *{fill:none!important;stroke:#00F0FF!important;stroke-width:1.2px!important;opacity:.35!important}.st-neon .fg{filter:url(#st-glow)}' +
        '.st-neon .prop *,.st-neon .sky *{fill:none!important;stroke:#00F0FF!important;stroke-width:2.5px!important}.st-neon .prop text{fill:#00F0FF!important;stroke:none!important}.st-neon .sky .sunc{stroke:#FFE600!important}' +
        '.st-neon .wb{stroke:url(#st-chrome)!important}.st-neon .wd{stroke:#B026FF!important;opacity:.6!important}.st-neon .wh{fill:url(#st-chrome)!important}.st-neon .wband{stroke:#FF2E97!important}.st-neon .wf *{stroke:#0B0033!important}.st-neon .wf circle,.st-neon .wf ellipse,.st-neon .wf rect{fill:#0B0033!important}'
    },
    cave: {
      bg: '<rect width="400" height="240" fill="#B9875A" filter="url(#st-rock)"/><rect width="400" height="240" fill="#5A3A22" opacity="0.18"/>' +
        '<g fill="#7A2E14" opacity="0.55"><circle cx="40" cy="40" r="3"/><circle cx="52" cy="36" r="3"/><circle cx="64" cy="40" r="3"/><circle cx="350" cy="210" r="3"/><circle cx="362" cy="214" r="3"/></g>',
      defs: '<filter id="st-rock"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.05" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 0.73  0 0 0 0 0.53  0 0 0 0 0.35  0 0 0 0.9 0"/><feComposite in2="SourceGraphic" operator="in"/><feBlend in2="SourceGraphic" mode="multiply"/></filter>' +
        '<filter id="st-rough"><feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>',
      css: '.st-cave .gross,.st-cave .wd{display:none}.st-cave .bg{filter:url(#st-rough)}.st-cave .bg *{fill:none!important;stroke:#4A2E1C!important;stroke-width:2.2px!important;opacity:.4!important}' +
        '.st-cave .fg{filter:url(#st-rough);opacity:.88}.st-cave .fg *{stroke:none!important;fill:#3B2A20!important}.st-cave .sky *,.st-cave .sky .sunc{fill:#B3401E!important}' +
        '.st-cave .wb{stroke:#8B2E16!important;fill:none!important}.st-cave .wh{fill:#8B2E16!important}.st-cave .wband{stroke:#3B2A20!important;fill:none!important}.st-cave .wf circle,.st-cave .wf ellipse{fill:#E8D3B0!important}.st-cave .wf path{stroke:#E8D3B0!important;fill:none!important}'
    }
  };
  var STYLE_NAMES = Object.keys(STYLES);

  /* ---------------------------------------------------------------- choosing
     The candidates come in an order set by the seed; with a page memory the least-used comes first,
     so a page runs through its choices before it repeats one. */
  function choose(list, h, kind, used) {
    var n = list.length, best = null, bestUse = Infinity;
    for (var i = 0; i < n; i++) {
      var c = list[(h + i) % n], u = used ? (used[kind][c] || 0) : 0;
      if (u < bestUse) { best = c; bestUse = u; }
    }
    return best;
  }
  function note(used, kind, c) { if (used && c) used[kind][c] = (used[kind][c] || 0) + 1; }
  /* the things a story's words mention, in the order they come */
  function mentions(text) {
    var out = [];
    OBJECTS.forEach(function (o) { var m = o.re.exec(text || ''); if (m) out.push([m.index, o.id]); });
    return out.sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
  }
  function placeOf(text) { for (var i = 0; i < PLACES.length; i++) if (PLACES[i][0].test(text || '')) return PLACES[i][1]; return null; }

  /* a scene: background and sky (a comic strip asks for one and draws every panel in it) */
  function scene(mood, seed, opts) {
    opts = opts || {};
    var M = MOODS[mood] || MOODS.happy, h = hash(seed + '|' + mood), text = opts.text || '', used = opts.used;
    var sky = skyFor(mood, text);
    var bgs = M.bg.filter(function (b) { return !(sky === 'sun' && BG[b].night) && !(sky === 'moon' && !BG[b].night && !BG[b].indoor && BG[b].has.indexOf('sun') >= 0); });
    if (!bgs.length) bgs = M.bg;
    var place = placeOf(text);
    var bg = place && !(sky === 'sun' && BG[place].night) && (!used || !used.bg[place]) ? place : choose(bgs, h, 'bg', used);
    note(used, 'bg', bg);
    return { mood: mood, bg: bg, sky: sky };
  }

  /* the picture for a mood */
  News.art = function (mood, seed, opts) {
    opts = opts || {};
    var M = MOODS[mood] || MOODS.happy, h = hash(seed + '|' + mood), used = opts.used, text = opts.text || '';
    var sc = opts.scene || scene(mood, seed, opts);
    var st = STYLES[opts.style] ? opts.style : 'cartoon', S = STYLES[st];
    var label = opts.label ? ' aria-label="' + String(opts.label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true"';

    // the things the story mentions: the first not yet on the page (or the least used)
    var said = mentions(text), obj = null;
    if (said.length) obj = choose(said, 0, 'obj', used);
    // an object alone (no worm) or a worm with an object: a page takes turns; a lone picture by its seed
    var hero = !!obj && (used ? (used.hero || 0) <= (used.worm_pics || 0) : (h >>> 7) % 2 === 0);
    if (opts.hero === false) hero = false;
    if (opts.hero === true && obj) hero = true;
    if (!obj) obj = choose(M.prop, h >>> 9, 'obj', used);
    note(used, 'obj', obj);
    if (used) { if (hero) used.hero = (used.hero || 0) + 1; else used.worm_pics = (used.worm_pics || 0) + 1; }

    // sky: one sun at most; a background or style that has the sky thing already is not given another
    // (a style with its own sun, neon, hides the background's sun and shows its own when the picture wants one)
    var has = (BG[sc.bg].has || []).filter(function (x) { return !(S.sun && x === 'sun'); }), sunBig = '';
    if (sc.sky === 'sun' && S.sun) { sunBig = S.sun; has.push('sun'); }
    var sky = sc.sky && has.indexOf(sc.sky) < 0 && !(sc.sky === 'rain' && obj === 'umbrella' && !hero) ? sc.sky : null;
    // the backgrounds that draw a sun draw it top right: the object goes top left there
    var right = BG[sc.bg].has.indexOf('sun') >= 0 && !S.sun ? false : (h >>> 13) % 2 === 0;
    var objX = right ? 280 : 14, skyX = right ? 14 : 280;

    var fg;
    if (hero) {
      var wm = (h >>> 5) % 3 === 0 ? '<g class="worm">' + worm({ x: right ? 70 : 330, y: 214, s: 0.34, face: 'happy', flip: !right }) + '</g>' : '';
      fg = '<g class="prop" transform="translate(95 28) scale(1.9)">' + OBJ[obj].d() + '</g>' + wm;
      skyX = right ? 290 : 4;
    } else {
      var wk = choose(M.worm, h >>> 4, 'worm', used); note(used, 'worm', wk);
      fg = '<g class="prop" transform="translate(' + objX + ' 6)">' + OBJ[obj].d() + '</g><g class="worm">' + WORMS[wk]() + '</g>';
    }
    var skyG = sky ? '<g class="sky" transform="translate(' + skyX + ' 4) scale(0.85)">' + SKY[sky]() + '</g>' : '';
    return '<svg class="newsart st-' + st + '" data-bg="' + sc.bg + '" data-obj="' + obj + '" data-hero="' + (hero ? 1 : 0) + '" data-sky="' + (sky || (has.indexOf(sc.sky) >= 0 ? sc.sky + '-bg' : '')) + '" viewBox="0 0 ' + W + ' ' + H + '" role="img"' + label + ' xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">' +
      '<defs>' + (S.defs || '') + '<style>' + S.css + '</style></defs>' + (S.bg || '') + sunBig +
      '<g class="bg">' + BG[sc.bg].d() + '</g><g class="fg">' + skyG + fg + '</g>' + (S.over || '') + '</svg>';
  };
  News.art.page = function () { return { bg: {}, worm: {}, obj: {}, hero: 0, worm_pics: 0 }; };
  News.art.scene = scene;
  News.art.mentions = mentions;
  News.art.styles = STYLE_NAMES;
  News.art.objects = OBJECTS.map(function (o) { return o.id; });
  News.art.layers = { bg: Object.keys(BG), worm: Object.keys(WORMS), obj: News.art.objects, sky: Object.keys(SKY), moods: Object.keys(MOODS) };
  // how many different pictures: per mood, background x (worm x object x side + object alone), each in every style
  News.art.combos = function () { var n = 0; Object.keys(MOODS).forEach(function (k) { var M = MOODS[k]; n += M.bg.length * (M.worm.length * OBJECTS.length * 2 + OBJECTS.length * 2); }); return n * STYLE_NAMES.length; };
  if (typeof module !== 'undefined' && module.exports) module.exports = News;
})(typeof window !== 'undefined' ? window : globalThis);
