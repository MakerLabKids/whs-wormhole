/* The bin's screen, simulated: what a worm bin's 128x64 screen shows, dot for dot and on the board's
   own timing (lib/picolab.py Display, worm-bin settings: MOSTLY_DATA). Uses the board's own font
   (docs/screenkit.js, made by tools/gen-screenkit.py); checked against a recording of the real code
   by tools/e2e/screensim-e2e.mjs.

     var sim = ScreenSim({name, rows: [...], marquee, dataS, show: {frames: [Uint8Array], w, h, fps, holdMs} | null})
     sim.frameAt(ms) -> Uint8Array(1024)  (rows of 16 bytes, left dot = 0x80, 1 = lit)
     sim.phaseAt(ms) -> "readings" | "marquee" | "show"
     ScreenSim.paint(canvas, frame)       draws a frame, each dot a square
*/
(function () {
  var W = 128, H = 64, FONT = 8, PANEL = 64, RULE_Y = 9, MARQUEE_AFTER_MS = 3000, SCROLL_PX_S = 50;
  var PICTURE_HOLD_MS = 4000, VIDEO_HOLD_MS = 600, LOOP_MS = 10;     // LOOP_MS: one pass of the board's loop (as recorded)
  var font = (window.SCREENKIT && window.SCREENKIT.font) || [];
  var glyphs = font.map(function (hex) { var g = []; for (var i = 0; i < 8; i++) g.push(parseInt(hex.substr(i * 2, 2), 16)); return g; });
  var dot = []; (function () { var h = (window.SCREENKIT && window.SCREENKIT.dot) || ""; for (var i = 0; i < 8; i++) dot.push(parseInt(h.substr(i * 2, 2), 16) || 0); })();

  function px(b, x, y) { if (x >= 0 && x < W && y >= 0 && y < H) b[y * 16 + (x >> 3)] |= 0x80 >> (x & 7); }
  function text(b, s, x, y) {
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), g = glyphs[(c < 32 || c > 126 ? 127 : c) - 32] || glyphs[0];
      if (!g) continue;
      for (var r = 0; r < 8; r++) for (var k = 0; k < 8; k++) if (g[r] & (0x80 >> k)) px(b, x + i * 8 + k, y + r);
    }
  }
  function hline(b, x, y, w) { for (var i = 0; i < w; i++) px(b, x + i, y); }
  // layout(): y of each of `count` rows (picolab Display.layout, title on)
  function layout(count) {
    var n = count - 1;
    if (n <= 0) return [0].slice(0, count);
    var top = 0;
    for (var p = 11; p >= 9; p--) { top = PANEL - FONT - (n - 1) * p; if (top >= RULE_Y + 2) break; }
    var ys = [0]; for (var i = 0; i < n; i++) ys.push(top + i * p);
    return ys;
  }
  // the readings screen: the name (centered and underlined, or `title` at x while it scrolls), the rows, the dot
  function readings(cfg, titleText, x) {
    var b = new Uint8Array(1024), lines = [cfg.name].concat(cfg.rows).slice(0, 7).map(function (t) { return String(t).slice(0, 16); });
    var ys = layout(lines.length);
    for (var i = 1; i < lines.length; i++) text(b, lines[i], 0, ys[i]);
    if (lines.length > 1) {
      var t = titleText, w = t.length * FONT;
      if (x === null) x = Math.floor((W - w) / 2);
      text(b, t, x, 0);
      hline(b, Math.max(0, x), RULE_Y, Math.min(W, x + w) - Math.max(0, x));
      for (var r = 0; r < 8; r++) b[(56 + r) * 16 + 15] = dot[r];        // the link dot over the corner
    }
    return b;
  }
  function showFrame(sh, i) {
    var b = new Uint8Array(1024), rb = Math.ceil(sh.w / 8), f = sh.frames[i], x0 = Math.floor((W - sh.w) / 2), y0 = Math.floor((H - sh.h) / 2);
    for (var y = 0; y < sh.h; y++) for (var x = 0; x < sh.w; x++) if (f[y * rb + (x >> 3)] & (0x80 >> (x & 7))) px(b, x0 + x, y0 + y);
    return b;
  }

  function ScreenSim(cfg) {
    cfg = { name: String(cfg.name || "My Bin").slice(0, 40), rows: (cfg.rows || []).slice(0, 6), marquee: cfg.marquee || "",
      dataS: Math.max(5, +cfg.dataS || 20), show: cfg.show && cfg.show.frames && cfg.show.frames.length ? cfg.show : null };
    var hold = cfg.dataS * 1000, long = cfg.name.length * FONT > W;
    var pass = function (s) { return (W + s.length * FONT) * 1000 / SCROLL_PX_S; };       // ms for one pass to leave the screen
    var sh = cfg.show, period = sh ? Math.floor(1000 / Math.max(1, Math.min(20, sh.fps || 10))) : 0;
    var showMs = sh ? (sh.frames.length - 1) * period + ((sh.holdMs > 0 ? sh.holdMs : 0) || (sh.frames.length === 1 ? PICTURE_HOLD_MS : VIDEO_HOLD_MS)) : 0;
    // one round: readings (with the marquee crossing once, 3 s in), then the show. Times from the round's start.
    var mqAt = cfg.marquee && !long ? MARQUEE_AFTER_MS : null, mqEnd = mqAt === null ? null : mqAt + pass(cfg.marquee);
    var readEnd = hold;
    // the marquee finishes first; the show then starts on the board's next pass of its loop (LOOP_MS)
    if (mqEnd !== null && mqEnd > readEnd) readEnd = mqEnd + LOOP_MS;
    if (long) { var p1 = pass(cfg.name); readEnd = Math.ceil(hold / p1) * p1; }          // a long name: at the end of a pass
    var round = sh ? readEnd + showMs : readEnd;
    function where(t) {
      var r = sh ? t % round : t % (readEnd || 1);
      if (sh && r >= readEnd) return { phase: "show", t: r - readEnd };
      if (long) return { phase: "marquee", text: cfg.name, x: W - Math.floor(((r % pass(cfg.name)) * SCROLL_PX_S) / 1000) };
      if (mqAt !== null && r >= mqAt && r < mqEnd) return { phase: "marquee", text: cfg.marquee, x: W - Math.floor(((r - mqAt) * SCROLL_PX_S) / 1000) };
      return { phase: "readings" };
    }
    return {
      round: round, readMs: readEnd, showMs: showMs,
      phaseAt: function (t) { return where(t).phase; },
      frameAt: function (t) {
        var w = where(t);
        if (w.phase === "show") return showFrame(sh, Math.min(Math.floor(w.t / period), sh.frames.length - 1));
        if (w.phase === "marquee") return readings(cfg, w.text, w.x);
        return readings(cfg, cfg.name, null);
      }
    };
  }
  ScreenSim.paint = function (canvas, b, on, off) {
    var g = canvas.getContext("2d"), s = canvas.width / W;
    g.fillStyle = off || "#05070B"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = on || "#BFE6FF";
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (b[y * 16 + (x >> 3)] & (0x80 >> (x & 7))) g.fillRect(x * s, y * s, s - 0.5, s - 0.5);
  };
  ScreenSim.hex = function (b) { var s = ""; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16); return s; };
  window.ScreenSim = ScreenSim;
})();
