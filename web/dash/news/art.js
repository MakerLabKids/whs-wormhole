/* Newsroom art: pictures made of three layers, so a few drawings make a great many pictures.
     background (the whole frame) x worm (the lower middle) x prop (one top corner)
   Each layer is drawn for its own region, so any background, worm and prop can go together without
   odd overlaps. A story's mood (news/engine.js) narrows each layer to the ones that fit; the story's
   id and the day pick among them, so a story keeps its picture all day.
   News.art(mood, seed, opts) -> an <svg> string (viewBox 0 0 400 240).
   Feature pictures (finished art, AI or hand-drawn) dropped in news/art/features/ and listed in
   news/art/features.json are used for covers when one fits the mood: see news/art/PROMPTS.md. */
(function (root) {
  'use strict';
  var News = root.News = root.News || {};
  var W = 400, H = 240;
  var PINK = '#E58A9C', PINK_D = '#C96F82', INK = '#2B1D14';

  /* ---------------------------------------------------------------- backgrounds (whole frame) */
  var BG = {
    soil: function () {
      return '<rect width="400" height="240" fill="#D9C7A7"/><rect y="70" width="400" height="170" fill="#8D5A3B"/><rect y="150" width="400" height="90" fill="#6E4329"/>' +
        dots(14, '#5A3520', 70, 230, 3) + '<path d="M0 70 Q100 58 200 70 T400 70" fill="none" stroke="#5C3A24" stroke-width="3"/>';
    },
    desert: function () {
      return '<rect width="400" height="240" fill="#FBE3A2"/><circle cx="330" cy="50" r="70" fill="#FFF3C4" opacity="0.6"/>' +
        '<path d="M0 150 Q80 110 170 150 T400 140 V240 H0Z" fill="#E7B862"/><path d="M0 190 Q120 160 240 195 T400 185 V240 H0Z" fill="#D49A44"/>' +
        '<path d="M40 120 q10 -6 20 0 M80 110 q10 -6 20 0" stroke="#E9A23B" stroke-width="2" fill="none" opacity="0.6"/>';
    },
    rain: function () {
      var r = ''; for (var i = 0; i < 26; i++) { var x = (i * 37) % 400, y = (i * 53) % 120; r += '<line x1="' + x + '" y1="' + y + '" x2="' + (x - 6) + '" y2="' + (y + 16) + '" stroke="#7FA8C9" stroke-width="2"/>'; }
      return '<rect width="400" height="240" fill="#9FB4C4"/>' + r + '<rect y="160" width="400" height="80" fill="#6E4329"/><ellipse cx="120" cy="170" rx="60" ry="8" fill="#7FA8C9" opacity="0.7"/><ellipse cx="300" cy="180" rx="45" ry="6" fill="#7FA8C9" opacity="0.7"/>';
    },
    snow: function () {
      return '<rect width="400" height="240" fill="#DCE8F2"/>' + dots(30, '#FFFFFF', 0, 150, 3) +
        '<path d="M0 160 Q100 140 200 160 T400 155 V240 H0Z" fill="#FFFFFF"/><path d="M0 200 Q150 185 300 205 T400 200 V240 H0Z" fill="#EEF4F9"/>';
    },
    night: function () {
      return '<rect width="400" height="240" fill="#1F2A4D"/>' + dots(24, '#FFF7CC', 0, 120, 1.6) +
        '<circle cx="60" cy="45" r="22" fill="#FFF3B0"/><circle cx="70" cy="40" r="20" fill="#1F2A4D"/><rect y="170" width="400" height="70" fill="#3B2A1E"/>';
    },
    space: function () {
      return '<rect width="400" height="240" fill="#0B0F24"/>' + dots(40, '#FFFFFF', 0, 240, 1.4) +
        '<circle cx="320" cy="190" r="70" fill="#C97B4A"/><ellipse cx="320" cy="190" rx="110" ry="16" fill="none" stroke="#E8C18A" stroke-width="5" transform="rotate(-12 320 190)"/>' +
        '<circle cx="300" cy="170" r="10" fill="#A9603A" opacity="0.6"/><circle cx="345" cy="205" r="14" fill="#A9603A" opacity="0.5"/>';
    },
    lab: function () {
      var t = ''; for (var x = 0; x < 400; x += 40) t += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="150" stroke="#C9D6DF" stroke-width="1"/>';
      for (var y = 0; y < 150; y += 40) t += '<line x1="0" y1="' + y + '" x2="400" y2="' + y + '" stroke="#C9D6DF" stroke-width="1"/>';
      return '<rect width="400" height="240" fill="#EAF1F5"/>' + t + '<rect y="150" width="400" height="90" fill="#9AA8B3"/><rect y="150" width="400" height="8" fill="#7D8B96"/>';
    },
    newsroom: function () {
      return '<rect width="400" height="240" fill="#F4EBD9"/><rect x="20" y="20" width="110" height="70" fill="#fff" stroke="#bfae8f"/>' +
        lines(28, 32, 90, 6, '#bfae8f') + '<rect x="270" y="30" width="100" height="60" fill="#fff" stroke="#bfae8f"/>' + lines(278, 40, 84, 5, '#bfae8f') +
        '<rect y="165" width="400" height="75" fill="#A57C52"/><rect y="165" width="400" height="6" fill="#8A6640"/>';
    },
    meadow: function () {
      var g = ''; for (var i = 0; i < 40; i++) { var x = i * 10 + (i % 3) * 2; g += '<path d="M' + x + ' 160 l3 -12 l3 12" fill="#5E9E3A"/>'; }
      return '<rect width="400" height="240" fill="#BFE3F2"/><circle cx="340" cy="45" r="24" fill="#FFE07A"/><path d="M0 160 Q200 140 400 160 V240 H0Z" fill="#7CB342"/>' + g + '<rect y="190" width="400" height="50" fill="#6E4329"/>';
    },
    puddle: function () {
      return '<rect width="400" height="240" fill="#B9D7E6"/><rect y="130" width="400" height="110" fill="#6E4329"/><ellipse cx="200" cy="190" rx="170" ry="34" fill="#6FA6C9"/>' +
        '<ellipse cx="160" cy="182" rx="40" ry="5" fill="#9CC4DD"/><ellipse cx="250" cy="196" rx="30" ry="4" fill="#9CC4DD"/>';
    }
  };
  function dots(n, c, y0, y1, r) { var s = ''; for (var i = 0; i < n; i++) { var x = (i * 97 + 31) % 400, y = y0 + ((i * 61 + 17) % Math.max(1, y1 - y0)); s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r * (0.6 + (i % 3) * 0.3)).toFixed(1) + '" fill="' + c + '"/>'; } return s; }
  function lines(x, y, w, n, c) { var s = ''; for (var i = 0; i < n; i++) s += '<line x1="' + x + '" y1="' + (y + i * 9) + '" x2="' + (x + w * (i % 2 ? 0.7 : 1)) + '" y2="' + (y + i * 9) + '" stroke="' + c + '" stroke-width="3"/>'; return s; }

  /* ---------------------------------------------------------------- worms (lower middle: x 90-310, y 120-230) */
  function worm(o) {
    o = o || {};
    var x = o.x || 200, y = o.y || 190, s = o.s || 1, col = o.col || PINK, flip = o.flip ? -1 : 1;
    // (class names: the picture styles restyle each part: wb body, wd its segments, wband the clitellum, wh head, wf face)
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

  /* ---------------------------------------------------------------- props (a top corner: 110 x 100) */
  var PROPS = {
    sun: function () { var r = ''; for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; r += '<line x1="' + (55 + Math.cos(a) * 34).toFixed(1) + '" y1="' + (50 + Math.sin(a) * 34).toFixed(1) + '" x2="' + (55 + Math.cos(a) * 46).toFixed(1) + '" y2="' + (50 + Math.sin(a) * 46).toFixed(1) + '" stroke="#F2A51F" stroke-width="5" stroke-linecap="round"/>'; } return r + '<circle cx="55" cy="50" r="26" fill="#FFD23F" stroke="#F2A51F" stroke-width="3"/>'; },
    thermohot: function () { return thermo('#D84B4B', 0.9); },
    thermocold: function () { return thermo('#3E8FBF', 0.18); },
    cloud: function () { return '<g fill="#fff" stroke="#9AB2C4" stroke-width="2"><circle cx="35" cy="55" r="20"/><circle cx="60" cy="42" r="26"/><circle cx="85" cy="58" r="18"/><rect x="30" y="55" width="62" height="20" stroke="none"/></g>' + [30, 52, 74].map(function (x) { return '<line x1="' + x + '" y1="84" x2="' + (x - 5) + '" y2="98" stroke="#3E8FBF" stroke-width="3"/>'; }).join(''); },
    snowflake: function () { var s = ''; [[30, 30, 14], [80, 55, 18], [40, 80, 10]].forEach(function (p) { for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; s += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + (p[0] + Math.cos(a) * p[2]).toFixed(1) + '" y2="' + (p[1] + Math.sin(a) * p[2]).toFixed(1) + '" stroke="#5B8DB8" stroke-width="2.5"/>'; } }); return s; },
    drops: function () { return [[25, 20], [55, 45], [85, 15], [40, 75], [80, 70]].map(function (p) { return '<path d="M' + p[0] + ' ' + p[1] + ' q8 13 0 19 q-8 -6 0 -19z" fill="#7FC8F0" stroke="#3E8FBF" stroke-width="1.5"/>'; }).join(''); },
    question: function () { return '<text x="15" y="70" font-family="Georgia,serif" font-size="62" font-weight="bold" fill="#7A5CC2">?</text><text x="60" y="50" font-family="Georgia,serif" font-size="42" font-weight="bold" fill="#B08FE0">?</text><text x="80" y="90" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#7A5CC2">!</text>'; },
    ufo: function () { return '<path d="M20 70 L45 100 M90 70 L65 100" stroke="#FFF59D" stroke-width="10" opacity="0.5"/><ellipse cx="55" cy="58" rx="46" ry="13" fill="#9AA8B3" stroke="' + INK + '" stroke-width="2"/><path d="M33 52 q22 -34 44 0z" fill="#BDE7F7" stroke="' + INK + '" stroke-width="2"/><circle cx="30" cy="60" r="3" fill="#FFE07A"/><circle cx="55" cy="63" r="3" fill="#FFE07A"/><circle cx="80" cy="60" r="3" fill="#FFE07A"/>'; },
    trophy: function () { return '<path d="M35 20 h40 v20 q0 22 -20 26 q-20 -4 -20 -26z" fill="#F2C230" stroke="#B88A10" stroke-width="2"/><path d="M35 26 h-10 q0 16 12 16 M75 26 h10 q0 16 -12 16" fill="none" stroke="#B88A10" stroke-width="3"/><rect x="48" y="66" width="14" height="14" fill="#B88A10"/><rect x="36" y="80" width="38" height="8" fill="#7A5C3A"/><text x="55" y="45" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="bold" fill="#7A5C10">1</text>'; },
    hearts: function () { return [[20, 30], [50, 20], [80, 32], [32, 62], [68, 62]].map(function (p) { return '<path d="M' + p[0] + ' ' + (p[1] + 6) + ' q-10 -12 0 -16 q10 4 0 16 q10 -12 0 -16" fill="none"/><path transform="translate(' + (p[0] - 10) + ' ' + (p[1] - 8) + ')" d="M10 18 L2 9 a5 5 0 0 1 8 -6 a5 5 0 0 1 8 6z" fill="#E0475F" stroke="#A82B40" stroke-width="1.2"/>'; }).join(''); },
    apple: function () { return '<path d="M55 30 q-30 -10 -32 22 q0 30 32 36 q32 -6 32 -36 q-2 -32 -32 -22z" fill="#D84B4B" stroke="#8E2525" stroke-width="2"/><path d="M55 30 q2 -14 10 -18" stroke="#5C4329" stroke-width="3" fill="none"/><path d="M60 18 q14 -8 20 4 q-12 6 -20 -4z" fill="#6DB33F"/><path d="M78 56 a9 9 0 1 1 0 14 a6 6 0 1 0 0 -14z" fill="#F4EBD9"/>'; },
    umbrella: function () { return '<path d="M10 55 q45 -55 90 0z" fill="#E05A5A" stroke="' + INK + '" stroke-width="2"/><path d="M10 55 q11 -10 22 0 q11 -10 23 0 q11 -10 22 0 q11 -10 23 0" fill="#F4EBD9" stroke="' + INK + '" stroke-width="2"/><path d="M55 55 v38 q0 8 -8 6" stroke="' + INK + '" stroke-width="3" fill="none"/>'; },
    fan: function () { return '<circle cx="55" cy="50" r="38" fill="#EAF1F5" stroke="#7D8B96" stroke-width="3"/><g fill="#9AB2C4">' + [0, 120, 240].map(function (a) { return '<ellipse cx="55" cy="30" rx="10" ry="20" transform="rotate(' + a + ' 55 50)"/>'; }).join('') + '</g><circle cx="55" cy="50" r="6" fill="#7D8B96"/><path d="M90 30 q10 4 0 8 M95 45 q10 4 0 8" stroke="#9AB2C4" stroke-width="2" fill="none"/>'; },
    cactus: function () { return '<path d="M50 95 v-60 q0 -10 8 -10 q8 0 8 10 v60z" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/><path d="M50 60 h-12 q-6 0 -6 -8 v-12 q0 -6 6 -6 q6 0 6 6 v10 h6" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/><path d="M66 70 h10 q6 0 6 -8 v-8 q0 -6 -6 -6 q-6 0 -6 6 v8 h-4" fill="#5E9E3A" stroke="#3D6E22" stroke-width="2"/>'; },
    wrench: function () { return '<path d="M30 80 l35 -35 a16 16 0 1 0 -10 -10 l-35 35 a7 7 0 0 0 10 10z" fill="#9AA8B3" stroke="' + INK + '" stroke-width="2"/><path d="M68 18 l-6 10 l8 8 l10 -6" fill="#EAF1F5"/>'; },
    signal: function () { return [14, 28, 42, 56].map(function (r, i) { return '<path d="M' + (55 - r) + ' ' + (80 - r * 0.6) + ' q' + r + ' ' + (-r * 0.9) + ' ' + (2 * r) + ' 0" stroke="' + (i < 2 ? '#2E7DBC' : '#9AB2C4') + '" stroke-width="5" fill="none" stroke-linecap="round"/>'; }).join('') + '<circle cx="55" cy="82" r="6" fill="#2E7DBC"/>'; }
  };
  function thermo(c, f) {
    return '<rect x="45" y="10" width="20" height="70" rx="10" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><rect x="50" y="' + (75 - 60 * f).toFixed(0) + '" width="10" height="' + (60 * f + 5).toFixed(0) + '" fill="' + c + '"/><circle cx="55" cy="85" r="14" fill="' + c + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      [20, 35, 50, 65].map(function (y) { return '<line x1="65" y1="' + y + '" x2="72" y2="' + y + '" stroke="' + INK + '" stroke-width="2"/>'; }).join('');
  }

  /* ---------------------------------------------------------------- what goes with each mood */
  var MOODS = {
    hot: { bg: ['desert', 'soil', 'meadow'], worm: ['sweaty', 'shock', 'cool'], prop: ['sun', 'thermohot', 'fan', 'cactus'] },
    warm: { bg: ['meadow', 'soil', 'desert'], worm: ['cool', 'happy', 'sweaty'], prop: ['sun', 'thermohot', 'fan'] },
    happy: { bg: ['meadow', 'soil', 'newsroom', 'night'], worm: ['happy', 'proud', 'reading', 'crowd'], prop: ['hearts', 'trophy', 'apple', 'sun'] },
    cool: { bg: ['snow', 'night', 'soil'], worm: ['shiver', 'sleepy', 'happy'], prop: ['thermocold', 'snowflake'] },
    cold: { bg: ['snow', 'night'], worm: ['shiver', 'sleepy', 'sad'], prop: ['thermocold', 'snowflake'] },
    missing: { bg: ['space', 'night', 'lab'], worm: ['astronaut', 'detective', 'shock'], prop: ['ufo', 'question', 'wrench', 'signal'] },
    confused: { bg: ['lab', 'space', 'newsroom'], worm: ['detective', 'shock', 'reading'], prop: ['question', 'wrench', 'ufo'] },
    soggy: { bg: ['puddle', 'rain'], worm: ['snorkel', 'sad', 'shock'], prop: ['umbrella', 'drops', 'cloud'] },
    damp: { bg: ['rain', 'puddle', 'soil'], worm: ['snorkel', 'happy', 'sad'], prop: ['drops', 'umbrella'] },
    thirsty: { bg: ['desert', 'soil'], worm: ['sad', 'sweaty'], prop: ['cactus', 'sun', 'drops'] },
    parched: { bg: ['desert'], worm: ['sad', 'sweaty', 'shock'], prop: ['cactus', 'sun', 'thermohot'] },
    stormy: { bg: ['rain', 'night'], worm: ['shock', 'snorkel', 'reading'], prop: ['cloud', 'umbrella'] },
    sunny: { bg: ['meadow', 'desert'], worm: ['cool', 'happy'], prop: ['sun', 'trophy'] },
    hungry: { bg: ['soil', 'newsroom', 'meadow'], worm: ['sad', 'happy', 'crowd'], prop: ['apple'] },
    full: { bg: ['soil', 'meadow'], worm: ['proud', 'happy', 'sleepy'], prop: ['apple', 'hearts'] },
    curious: { bg: ['lab', 'newsroom', 'soil'], worm: ['detective', 'reading', 'shock'], prop: ['question', 'signal'] },
    steamy: { bg: ['rain', 'desert', 'puddle'], worm: ['sweaty', 'snorkel'], prop: ['cloud', 'thermohot', 'drops'] },
    panic: { bg: ['desert', 'space', 'rain'], worm: ['shock', 'crowd', 'sweaty'], prop: ['question', 'thermohot', 'hearts'] },
    sleepy: { bg: ['night', 'soil'], worm: ['sleepy', 'reading'], prop: ['hearts', 'signal'] },
    win: { bg: ['meadow', 'newsroom', 'night'], worm: ['proud', 'cool', 'crowd'], prop: ['trophy', 'hearts'] }
  };
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---------------------------------------------------------------- picture styles
     The same three layers, drawn five ways. A style may replace the background, restyle every shape
     (CSS in the picture, scoped to the style's class: presentation attributes give way to CSS), add
     filters (outline, glow, sketchy wobble, rock texture) and add its own extras.
       cartoon   flat colours and outlines (as drawn)
       stick     black-and-white stick figures: no background, every shape a sketchy black line
       sticker   gross-out trading sticker: thick black outlines, sickly saturated colours, slime,
                 flies and stink lines, inside a sticker-card border (an original look, no one's characters)
       neon      hyper-colour future: synthwave sky, glowing grid floor, chrome-and-neon glowing shapes
       cave      cave painting: red ochre and charcoal on rough rock */
  var STYLES = {
    cartoon: { css: '.st-cartoon .gross{display:none}' },
    stick: {
      bg: '<rect width="400" height="240" fill="#FFFFFF"/><path d="M6 214 q60 -6 120 2 t130 -3 t140 4" stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M30 226 l10 -6 M140 228 l8 -5 M300 226 l9 -6" stroke="#111" stroke-width="1.6"/>',
      defs: '<filter id="st-sketch"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>',
      css: '.st-stick .bg,.st-stick .gross,.st-stick .wd{display:none}.st-stick .fg *{fill:none!important;stroke:#111!important;stroke-width:2.6px!important;stroke-linecap:round;stroke-linejoin:round;opacity:1!important}' +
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
      bg: '<rect width="400" height="240" fill="url(#st-sky)"/><circle cx="200" cy="128" r="62" fill="url(#st-sun)"/>' +
        [104, 114, 124, 134].map(function (y, i) { return '<rect x="130" y="' + y + '" width="140" height="' + (3 + i) + '" fill="#2A0845"/>'; }).join('') +
        '<rect y="140" width="400" height="100" fill="#0D0221"/>' +
        [0, 1, 2, 3, 4, 5, 6].map(function (i) { var y = 140 + Math.pow(i / 6, 1.8) * 100; return '<line x1="0" y1="' + y.toFixed(1) + '" x2="400" y2="' + y.toFixed(1) + '" stroke="#FF2E97" stroke-width="1.5" opacity="0.8"/>'; }).join('') +
        [-6, -4, -2, 0, 2, 4, 6].map(function (i) { return '<line x1="' + (200 + i * 14) + '" y1="140" x2="' + (200 + i * 90) + '" y2="240" stroke="#FF2E97" stroke-width="1.5" opacity="0.8"/>'; }).join(''),
      defs: '<linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B0033"/><stop offset="0.7" stop-color="#6A0572"/><stop offset="1" stop-color="#FF2E97"/></linearGradient>' +
        '<linearGradient id="st-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE600"/><stop offset="1" stop-color="#FF2E97"/></linearGradient>' +
        '<linearGradient id="st-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00F0FF"/><stop offset="0.5" stop-color="#E0FBFF"/><stop offset="1" stop-color="#B026FF"/></linearGradient>' +
        '<filter id="st-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
      css: '.st-neon .bg,.st-neon .gross{display:none}.st-neon .fg{filter:url(#st-glow)}.st-neon .prop *{fill:none!important;stroke:#00F0FF!important;stroke-width:2.5px!important}.st-neon .prop text{fill:#00F0FF!important;stroke:none!important}' +
        '.st-neon .wb{stroke:url(#st-chrome)!important}.st-neon .wd{stroke:#B026FF!important;opacity:.6!important}.st-neon .wh{fill:url(#st-chrome)!important}.st-neon .wband{stroke:#FF2E97!important}.st-neon .wf *{stroke:#0B0033!important}.st-neon .wf circle,.st-neon .wf ellipse,.st-neon .wf rect{fill:#0B0033!important}'
    },
    cave: {
      bg: '<rect width="400" height="240" fill="#B9875A" filter="url(#st-rock)"/><rect width="400" height="240" fill="#5A3A22" opacity="0.18"/>' +
        '<g fill="#7A2E14" opacity="0.55"><circle cx="40" cy="40" r="3"/><circle cx="52" cy="36" r="3"/><circle cx="64" cy="40" r="3"/><circle cx="350" cy="210" r="3"/><circle cx="362" cy="214" r="3"/></g>' +
        '<path d="M20 200 l16 -14 l16 14 M300 40 l12 -10 l12 10 l12 -10" stroke="#3B2A20" stroke-width="3" fill="none" opacity="0.6"/>',
      defs: '<filter id="st-rock"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.05" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 0.73  0 0 0 0 0.53  0 0 0 0 0.35  0 0 0 0.9 0"/><feComposite in2="SourceGraphic" operator="in"/><feBlend in2="SourceGraphic" mode="multiply"/></filter>' +
        '<filter id="st-rough"><feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>',
      css: '.st-cave .bg,.st-cave .gross,.st-cave .wd{display:none}.st-cave .fg{filter:url(#st-rough);opacity:.88}.st-cave .fg *{stroke:none!important;fill:#3B2A20!important}' +
        '.st-cave .wb{stroke:#8B2E16!important;fill:none!important}.st-cave .wh{fill:#8B2E16!important}.st-cave .wband{stroke:#3B2A20!important;fill:none!important}.st-cave .wf circle,.st-cave .wf ellipse{fill:#E8D3B0!important}.st-cave .wf path{stroke:#E8D3B0!important;fill:none!important}'
    }
  };
  var STYLE_NAMES = Object.keys(STYLES);

  /* the picture for a mood: seed (a story id and the day) picks one background, worm and prop; opts.style its look */
  News.art = function (mood, seed, opts) {
    opts = opts || {};
    var M = MOODS[mood] || MOODS.happy, h = hash(seed + '|' + mood);
    var bg = M.bg[h % M.bg.length], wm = M.worm[(h >>> 4) % M.worm.length], pr = M.prop[(h >>> 9) % M.prop.length];
    var right = (h >>> 13) % 2 === 0, px = right ? 280 : 14;
    var st = STYLES[opts.style] ? opts.style : 'cartoon', S = STYLES[st];
    var label = opts.label ? ' aria-label="' + String(opts.label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true"';
    return '<svg class="newsart st-' + st + '" viewBox="0 0 ' + W + ' ' + H + '" role="img"' + label + ' xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">' +
      '<defs>' + (S.defs || '') + '<style>' + S.css + '</style></defs>' + (S.bg || '') +
      '<g class="bg">' + BG[bg]() + '</g><g class="fg"><g class="prop" transform="translate(' + px + ' 6)">' + PROPS[pr]() + '</g><g class="worm">' + WORMS[wm]() + '</g></g>' + (S.over || '') + '</svg>';
  };
  News.art.styles = STYLE_NAMES;
  News.art.layers = { bg: Object.keys(BG), worm: Object.keys(WORMS), prop: Object.keys(PROPS), moods: Object.keys(MOODS) };
  News.art.combos = function () { var n = 0; Object.keys(MOODS).forEach(function (k) { var M = MOODS[k]; n += M.bg.length * M.worm.length * M.prop.length * 2; }); return n * STYLE_NAMES.length; };
  if (typeof module !== 'undefined' && module.exports) module.exports = News;
})(typeof window !== 'undefined' ? window : globalThis);
