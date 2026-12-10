/* animkit: animation tools for the bin's 128x64 one-colour screen (docs/shows.html "Animate it").
   A frame is a Uint8Array(1024): 64 rows of 16 bytes, left dot = 0x80, 1 = lit (the show-file format).
   Every tool takes a frame (or two) and gives back a list of new frames; nothing here touches the page.

     AnimKit.words("HELLO", scale)            -> frame       big letters in the bin's own font
     AnimKit.effect(name, frame, n, opts)     -> [frames]     see AnimKit.EFFECTS
     AnimKit.tween(a, b, n, ease)             -> [frames]     n in-between frames from a to b (not a or b)
     AnimKit.keyframes(keys, between, hold, ease, loop) -> [frames]
     AnimKit.EASES                            {name: function u -> u}
*/
(function () {
  var W = 128, H = 64, MAX = 100;
  var font = ((window.SCREENKIT && window.SCREENKIT.font) || []).map(function (hex) {
    var g = []; for (var i = 0; i < 8; i++) g.push(parseInt(hex.substr(i * 2, 2), 16)); return g;
  });

  function blank() { return new Uint8Array(1024); }
  function get(f, x, y) { return x >= 0 && x < W && y >= 0 && y < H && (f[y * 16 + (x >> 3)] & (0x80 >> (x & 7))) !== 0; }
  function set(f, x, y) { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) f[y * 16 + (x >> 3)] |= 0x80 >> (x & 7); }
  function dots(f) { var out = []; for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (get(f, x, y)) out.push([x, y]); return out; }
  function fromDots(ds) { var f = blank(); for (var i = 0; i < ds.length; i++) set(f, ds[i][0], ds[i][1]); return f; }
  function box(f) {
    var x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (get(f, x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0: x0, y0: y0, x1: x1, y1: y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  // moved by (dx, dy); scaled by s about (cx, cy) (each dot of the result looks back into f: no holes)
  function shift(f, dx, dy) {
    var g = blank(); dx = Math.round(dx); dy = Math.round(dy);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (get(f, x - dx, y - dy)) set(g, x, y);
    return g;
  }
  function scale(f, s, cx, cy, sy) {
    var g = blank(); sy = sy == null ? s : sy;
    if (s <= 0.001 || sy <= 0.001) return g;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++)
      if (get(f, Math.floor(cx + (x + 0.5 - cx) / s), Math.floor(cy + (y + 0.5 - cy) / sy))) set(g, x, y);
    return g;
  }

  var EASES = {
    straight: function (u) { return u; },
    smooth: function (u) { return u * u * (3 - 2 * u); },
    "fast then slow": function (u) { return 1 - Math.pow(1 - u, 3); },
    "slow then fast": function (u) { return u * u * u; },
    bounce: function (u) {
      if (u < 1 / 2.75) return 7.5625 * u * u;
      if (u < 2 / 2.75) { u -= 1.5 / 2.75; return 7.5625 * u * u + 0.75; }
      if (u < 2.5 / 2.75) { u -= 2.25 / 2.75; return 7.5625 * u * u + 0.9375; }
      u -= 2.625 / 2.75; return 7.5625 * u * u + 0.984375;
    },
    springy: function (u) { var v = u - 1; return v * v * (2.7 * v + 1.7) + 1; },
  };
  function easeFn(e) { return typeof e === "function" ? e : (EASES[e] || EASES.smooth); }

  function rand(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }

  // ---- words -------------------------------------------------------------
  function fitScale(text) { return Math.max(1, Math.min(6, Math.floor((W - 2) / Math.max(1, text.length * 8)), Math.floor((H - 2) / 8))); }
  function words(text, sc) {
    var lines = String(text || "").split("\n").map(function (l) { return l.replace(/ +$/, ""); }).filter(function (l) { return l.length; });
    if (!lines.length) return blank();
    if (!sc || sc === "auto") {
      sc = 6;
      lines.forEach(function (l) { sc = Math.min(sc, Math.floor((W - 2) / (l.length * 8))); });
      sc = Math.max(1, Math.min(sc, Math.floor((H - 2) / (lines.length * 8 + (lines.length - 1) * 2))));
    }
    var f = blank(), lh = 8 * sc + 2 * sc, total = lines.length * lh - 2 * sc, top = Math.floor((H - total) / 2);
    lines.forEach(function (l, li) {
      var x0 = Math.floor((W - l.length * 8 * sc) / 2), y0 = top + li * lh;
      for (var i = 0; i < l.length; i++) {
        var c = l.charCodeAt(i); if (c === 160) c = 32; var g = font[(c < 32 || c > 126 ? 63 : c) - 32] || font[0] || [];
        for (var r = 0; r < 8; r++) for (var k = 0; k < 8; k++)
          if (g[r] & (0x80 >> k)) for (var a = 0; a < sc; a++) for (var b = 0; b < sc; b++) set(f, x0 + (i * 8 + k) * sc + b, y0 + r * sc + a);
      }
    });
    return f;
  }

  // ---- matching dots for morphs: order both sets along a Hilbert curve, pair them up by rank -----
  function hilbert(x, y) {
    var n = 128, d = 0;
    for (var s = n >> 1; s > 0; s >>= 1) {
      var rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) { if (rx === 1) { x = s - 1 - x; y = s - 1 - y; } var t = x; x = y; y = t; }
    }
    return d;
  }
  function ordered(f) { return dots(f).sort(function (p, q) { return hilbert(p[0], p[1]) - hilbert(q[0], q[1]); }); }
  function pairs(a, b) {
    var A = ordered(a), B = ordered(b), n = Math.max(A.length, B.length), out = [];
    if (!A.length || !B.length) return { pairs: out, A: A, B: B };
    for (var i = 0; i < n; i++) out.push([A[Math.floor(i * A.length / n)], B[Math.floor(i * B.length / n)]]);
    return { pairs: out, A: A, B: B };
  }
  // n frames strictly between a and b
  function tween(a, b, n, ease) {
    var e = easeFn(ease), m = pairs(a, b), out = [];
    for (var k = 1; k <= n; k++) {
      var u = e(k / (n + 1)), f = blank();
      if (!m.pairs.length) {                                 // one side is blank: dissolve between them
        var src = m.A.length ? m.A : m.B, keep = m.A.length ? 1 - u : u, r = rand(7);
        src.forEach(function (p) { if (r() < keep) set(f, p[0], p[1]); });
      } else m.pairs.forEach(function (pq) { set(f, pq[0][0] + (pq[1][0] - pq[0][0]) * u, pq[0][1] + (pq[1][1] - pq[0][1]) * u); });
      out.push(f);
    }
    return out;
  }
  function keyframes(keys, between, hold, ease, loop) {
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      for (var h = 0; h < Math.max(1, hold); h++) out.push(keys[i]);
      var next = i + 1 < keys.length ? keys[i + 1] : (loop && keys.length > 1 ? keys[0] : null);
      if (next) out = out.concat(tween(keys[i], next, between, ease));
    }
    return out;
  }

  // ---- effects: each makes n frames from a picture --------------------------
  var EFFECTS = {
    "zoom in": function (f, n, e) { var b = box(f) || { cx: W / 2, cy: H / 2 }; return seq(n, function (u) { return scale(f, e(u), b.cx + 0.5, b.cy + 0.5); }); },
    "zoom out": function (f, n, e) { var b = box(f) || { cx: W / 2, cy: H / 2 }; return seq(n, function (u) { return scale(f, 1 - e(u), b.cx + 0.5, b.cy + 0.5); }); },
    "zoom through": function (f, n, e) { var b = box(f) || { cx: W / 2, cy: H / 2 }; return seq(n, function (u) { return scale(f, 1 + 7 * e(u), b.cx + 0.5, b.cy + 0.5); }); },
    "explode": function (f, n, e, o) { return burst(f, n, e, o.seed, false); },
    "fly together": function (f, n, e, o) { return burst(f, n, e, o.seed, true); },
    "explode and come back": function (f, n, e, o) {
      var h = Math.max(2, Math.floor(n / 2)); return burst(f, h, e, o.seed, false).concat(burst(f, n - h, e, o.seed, true));
    },
    "scroll in from the right": function (f, n, e) { return slide(f, n, e, 1, 0, true); },
    "scroll in from the left": function (f, n, e) { return slide(f, n, e, -1, 0, true); },
    "drop in from the top": function (f, n, e) { return slide(f, n, e, 0, -1, true); },
    "rise from the bottom": function (f, n, e) { return slide(f, n, e, 0, 1, true); },
    "scroll out to the left": function (f, n, e) { return slide(f, n, e, -1, 0, false); },
    "scroll across": function (f, n, e) {
      var b = box(f) || { x0: 0, x1: W - 1 }; return seq(n, function (u) { return shift(f, (W - b.x0) - (W + b.x1 + 1) * u, 0); }, true);
    },
    "wipe in": function (f, n, e) { return seq(n, function (u) { var g = blank(), lim = e(u) * W; dots(f).forEach(function (p) { if (p[0] < lim) set(g, p[0], p[1]); }); return g; }); },
    "dissolve in": function (f, n, e, o) { return dissolve(f, n, e, o.seed, true); },
    "dissolve out": function (f, n, e, o) { return dissolve(f, n, e, o.seed, false); },
    "squash and stretch": function (f, n) {
      var b = box(f) || { cx: W / 2, y1: H - 1 };
      return seq(n, function (u) { var w = Math.sin(u * Math.PI * 4) * (1 - u) * 0.35; return scale(f, 1 + w, b.cx + 0.5, b.y1 + 1, 1 - w); });
    },
    "shake": function (f, n, e, o) { var r = rand(o.seed); return seq(n, function (u) { var a = 4 * (1 - u); return shift(f, (r() * 2 - 1) * a, (r() * 2 - 1) * a); }); },
    "blink": function (f, n) { return seq(n, function (u, k) { return Math.floor(k / 3) % 2 ? blank() : f; }); },
    "typewriter": function (f, n, e, o) {               // words only: one more letter each step, with a cursor
      var t = o.text || "", out = [], per = Math.max(1, Math.floor(n / Math.max(1, t.replace(/\n/g, "").length)));
      for (var i = 1, typed = 0; i <= t.length; i++) {
        if (t[i - 1] === "\n") continue;
        typed++;
        var shown = t.slice(0, i), fr = words(padLike(shown, t), o.scale);
        for (var k = 0; k < per; k++) out.push(fr);
      }
      return out;
    },
  };
  function padLike(shown, full) {                       // keep each line where the whole text puts it
    var fl = full.split("\n"), sl = shown.split("\n");
    return fl.map(function (l, i) { var s = sl[i] || ""; return s + new Array(Math.max(0, l.length - s.length) + 1).join(" "); }).join("\n");
  }
  function seq(n, fn, straight) { var out = []; for (var k = 0; k < n; k++) out.push(fn(n === 1 ? 1 : k / (n - 1), k)); return out; }
  function slide(f, n, e, dx, dy, inward) {
    var b = box(f) || { x0: 0, x1: W - 1, y0: 0, y1: H - 1 };
    var far = dx > 0 ? W - b.x0 : dx < 0 ? -(b.x1 + 1) : 0, farY = dy > 0 ? H - b.y0 : dy < 0 ? -(b.y1 + 1) : 0;
    return seq(n, function (u) { var v = inward ? 1 - e(u) : e(u); return shift(f, far * v, farY * v); });
  }
  function burst(f, n, e, seed, inward) {
    var r = rand(seed || 3), b = box(f) || { cx: W / 2, cy: H / 2 };
    var ds = dots(f).map(function (p) {
      var a = Math.atan2(p[1] - b.cy, p[0] - b.cx) + (r() - 0.5) * 0.9, sp = 60 + r() * 110;
      return [p[0], p[1], Math.cos(a) * sp, Math.sin(a) * sp - 30];
    });
    return seq(n, function (u) {
      var v = inward ? 1 - e(u) : e(u), g = blank();
      ds.forEach(function (d) { set(g, d[0] + d[2] * v, d[1] + d[3] * v + 90 * v * v); });
      return g;
    });
  }
  function dissolve(f, n, e, seed, inward) {
    var r = rand(seed || 5), ds = dots(f).map(function (p) { return [p[0], p[1], r()]; });
    return seq(n, function (u) {
      var v = e(u), g = blank();
      ds.forEach(function (d) { if (inward ? d[2] < v : d[2] >= v) set(g, d[0], d[1]); });
      return g;
    });
  }
  function effect(name, f, n, opts) {
    opts = opts || {};
    var fn = EFFECTS[name];
    if (!fn) throw new Error("no effect called " + name);
    return fn(f, Math.max(1, Math.min(MAX, n | 0)), easeFn(opts.ease), opts);
  }

  window.AnimKit = { W: W, H: H, MAX: MAX, blank: blank, dots: dots, fromDots: fromDots, box: box, shift: shift, scale: scale,
    words: words, fitScale: fitScale, effect: effect, EFFECTS: Object.keys(EFFECTS), tween: tween, keyframes: keyframes,
    EASES: Object.keys(EASES), easeFn: easeFn };
})();
