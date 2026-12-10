/* DrawPad: a pixel editor for the bin's 128x64 one-colour screen that works with a finger (phones first)
   and with a mouse. Frames are Uint8Array(1024): 64 rows of 16 bytes, left dot = 0x80, 1 = lit.

     var pad = DrawPad(rootElement, { onChange: function (frames) {...}, fps: function () { return 10; } })
     pad.load(frames)      replace what is being drawn (an undo step); frames: [Uint8Array(1024)]
     pad.frames()          the frames now
     pad.index()           which frame is being drawn on

   onChange is called after every finished change (a stroke, a shape, a frame added...), not during one.
   Tools: pen, eraser, line, box, circle (filled or not), fill, words, move the drawing. Two fingers slide
   the view when zoomed in. Undo/redo, onion skin (the frame before, faint), play.
*/
(function () {
  var W = 128, H = 64, MAX = 100;
  function blank() { return new Uint8Array(1024); }
  function copy(f) { return new Uint8Array(f); }
  function get(f, x, y) { return x >= 0 && x < W && y >= 0 && y < H && (f[(y << 4) + (x >> 3)] & (0x80 >> (x & 7))) !== 0; }
  function put(f, x, y, on) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    var i = (y << 4) + (x >> 3), m = 0x80 >> (x & 7);
    if (on) f[i] |= m; else f[i] &= ~m;
  }
  function stamp(f, x, y, size, on) {
    if (size <= 1) { put(f, x, y, on); return; }
    var r = (size - 1) / 2, lo = -Math.floor(r), hi = Math.ceil(r);
    for (var dy = lo; dy <= hi; dy++) for (var dx = lo; dx <= hi; dx++)
      if (size < 3 || dx * dx + dy * dy <= r * r + 0.6) put(f, x + dx, y + dy, on);
  }
  function line(f, x0, y0, x1, y1, size, on) {
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (var n = 0; n < 400; n++) {
      stamp(f, x0, y0, size, on);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  function box(f, x0, y0, x1, y1, size, on, filled) {
    var a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1);
    if (filled) { for (var y = c; y <= d; y++) for (var x = a; x <= b; x++) put(f, x, y, on); return; }
    line(f, a, c, b, c, size, on); line(f, b, c, b, d, size, on); line(f, b, d, a, d, size, on); line(f, a, d, a, c, size, on);
  }
  function oval(f, x0, y0, x1, y1, size, on, filled) {
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
    if (rx < 0.5 && ry < 0.5) { stamp(f, Math.round(cx), Math.round(cy), size, on); return; }
    if (filled) {
      for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var u = rx ? (x - cx) / (rx + 0.5) : 0, v = ry ? (y - cy) / (ry + 0.5) : 0;
        if (u * u + v * v <= 1) put(f, x, y, on);
      }
      return;
    }
    var steps = Math.max(24, Math.ceil((rx + ry) * 4)), px = null, py = null;
    for (var k = 0; k <= steps; k++) {
      var t = k / steps * Math.PI * 2, X = Math.round(cx + rx * Math.cos(t)), Y = Math.round(cy + ry * Math.sin(t));
      if (px !== null) line(f, px, py, X, Y, size, on); px = X; py = Y;
    }
  }
  function flood(f, x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    var want = !get(f, x, y), from = !want, stack = [x, y], seen = new Uint8Array(W * H);
    while (stack.length) {
      var yy = stack.pop(), xx = stack.pop();
      if (xx < 0 || xx >= W || yy < 0 || yy >= H || seen[yy * W + xx] || get(f, xx, yy) !== from) continue;
      seen[yy * W + xx] = 1; put(f, xx, yy, want);
      stack.push(xx + 1, yy, xx - 1, yy, xx, yy + 1, xx, yy - 1);
    }
  }
  function or(f, g) { for (var i = 0; i < 1024; i++) f[i] |= g[i]; }
  function shifted(f, dx, dy) {
    var g = blank();
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (get(f, x - dx, y - dy)) put(g, x, y, true);
    return g;
  }
  function wordsAt(text, scale, x, y) {
    if (!window.AnimKit || !text) return blank();
    var w = AnimKit.words(text, scale), b = AnimKit.box(w);
    return b ? shifted(w, Math.round(x - b.cx), Math.round(y - b.cy)) : w;
  }

  var CSS = '.dp{user-select:none;-webkit-user-select:none}' +
    // the window keeps its size: zooming makes the picture inside bigger, and the window scrolls over it
    '.dp-view{display:flex;overflow:hidden;border:6px solid #1E293B;border-radius:10px;background:#05070B;max-width:640px;aspect-ratio:2/1;-webkit-overflow-scrolling:touch}' +
    '.dp-view.zoomed{overflow:auto}' +
    '.dp-view canvas{display:block;flex:none;margin:auto;width:100%;image-rendering:pixelated;touch-action:none;cursor:crosshair}' +
    // Expand: the pad fills the browser window (one jump, on purpose); the drawing window takes what is left
    '.dp.big{position:fixed;inset:0;z-index:60;background:#F8FAFC;overflow-y:auto;padding:8px;display:flex;flex-direction:column}' +
    '.dp.big .dp-view{max-width:none;aspect-ratio:auto;flex:1 0 55vh;min-height:0}' +
    '.dp.big > *:not(.dp-view){flex:none}' +
    '.dp-bar button svg{width:20px;height:20px;vertical-align:-4px}' +
    '.dp-bar button.flash{animation:dpflash .5s ease-in-out infinite alternate;border-color:#E8762C;box-shadow:0 0 0 3px #E8762C}' +
    '@keyframes dpflash{from{background:#FFF}to{background:#FDE3CF}}' +
    '.dp-scrub{display:flex;align-items:center;gap:10px;max-width:640px;margin:2px 0}' +
    '.dp-scrub input{flex:1;min-width:0;height:44px;accent-color:#7AB648;cursor:grab}' +
    '.dp-scrub b{font-size:14px;color:#1B3A5C;min-width:6.5em;text-align:right;white-space:nowrap}' +
    '.dp-bar{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;align-items:center}' +
    '.dp-bar button{min-width:44px;min-height:44px;padding:4px 10px;font-size:15px;border-radius:10px;border:2px solid #CBD5E1;background:#FFF;color:#1B3A5C;font-weight:700;cursor:pointer}' +
    '.dp-bar button.on{background:#1B3A5C;color:#FFF;border-color:#1B3A5C}' +
    '.dp-bar button:disabled{opacity:.35;pointer-events:none}' +
    '.dp-bar label{font-size:14px;font-weight:600;color:#1B3A5C;display:flex;align-items:center;gap:6px}' +
    '.dp-bar input[type=text]{font-size:16px;padding:8px;border:1px solid #CBD5E1;border-radius:8px;width:9em}' +
    '.dp-bar select{font-size:16px;padding:6px;border-radius:8px}' +
    '.dp-strip{display:flex;gap:6px;overflow-x:auto;padding:4px 2px 8px 2px;max-width:640px;-webkit-overflow-scrolling:touch;position:relative}' +
    '.dp-strip button{flex:none;padding:2px;border:3px solid #CBD5E1;border-radius:8px;background:#05070B;cursor:pointer;position:relative}' +
    '.dp-strip button.on{border-color:#7AB648}' +
    '.dp-strip canvas{display:block;width:64px;height:32px;image-rendering:pixelated}' +
    '.dp-strip span{position:absolute;left:3px;top:1px;font-size:10px;color:#94A3B8;font-weight:700}' +
    '.dp-note{font-size:13px;color:#5B6B7B;height:2.6em;overflow:hidden;line-height:1.3em}' +
    // the size buttons and the words options take turns in one row, so picking Words moves nothing
    '.dp-opts{min-height:48px;flex-wrap:nowrap}.dp-opts > span{display:flex;align-items:center;gap:6px}.dp-opts > span[hidden]{display:none}' +
    '@media (max-width:700px){.dp-tools{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px}.dp-tools button{flex:none}}';

  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  function lens(plus) { return svg('<circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6M7 10h6' + (plus ? 'M10 7v6' : '') + '"/>'); }
  // four arrows pointing out to the corners (Expand), and in from them (back to normal)
  var EXPAND = svg('<path d="M3 9V3h6M3 3l6 6M21 9V3h-6M21 3l-6 6M3 15v6h6M3 21l6-6M21 15v6h-6M21 21l-6-6"/>');
  var SHRINK = svg('<path d="M9 3v6H3M9 9L3 3M15 3v6h6M15 9l6-6M9 21v-6H3M9 15l-6 6M15 21v-6h6M15 15l6 6"/>');

  function DrawPad(root, opt) {
    opt = opt || {};
    if (!document.getElementById('dp-css')) { var st = document.createElement('style'); st.id = 'dp-css'; st.textContent = CSS; document.head.appendChild(st); }
    var TOOLS = [['pen', '✏️ Pen'], ['eraser', '▫️ Eraser'], ['line', '╱ Line'], ['box', '▭ Box'],
      ['circle', '◯ Circle'], ['fill', '🪣 Fill'], ['words', 'Aa Words'], ['move', '✥ Move it']];
    root.innerHTML = '<div class="dp">' +
      '<div class="dp-view"><canvas width="128" height="64"></canvas></div>' +
      '<div class="dp-note"></div>' +
      '<div class="dp-bar dp-tools">' + TOOLS.map(function (t) { return '<button type="button" data-tool="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="dp-bar dp-opts"><span class="dp-sizeopt"><label>Size</label>' + [1, 2, 3, 5].map(function (s) { return '<button type="button" data-size="' + s + '">' + s + '</button>'; }).join('') +
      '<label><input type="checkbox" class="dp-filled"> Filled</label>' +
      '</span><span class="dp-wordsopt" hidden><input type="text" class="dp-text" value="HI!" maxlength="16" spellcheck="false"> <select class="dp-wscale"><option value="1">small</option><option value="2" selected>big</option><option value="3">bigger</option><option value="4">huge</option></select></span></div>' +
      '<div class="dp-bar"><button type="button" data-act="undo">↶ Undo</button><button type="button" data-act="redo">↷ Redo</button>' +
      '<button type="button" data-act="big">' + EXPAND + ' <span>Expand</span></button></div>' +
      '<div class="dp-bar">' +
      '<button type="button" data-act="zoomout">' + lens(false) + ' Zoom out</button><button type="button" data-act="zoomin">' + lens(true) + ' Zoom in</button>' +
      '</div>' +
      '<div class="dp-scrub"><button type="button" data-act="play" style="min-width:88px">▶ Play</button><input type="range" class="dp-pos" min="1" max="1" value="1" aria-label="Which frame"><b class="dp-posl">Frame 1 of 1</b></div>' +
      '<div class="dp-strip"></div>' +
      '<div class="dp-bar"><label><input type="checkbox" class="dp-onion" checked> See the frame before</label></div>' +
      '<div class="dp-bar"><button type="button" data-act="add">＋ New frame</button><button type="button" data-act="dup">⧉ Copy frame</button>' +
      '<button type="button" data-act="left">◀ Earlier</button><button type="button" data-act="right">Later ▶</button>' +
      '<button type="button" data-act="del">🗑 Delete frame</button><button type="button" data-act="clear">Clear</button>' +
      '<button type="button" data-act="flip">⇆ Flip</button><button type="button" data-act="invert">◑ Invert</button></div>' +
      '</div>';
    var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var cv = $('canvas'), view = $('.dp-view'), g = cv.getContext('2d'), img = g.createImageData(W, H), pix = new Uint32Array(img.data.buffer);
    var frames = [blank()], cur = 0, tool = 'pen', size = 2, zoom = 1, undo = [], redo = [], playing = 0;
    var drag = null, pointers = {}, pan = null, bigFrom = 1;

    function snapshot() { return { frames: frames.map(copy), cur: cur }; }
    function remember() { undo.push(snapshot()); if (undo.length > 40) undo.shift(); redo = []; }
    function changed(note) { strip(); paint(); bar(); if (note) say(note); if (opt.onChange) opt.onChange(frames.map(copy)); }
    function say(t) { $('.dp-note').textContent = t || ''; }

    function paint(f) {
      f = f || frames[cur];
      var onion = $('.dp-onion').checked && cur > 0 ? frames[cur - 1] : null;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var i = (y << 4) + (x >> 3), m = 0x80 >> (x & 7);
        pix[y * W + x] = f[i] & m ? 0xFFFFE6BF : (onion && onion[i] & m ? 0xFF6A4A2F : 0xFF0B0705);
      }
      g.putImageData(img, 0, 0);
    }
    function strip() {
      var s = $('.dp-strip'), h = '';
      for (var k = 0; k < frames.length; k++) h += '<button type="button" data-frame="' + k + '"' + (k === cur ? ' class="on"' : '') + '><canvas width="128" height="64"></canvas><span>' + (k + 1) + '</span></button>';
      s.innerHTML = h;
      $$('.dp-strip canvas').forEach(function (c, k) {
        var x = c.getContext('2d'), im = x.createImageData(W, H), p = new Uint32Array(im.data.buffer), f = frames[k];
        for (var i = 0; i < W * H; i++) p[i] = f[i >> 3] & (0x80 >> (i & 7)) ? 0xFFFFE6BF : 0xFF0B0705;
        x.putImageData(im, 0, 0);
      });
      mark(cur);
    }
    // frame k is the one showing: its thumbnail is picked and slid to the middle of the strip, the slider is on it
    function mark(k) {
      var s = $('.dp-strip'), bs = s.children;
      for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', i === k);
      var b = bs[k]; if (b) s.scrollLeft = b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2;
      var pos = $('.dp-pos'); pos.max = frames.length; pos.value = k + 1;
      $('.dp-posl').textContent = 'Frame ' + (k + 1) + ' of ' + frames.length;
    }
    function pick(k) { stopPlay(); cur = Math.max(0, Math.min(frames.length - 1, k)); paint(); mark(cur); bar(); }
    function bar() {
      $$('[data-tool]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === tool); });
      $$('[data-size]').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-size') === size); });
      $('.dp-wordsopt').hidden = tool !== 'words'; $('.dp-sizeopt').hidden = tool === 'words';
      $('[data-act=undo]').disabled = !undo.length; $('[data-act=redo]').disabled = !redo.length;
      $('[data-act=del]').disabled = frames.length < 2;
      $('[data-act=add]').disabled = $('[data-act=dup]').disabled = frames.length >= MAX;
      $('[data-act=left]').disabled = cur === 0; $('[data-act=right]').disabled = cur === frames.length - 1;
      $('[data-act=play]').textContent = playing ? '■ Stop' : '▶ Play';
      $('[data-act=play]').disabled = frames.length < 2 && !playing;
      $('.dp-pos').disabled = frames.length < 2;
    }
    // the picture fits the window at zoom 1 and is zoom times that; the window itself never changes size
    function layout() {
      var bw = view.offsetWidth - 12, bh = view.offsetHeight - 12;           // inside the 6 px border
      if (bw <= 0) return;
      var w = Math.floor(Math.max(64, Math.min(bw, bh * 2)) * zoom);
      cv.style.width = w + 'px'; cv.style.height = (w / 2) + 'px';
      view.classList.toggle('zoomed', w > bw + 1 || w / 2 > bh + 1);
    }
    // zoom about a point on the screen (clientX, clientY; the middle of the window if none): it stays put
    function setZoom(z, cx, cy) {
      z = Math.max(1, Math.min(8, z));
      if (Math.abs(z - zoom) < 0.001) return false;
      var vr = view.getBoundingClientRect();
      if (cx == null) { cx = vr.left + vr.width / 2; cy = vr.top + vr.height / 2; }
      var r = cv.getBoundingClientRect(), u = (cx - r.left) / r.width, v = (cy - r.top) / r.height;
      zoom = z; layout();
      var r2 = cv.getBoundingClientRect();
      view.scrollLeft += r2.left + u * r2.width - cx; view.scrollTop += r2.top + v * r2.height - cy;
      return true;
    }
    function setBig(on) {
      var d = $('.dp'); if (d.classList.contains('big') === on) return;
      d.classList.toggle('big', on);
      document.documentElement.style.overflow = on ? 'hidden' : '';
      $('[data-act=big]').innerHTML = (on ? SHRINK : EXPAND) + ' <span>' + (on ? 'Smaller' : 'Expand') + '</span>';
      layout();
      // a tall window (a phone held upright): the picture fills it top to bottom, slide sideways to see the rest
      if (on) { bigFrom = zoom; var bw = view.offsetWidth - 12, bh = view.offsetHeight - 12; if (bh * 2 > bw * 1.2) setZoom(Math.max(zoom, bh * 2 / bw)); }
      else { setZoom(Math.min(zoom, bigFrom)); }
    }

    function at(e) {
      var r = cv.getBoundingClientRect();
      return [Math.floor((e.clientX - r.left) / r.width * W), Math.floor((e.clientY - r.top) / r.height * H)];
    }
    function apply(d, x, y) {           // the frame as it is with the drag so far (from d.base)
      var f = copy(d.base), s = size, on = tool !== 'eraser';
      if (tool === 'line') line(f, d.x0, d.y0, x, y, s, true);
      else if (tool === 'box') box(f, d.x0, d.y0, x, y, s, true, $('.dp-filled').checked);
      else if (tool === 'circle') oval(f, d.x0, d.y0, x, y, s, true, $('.dp-filled').checked);
      else if (tool === 'words') or(f, wordsAt($('.dp-text').value, +$('.dp-wscale').value, x, y));
      else if (tool === 'move') f = shifted(d.base, x - d.x0, y - d.y0);
      else if (tool === 'fill') flood(f, d.x0, d.y0);
      else { f = d.work; line(f, d.lx, d.ly, x, y, s, on); d.lx = x; d.ly = y; }
      return f;
    }
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      pointers[e.pointerId] = [e.clientX, e.clientY];
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
      if (Object.keys(pointers).length >= 2) {            // two fingers: slide the view, drop the stroke
        if (drag) { frames[cur] = drag.base; paint(); drag = null; }
        pan = midpoint(); return;
      }
      stopPlay();
      var p = at(e), base = copy(frames[cur]);
      drag = { x0: p[0], y0: p[1], lx: p[0], ly: p[1], base: base, work: copy(base) };
      frames[cur] = apply(drag, p[0], p[1]); paint();
    });
    function midpoint() {                               // [x, y, spread] of the fingers down
      var ks = Object.keys(pointers), x = 0, y = 0;
      ks.forEach(function (k) { x += pointers[k][0]; y += pointers[k][1]; });
      var a = pointers[ks[0]], b = pointers[ks[1]] || a;
      return [x / ks.length, y / ks.length, Math.hypot(a[0] - b[0], a[1] - b[1])];
    }
    cv.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = [e.clientX, e.clientY];
      if (pan) {                                        // two fingers: slide, and pinch to zoom
        var m = midpoint();
        if (pan[2] > 20 && m[2] > 20 && Math.abs(m[2] / pan[2] - 1) > 0.04) {
          setZoom(zoom * m[2] / pan[2], m[0], m[1]);
        } else { view.scrollLeft -= m[0] - pan[0]; view.scrollTop -= m[1] - pan[1]; m[2] = pan[2]; }
        pan = m; return;
      }
      if (!drag) return;
      var p = at(e);
      if (tool === 'fill') return;
      frames[cur] = apply(drag, p[0], p[1]); paint();
    });
    function up(e) {
      delete pointers[e.pointerId];
      if (pan) { if (!Object.keys(pointers).length) pan = null; return; }
      if (!drag) return;
      var d = drag; drag = null;
      var now = frames[cur], same = true;
      for (var i = 0; i < 1024; i++) if (now[i] !== d.base[i]) { same = false; break; }
      if (same) return;
      frames[cur] = d.base; remember(); frames[cur] = now;
      changed('');
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', function (e) { delete pointers[e.pointerId]; if (drag) { frames[cur] = drag.base; drag = null; paint(); } if (!Object.keys(pointers).length) pan = null; });
    cv.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;              // ctrl + wheel (and a trackpad pinch) zooms
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX, e.clientY);
    }, { passive: false });

    function stopPlay() { if (playing) { clearTimeout(playing); playing = 0; paint(); mark(cur); bar(); } }
    function act(a) {
      if (a === 'undo' || a === 'redo') {
        var from = a === 'undo' ? undo : redo, to = a === 'undo' ? redo : undo, s = from.pop();
        if (!s) return; to.push(snapshot()); frames = s.frames; cur = Math.min(s.cur, frames.length - 1); changed(''); return;
      }
      if (a === 'zoomin') { if (!setZoom(zoom + 1)) say('That is as close as it goes.'); else say(''); return; }
      if (a === 'zoomout') { if (!setZoom(zoom - 1)) say('That is the whole screen already. Zoom in to draw small details; Expand makes the window bigger.'); else say(''); return; }
      if (a === 'big') return setBig(!$('.dp').classList.contains('big'));
      if (a === 'play') {
        if (playing) return stopPlay();
        var k = 0, step = function () { paint(frames[k]); mark(k); k = (k + 1) % frames.length; playing = setTimeout(step, 1000 / ((opt.fps && opt.fps()) || 10)); };
        playing = 1; bar(); step(); return;
      }
      stopPlay();
      remember();
      if (a === 'add') { frames.splice(cur + 1, 0, blank()); cur++; changed('Frame ' + (cur + 1) + ': a new blank frame. The one before shows faintly to help you line things up.'); return; }
      if (a === 'dup') { frames.splice(cur + 1, 0, copy(frames[cur])); cur++; changed('Frame ' + (cur + 1) + ': a copy, change it a little for the next step of the movement.'); return; }
      if (a === 'del') { frames.splice(cur, 1); cur = Math.min(cur, frames.length - 1); changed(''); return; }
      if (a === 'left' || a === 'right') { var j = cur + (a === 'left' ? -1 : 1), t = frames[cur]; frames[cur] = frames[j]; frames[j] = t; cur = j; changed(''); return; }
      if (a === 'clear') { frames[cur] = blank(); changed(''); return; }
      if (a === 'flip') { var f = frames[cur], g2 = blank(); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (get(f, x, y)) put(g2, W - 1 - x, y, true); frames[cur] = g2; changed(''); return; }
      if (a === 'invert') { for (var i = 0; i < 1024; i++) frames[cur][i] ^= 0xFF; changed(''); }
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b.hasAttribute('data-tool')) { tool = b.getAttribute('data-tool'); bar();
        say({ words: 'Type your words, then tap where they go (drag to place them).', move: 'Drag to slide the whole drawing.', fill: 'Tap an empty space to fill it; tap a lit part to make it dark.',
          line: 'Drag from one end to the other.', box: 'Drag from one corner to the other.', circle: 'Drag a box around where the circle goes.' }[tool] || ''); return; }
      if (b.hasAttribute('data-size')) { size = +b.getAttribute('data-size'); bar(); return; }
      if (b.hasAttribute('data-frame')) { pick(+b.getAttribute('data-frame')); return; }
      if (b.hasAttribute('data-act')) act(b.getAttribute('data-act'));
    });
    $('.dp-onion').addEventListener('change', function () { paint(); });
    // the slider: drag it and the frames go by in the window and slide along in the strip
    $('.dp-pos').addEventListener('input', function () { pick(+this.value - 1); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setBig(false); });
    if (window.ResizeObserver) new ResizeObserver(layout).observe(view); else window.addEventListener('resize', layout);

    strip(); paint(); bar(); layout();
    return {
      load: function (fs) {
        if (!fs || !fs.length) fs = [blank()];
        var same = fs.length === frames.length && fs.every(function (f, k) { for (var i = 0; i < 1024; i++) if (f[i] !== frames[k][i]) return false; return true; });
        if (same) return;
        stopPlay();
        if (frames.length > 1 || frames[0].some(function (v) { return v; })) remember();
        frames = fs.slice(0, MAX).map(copy); cur = Math.min(cur, frames.length - 1);
        if (cur < 0) cur = 0;
        strip(); paint(); bar();
      },
      frames: function () { return frames.map(copy); },
      index: function () { return cur; },
      setTool: function (t) { tool = t; bar(); },
      zoom: function () { return zoom; },
    };
  }
  DrawPad.geometry = { line: line, box: box, oval: oval, flood: flood, stamp: stamp, get: get };
  window.DrawPad = DrawPad;
})();
