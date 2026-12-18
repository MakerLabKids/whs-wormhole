/* app.js: Worm Mission Control. One file, no build step, no dependencies.

   The same files are served by two very different hosts:
     - a classroom Burrow (Pi on the LAN, open, often offline for weeks)
     - the Surface (Cloudflare Worker at whs.makerlabkids.com, cookie login)
   /api/me tells us which: {"local":true} means Burrow. Everything that is
   Surface-only (login, admin, the per-room /live/<n> streams) keys off that.

   Routing is path-based (history.pushState); both hosts serve index.html for
   unknown paths, so a reload on /bin/<uid> works without hash tricks. */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var POLL_MS = 15000;           // /api/now cadence; Bins post every 60 s, so this is plenty
  var STALE_S = 180;             // matches the Burrow's own stale threshold
  var LS_PROJECTOR = 'dash.projector';
  var SEEN_S = 120;              // the wall's "seen" filter: active = heard within this, dropped = went quiet within this
  /* A page that is its own .html file (bluetooth.html) loads this script for the header alone: the
     same nav, counts, clock and sign-in as every other page. It has no #view, so nothing is routed. */
  var STATIC = !document.getElementById('view');

  /* ---- state --------------------------------------------------------- */
  var S = {
    me: null,               // /api/me body (or {ok:false} when logged out on Surface)
    local: false,           // true on a Burrow
    bins: {},               // uid -> entry (latest row per bin), from /api/now + SSE
    edges: {},              // edge name -> status brief
    lastNow: 0,             // when /api/now last succeeded (ms)
    sse: { sources: [], connected: 0, failures: 0, timer: null, wanted: false },
    liveBuf: {},            // uid -> {metric: [last 60 values]} for the live sparklines
    watch: {},              // uid -> true: bins we asked the Burrow to poll once a second (the 1 Hz live view)
    ticker: [],             // recent rows for the live ticker (newest first)
    route: null,
    view: null,             // the current view object (has .destroy())
    pollTimer: null,
    classes: {},            // Pico number -> {team, period, group, tbin, cls}: the website's class lists (/api/now)
    rowListeners: []        // views subscribe to incoming rows
  };

  /* ---- small helpers --------------------------------------------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function nowS() { return Math.floor(Date.now() / 1000); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function f1(v, unit) { return isNum(v) ? (Math.round(v * 10) / 10).toFixed(1) + (unit || '') : '–'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ts) { var d = new Date(ts * 1000); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
  function hhmm(ts) { var d = new Date(ts * 1000); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dateTime(ts) { if (!isNum(ts)) return '–'; var d = new Date(ts * 1000); return d.toLocaleDateString() + ' ' + hhmm(ts); }
  /* The header's "updated" age: always two digits ("00 s ago" to "99 s ago") in fixed-width figures,
     so it never changes width between polls ("just now" -> "7 s" -> "12 s" made the header shift).
     Past 99 s something is wrong, and it says so the usual way. */
  function ageTick(ts) {
    if (!isNum(ts)) return 'never';
    var s = Math.max(0, nowS() - ts);
    return s < 100 ? (s < 10 ? '0' : '') + s + ' s ago' : ago(ts);
  }
  /* An age that ticks on the page, always the same width: two figures ("07 s ago", "12 min ago",
     "03 h ago"), in fixed-width digits; set in a slot as wide as the longest. Text that ticked in
     plain words ("19 s ago" -> "1 min ago") grew and shrank, wrapped, and moved the page. */
  function agoFixed(ts) {
    if (!isNum(ts)) return 'never';
    var s = Math.max(0, nowS() - ts), two = function (n) { return (n < 10 ? '0' : '') + n; };
    if (s < 60) return two(s) + ' s ago';
    if (s < 3600) return two(Math.floor(s / 60)) + ' min ago';
    if (s < 86400) return two(Math.floor(s / 3600)) + ' h ago';
    return two(Math.min(99, Math.floor(s / 86400))) + ' d ago';
  }
  function ago(ts) {
    if (!isNum(ts)) return 'never';
    var s = nowS() - ts;
    if (s < 5) return 'just now';
    if (s < 60) return s + ' s ago';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return Math.floor(s / 86400) + ' d ago';
  }
  function cmpNum(a, b) { return (a == null ? 1e9 : a) - (b == null ? 1e9 : b); }

  /* fetch JSON; a 401 on the Surface means "show the login page" for every route */
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin', cache: 'no-store' };
    if (opts.body !== undefined) { init.headers['Content-Type'] = opts.ctype || 'application/json'; init.body = opts.ctype ? opts.body : JSON.stringify(opts.body); }
    return fetch(path, init).then(function (r) {
      // a 401 anywhere but /api/me and /api/login means the cookie died: show the login form (a 401 from /api/login is just a wrong passphrase)
      if (r.status === 401 && !S.local && path !== '/api/me' && path !== '/api/login') { S.me = { ok: false }; render(); throw new Error('not signed in'); }
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = { raw: t }; }
        if (!r.ok) { var e = new Error((j && (j.error || j.message)) || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; }
        return j;
      });
    });
  }

  /* ---- entries, status --------------------------------------------------
     An entry is what /api/now gives per uid: {ts, clk, src, edge, room, name,
     team, period, bin, home_room, d, stale}. The Surface's merged snapshot
     lifts team/period/bin/room out of d.bin too; we fall back to d.bin for
     anything missing so either host works. */
  function entryFromRow(row) {
    var d = row.d || {}, b = d.bin || {};
    return { ts: row.ts, clk: row.clk, src: row.src, edge: row.edge, room: row.room,
      name: row.name || d.name, team: b.team, period: b.period, bin: b.bin, home_room: b.room, d: d };
  }
  /* the class lists (Admin, Classes) name a bin before its own card does: the wall is right the
     moment a row is saved, and the board catches up by itself */
  function classOf(e) { var n = binNoOf(e); return (n != null && S.classes[n]) || null; }
  function teamOf(e) { var b = (e.d && e.d.bin) || {}, c = classOf(e); return (c && c.team) || e.team || b.team || e.name || (e.d && e.d.name) || 'unnamed bin'; }
  function periodOf(e) { var b = (e.d && e.d.bin) || {}, c = classOf(e); return c ? c.period : e.period != null ? e.period : b.period; }
  function binNoOf(e) { var b = (e.d && e.d.bin) || {}; return e.bin != null ? e.bin : b.bin; }
  function roomOf(e) { var b = (e.d && e.d.bin) || {}; return e.home_room != null ? e.home_room : (b.room != null ? b.room : e.room); }
  function moistures(d) { return [d.moist1_pct, d.moist2_pct].filter(isNum); }
  /* A bin's parts as the wall counts them. The board lists two BME280 places, "in" (0x76) and "out"
     (0x77); a bin has ONE air sensor, at either address (Adafruit's answer at 0x77), so the two
     places count as one part, good when either answers. Only a board where both answer has two.
     A part not answering is MISSING (a warning) only if this bin has had it answering at some time
     (the website remembers: parts_had in /api/now); one it never had is "not fitted" and counts for
     nothing. Each part comes back with fitted: false for those. When what a bin had is not known
     (an old website), every part counts, as before. */
  function hadFor(uid) { return S.partsHad && uid != null ? (S.partsHad[uid] || []) : null; }
  function partsOf(d, uid) {
    var parts = (Array.isArray(d.parts) ? d.parts : []).filter(function (x) { return x && typeof x === 'object'; });
    var had = hadFor(uid), known = !!had, wasHad = function (name) { return !known || had.indexOf(name) >= 0; };
    var bme = parts.filter(function (x) { return /^BME280/.test(x.name || ''); });
    var good = bme.filter(function (x) { return x.ok; });
    var out = [], put = false;
    parts.forEach(function (x) {
      var isBme = /^BME280/.test(x.name || '');
      if (isBme && bme.length >= 2 && good.length < 2) {           // the two places as one air sensor
        if (put) return; put = true;
        out.push(good.length ? { name: good[0].name.replace(/^BME280 (in|out)/, 'BME280 air sensor'), ok: true, fitted: true }
          : { name: 'BME280 air sensor (0x76 or 0x77)', ok: false, fitted: bme.some(function (b) { return wasHad(b.name); }) });
        return;
      }
      out.push({ name: x.name, ok: !!x.ok, fitted: !!x.ok || wasHad(x.name) });
    });
    return out;
  }
  function partsOk(d, uid) {
    var parts = partsOf(d, uid).filter(function (p) { return p.fitted; });
    return { ok: parts.filter(function (p) { return p.ok; }).length, total: parts.length };
  }
  function partsTip(d, uid) {
    return partsOf(d, uid).map(function (x) { return x.ok ? '• ok: ' + x.name : x.fitted ? '• STOPPED answering: ' + x.name : '• not fitted (never seen on this bin): ' + x.name; }).join('\n');
  }
  /* Thresholds (see README and /about). Order matters: stale beats everything,
     since a reading from an hour ago says nothing about the bin now. */
  function statusOf(e, now) {
    now = now || nowS();
    if (e.stale || !isNum(e.ts) || now - e.ts > STALE_S) return 'stale';
    var d = e.d || {}, t = airOf(d).t, ms = moistures(d);
    if ((isNum(t) && (t > 30 || t < 10)) || ms.some(function (m) { return m < 15; })) return 'alarm';
    var p = partsOk(d, e.uid);
    if ((isNum(t) && (t > 27 || t < 15)) || ms.some(function (m) { return m < 25; }) || p.ok < p.total) return 'warn';
    return 'ok';
  }
  var STATUS_LABEL = { ok: 'NOMINAL', warn: 'WARN', alarm: 'ALARM', stale: 'STALE' };
  /* what puts a bin in each state, in general (the same thresholds as statusOf above) */
  var STATUS_MEANS = {
    ok: 'A fresh reading and nothing out of range.\n• a reading in the last 3 minutes\n• air temp between 15 and 27 °C\n• soil moisture 25 % or more\n• every part of the bin answering',
    warn: 'Worth a look soon. Any one of these:\n• air temp above 27 °C or below 15 °C\n• soil moisture under 25 %\n• a part of the bin not answering (a sensor unplugged or failed)',
    alarm: 'Needs someone now. Any one of these:\n• air temp above 30 °C or below 10 °C\n• soil moisture under 15 %',
    stale: 'No reading for over 3 minutes: the bin is off, out of Wi-Fi reach, or no Burrow hears it.\n• its last values are shown greyed\n• they say nothing about the bin now'
  };
  // the hover card and the question box are in ui.js (every page loads it): the names used here
  var tipHide = WormUI.tipHide, ask = WormUI.ask, tell = WormUI.tell, askText = WormUI.askText;
  function tipForGone() { return WormUI.tipFor() && !document.contains(WormUI.tipFor()); }
  /* why a bin is in its state, for the lamp's tooltip */
  function statusWhy(e, now) {
    now = now || nowS();
    if (e.stale || !isNum(e.ts)) return 'no reading yet';
    if (now - e.ts > STALE_S) return 'last reading ' + ago(e.ts);
    var d = e.d || {}, t = airOf(d).t, why = [];
    if (isNum(t)) {
      if (t > 30) why.push('air temp ' + f1(t) + ' °C, above 30 (alarm)');
      else if (t < 10) why.push('air temp ' + f1(t) + ' °C, below 10 (alarm)');
      else if (t > 27) why.push('air temp ' + f1(t) + ' °C, above 27 (warn)');
      else if (t < 15) why.push('air temp ' + f1(t) + ' °C, below 15 (warn)');
    }
    [['soil moisture 1', d.moist1_pct], ['soil moisture 2', d.moist2_pct]].forEach(function (x) {
      if (!isNum(x[1])) return;
      if (x[1] < 15) why.push(x[0] + ' ' + f1(x[1]) + ' %, under 15 (alarm)');
      else if (x[1] < 25) why.push(x[0] + ' ' + f1(x[1]) + ' %, under 25 (warn)');
    });
    partsOf(d, e.uid).forEach(function (pt) { if (pt && !pt.ok && pt.fitted) why.push(pt.name + ' stopped answering (warn)'); });
    return why.length ? why.join('\n') : 'air temp 15–27 °C, soil moisture 25 % or more, every part reporting';
  }

  /* ---- data: polling + SSE ------------------------------------------- */
  /* a part seen answering here counts as had at once, before the website has noted it */
  function notePartsHad(uid, d) {
    if (!S.partsHad || !d || !Array.isArray(d.parts)) return;
    d.parts.forEach(function (p) { if (p && p.ok && p.name) { var h = S.partsHad[uid] = S.partsHad[uid] || []; if (h.indexOf(p.name) < 0) h.push(p.name); } });
  }
  function applyNow(j) {
    if (!j || !j.bins) return;
    S.edges = j.edges || {};
    S.classes = j.classes || {};
    S.stats = j.stats || null;
    if (j.parts_had !== undefined) S.partsHad = j.parts_had || null;      // the parts each bin has ever had answering
    var seen = {};
    Object.keys(j.bins).forEach(function (uid) {
      var e = j.bins[uid]; seen[uid] = 1; e.uid = uid; notePartsHad(uid, e.d);
      var old = S.bins[uid];
      if (!old || (e.ts || 0) >= (old.ts || 0)) S.bins[uid] = e;
    });
    // a bin that vanished from the snapshot (older than 24 h) leaves the wall too
    Object.keys(S.bins).forEach(function (uid) { if (!seen[uid]) delete S.bins[uid]; });
    S.lastNow = Date.now();
    renderHeader();
    if (S.view && S.view.onNow) S.view.onNow();
  }
  function pollNow() {
    return api('/api/now').then(applyNow).catch(function (e) { if (e.message !== 'not signed in') console.warn('now:', e.message); });
  }
  /* How often to ask: every POLL_MS in school hours, or while someone is using the page (touched in
     the last ACTIVE_MS: a page just opened counts). At night and at weekends a page nobody touches
     (a wall left on a projector, a forgotten tab) asks every POLL_QUIET_MS; a touch asks at once.
     A hidden tab does not ask at all, and asks at once when it is shown again. */
  var POLL_QUIET_MS = 120000, ACTIVE_MS = 180000;
  var lastTouch = Date.now(), lastPoll = 0;
  function schoolHours(d) {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
      .formatToParts(d || new Date()).forEach(function (x) { p[x.type] = x.value; });
    var h = Number(p.hour);
    return p.weekday !== 'Sat' && p.weekday !== 'Sun' && h >= 7 && h < 17;
  }
  function pollWait() {
    if (document.hidden) return null;
    return (Date.now() - lastTouch < ACTIVE_MS || schoolHours()) ? POLL_MS : POLL_QUIET_MS;
  }
  function pollTick() {
    lastPoll = Date.now();
    pollNow();
    schedulePoll();
  }
  function schedulePoll() {
    clearTimeout(S.pollTimer);
    var w = pollWait();
    S.pollTimer = w === null ? 'paused' : setTimeout(pollTick, Math.max(0, lastPoll + w - Date.now()));
  }
  function touched() {
    var was = Date.now() - lastTouch >= ACTIVE_MS;
    lastTouch = Date.now();
    if (was && S.pollTimer) schedulePoll();        // a sleepy page woken: fresh numbers now if they are old
  }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (ev) { window.addEventListener(ev, touched, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (S.pollTimer) { if (!document.hidden) lastTouch = Date.now(); schedulePoll(); } });
  function startPolling() {
    if (S.pollTimer) return;
    pollTick();
  }

  /* PROTOCOL.md says `event: row` carries the row JSON ({ts,clk,uid,name,room,edge,src,d});
     the Burrow actually sends {uid, entry} with the now-table entry. Accept both. */
  function normalizeRow(msg) {
    if (msg && msg.entry && !msg.d) {
      var e = msg.entry;
      return { ts: e.ts, clk: e.clk, uid: msg.uid, name: e.name, room: e.room, edge: e.edge, src: e.src, d: e.d || {}, _entry: e };
    }
    return msg;
  }
  function onRow(row, prevEntry) {
    row = normalizeRow(row);
    if (!row || !row.uid) return;
    var e = row._entry ? Object.assign({}, row._entry) : entryFromRow(row);
    var old = prevEntry || S.bins[row.uid];
    if (old && (old.ts || 0) > (e.ts || 0)) return;   // out-of-order replay; keep the newer
    e.stale = false; e.uid = row.uid; notePartsHad(row.uid, e.d);
    S.bins[row.uid] = e;
    // live sparklines keep the last 60 values of every numeric metric, in memory only
    var buf = S.liveBuf[row.uid] || (S.liveBuf[row.uid] = {});
    Object.keys(e.d || {}).forEach(function (k) {
      var v = e.d[k];
      if (isNum(v)) { (buf[k] = buf[k] || []).push(v); if (buf[k].length > 60) buf[k].shift(); }
    });
    S.ticker.unshift({ row: row, prev: old, at: Date.now() });
    if (S.ticker.length > 200) S.ticker.length = 200;
    S.rowListeners.forEach(function (fn) { try { fn(row, e, old); } catch (err) { console.error(err); } });
    renderHeader();
  }

  /* SSE: one stream on a Burrow (/live), one per room on the Surface (/live/1..3,
     each optional: a room whose Burrow is dark just stays disconnected).
     EventSource reconnects by itself, but after repeated failures we close it
     and retry with our own backoff so a dead edge is not hammered every second. */
  /* ?watch=<uid,...> on a stream asks that Burrow to poll those Bins' /data once a second for as
     long as we stay connected and send each reading as `event: live` (not stored anywhere).
     Changing the watch set reopens the streams, so the parameter always matches what we want. */
  function watchParam(uids) { return uids.length ? '?watch=' + uids.map(encodeURIComponent).join(',') : ''; }
  function sseUrls() {
    var w = Object.keys(S.watch);
    if (S.local) return ['/live' + watchParam(w)];
    return [0, 1, 2, 3].map(function (r) {
      return '/live/' + r + watchParam(w.filter(function (uid) { var e = S.bins[uid]; return e && String(e.room) === String(r); }));
    });
  }
  /* the live stream of the room a bin is in: 'on' | 'connecting' | 'down' (the website could not
     open it: that room's Burrow cannot be reached from outside, e.g. its tunnel is down) */
  function liveStateFor(uid) {
    var e = S.bins[uid], room = S.local ? 'local' : (e && e.room != null ? String(e.room) : null);
    var mine = S.sse.sources.filter(function (es) { return room === null || es._room === room; });
    if (mine.some(function (es) { return es._open; })) return 'on';
    var bad = S.sse.bad || {};
    if (room === null ? Object.keys(bad).length : bad[room]) return 'down';
    return 'connecting';
  }
  function setWatch(uid, on) {
    if (!!S.watch[uid] === !!on) return;
    if (on) S.watch[uid] = true; else delete S.watch[uid];
    if (S.sse.wanted) { stopSSE(true); startSSE(); }
  }
  function startSSE() {
    S.sse.wanted = true;
    if (S.sse.sources.length || !window.EventSource) return;
    sseUrls().forEach(openSSE);
  }
  function openSSE(url) {
      var es;
      try { es = new EventSource(url); } catch (e) { return; }
      es._open = false; es._url = url; es._tries = 0;
      es.addEventListener('hello', function (ev) {
        try { var h = JSON.parse(ev.data); if (h && h.bins) applyNow({ bins: Object.assign({}, S.bins, h.bins), edges: S.edges }); } catch (e) { }
      });
      es.addEventListener('row', function (ev) { try { onRow(JSON.parse(ev.data)); } catch (e) { console.warn('bad row', e); } });
      es.addEventListener('live', function (ev) { try { onRow(JSON.parse(ev.data)); } catch (e) { console.warn('bad live row', e); } });
      var rm = (url.match(/^\/live\/(\d)/) || [])[1]; es._room = rm === undefined ? 'local' : rm;     // which room's stream this is
      S.sse.bad = S.sse.bad || {};
      es.onopen = function () { if (!es._open) { es._open = true; S.sse.connected++; } S.sse.failures = 0; delete S.sse.bad[es._room]; renderHeader(); if (S.view && S.view.onSSE) S.view.onSSE(); };
      es.onerror = function () {
        if (es._open) { es._open = false; S.sse.connected--; }
        S.sse.failures++; S.sse.bad[es._room] = (S.sse.bad[es._room] || 0) + 1;
        renderHeader(); if (S.view && S.view.onSSE) S.view.onSSE();
        if (es.readyState === 2) {
          // a non-200 (the Surface says 502 for a dark room) closes the source for good;
          // the browser will not retry it, so we do, slowly, in case the room wakes up
          var i = S.sse.sources.indexOf(es); if (i >= 0) S.sse.sources.splice(i, 1);
          var delay = Math.min(60000, 5000 * Math.pow(2, es._tries++));
          setTimeout(function () { if (S.sse.wanted && !S.sse.sources.some(function (x) { return x._url === url; })) { var n = openSSE(url); if (n) n._tries = es._tries; } }, delay);
        } else if (S.sse.failures >= 3 * sseUrls().length) scheduleSSERetry();
      };
      S.sse.sources.push(es);
      return es;
  }
  function stopSSE(keepWanted) {
    S.sse.sources.forEach(function (es) { try { es.close(); } catch (e) { } });
    S.sse.sources = []; S.sse.connected = 0;
    if (!keepWanted) { S.sse.wanted = false; clearTimeout(S.sse.timer); S.sse.timer = null; }
  }
  function scheduleSSERetry() {
    if (S.sse.timer) return;
    var attempt = Math.min(6, Math.floor(S.sse.failures / sseUrls().length));
    var delay = Math.min(60000, 2000 * Math.pow(2, attempt));
    stopSSE(true);
    S.sse.timer = setTimeout(function () { S.sse.timer = null; if (S.sse.wanted) startSSE(); }, delay);
  }
  function sseState() {
    if (S.sse.connected > 0) return 'on';
    if (!S.sse.wanted) return 'off';
    return S.sse.failures ? 'down' : 'connecting';
  }

  /* ---- header -------------------------------------------------------- */
  function renderHeader() {
    var now = nowS(), counts = { ok: 0, warn: 0, alarm: 0, stale: 0 };
    Object.keys(S.bins).forEach(function (uid) { counts[statusOf(S.bins[uid], now)]++; });
    var c = $('#counts'), want = S.wallStatus || '';
    var chtml = ['ok', 'warn', 'alarm', 'stale'].map(function (k) {
      var n = counts[k], on = want === k;
      return '<button type="button" class="count ' + k + (on ? ' on' : '') + '" data-status="' + k + '" aria-pressed="' + on + '" data-tip-title="' + STATUS_LABEL[k] + ' · ' + n + ' bin' + (n === 1 ? '' : 's') + '" data-tip="' + esc(STATUS_MEANS[k]) + '" data-tip-foot="' +
        (on ? 'The wall is showing just these. Click again for every bin.' : 'Click to see ' + (n === 1 ? 'this bin' : 'these bins') + ' on the wall.') + '"><i></i>' + n + ' <span class="sr-only">' + STATUS_LABEL[k] + '</span></button>';
    }).join('');
    if (c.dataset.sig !== chtml) {          // only when a number or the choice changed: a pill under the mouse is not swapped out every second
      c.dataset.sig = chtml; c.innerHTML = chtml;
      if (tipForGone()) tipHide();
    }
    if (!c.onclick) c.onclick = function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-status]') : null; if (!b) return;
      var k = b.getAttribute('data-status');
      S.wallStatus = S.wallStatus === k ? '' : k;
      if (S.view && S.view.setStatus) S.view.setStatus(S.wallStatus); else navigate('/');      // the wall, with just those
      tipHide(); renderHeader();
    };
    var eg = $('#edges');
    eg.innerHTML = Object.keys(S.edges).sort().map(function (name) {
      var e = S.edges[name] || {}, up = isNum(e.ts) && now - e.ts < 300;
      var clk = e.clk || '?', cloud = e.cloud_ok;
      var staff = !S.local && S.me && (S.me.role === 'teacher' || S.me.role === 'admin');
      return '<span class="edge ' + (up ? '' : 'down') + '"' + (staff ? ' role="link" tabindex="0" data-goto="/admin/edges#dev-' + esc(name) + '"' : '') + ' data-tip-title="' + esc(name) + (up ? ' · reporting' : ' · NOT reporting') + '" data-tip="' +
        esc('A Burrow: the small computer in room ' + e.room + ' that listens to the bins near it and passes their readings on.' +
          '\n• ' + (up ? 'heard in the last 5 minutes' : 'last heard ' + ago(e.ts)) +
          '\n• clock: ' + (clk === 'ntp' ? 'set from the internet (ntp)' : clk === 'peer' ? 'copied from another Burrow (peer)' : clk === 'free' ? 'running free: its times may be off' : clk) +
          (isNum(e.castings) ? '\n• ' + e.castings + ' blocks of readings kept' + (e.unverified ? ', ' + e.unverified + ' not yet confirmed by the website' : '') : '') +
          (e.cloud_ok === false ? '\n• it cannot reach the website right now' : '')) + '"' + (staff ? ' data-tip-foot="Click for this Burrow on the Devices page."' : '') + '>' +
        '<i></i>' + esc(e.edge || name) + ' <span class="muted">R' + esc(e.room) + '</span>' +
        ' <span class="clk ' + esc(clk) + '">' + esc(clk) + '</span>' +
        ' <span class="cloud ' + (cloud ? 'ok' : '') + '">' + (cloud ? 'cloud ok' : (S.local ? 'no cloud' : '')) + '</span></span>';
      /* (the count of readings kept, and how many are not yet confirmed, came and went on the chip and
         moved the bar: they are in the chip's hover card instead) */
    }).join('');
    if (!eg.onclick) {
      eg.onclick = function (ev) { var a = ev.target.closest ? ev.target.closest('[data-goto]') : null; if (a) { tipHide(); navigate(a.getAttribute('data-goto')); } };
      eg.onkeydown = function (ev) { if (ev.key === 'Enter' && ev.target.getAttribute && ev.target.getAttribute('data-goto')) { tipHide(); navigate(ev.target.getAttribute('data-goto')); } };
    }
    var live = $('#live'), st = sseState();
    live.className = 'live ' + (st === 'on' ? 'on' : '');
    live.title = st === 'on' ? 'live stream connected' : st === 'down' ? 'live stream down; polling' : st === 'connecting' ? 'connecting…' : 'polling';
    $('#live span').textContent = st === 'on' ? (Object.keys(S.watch).length ? 'live 1/s' : 'live') : st === 'down' ? 'polling' : st === 'connecting' ? 'connecting' : 'polling';
    var ck = $('#clock');
    ck.innerHTML = S.lastNow ? '<b>' + clock(Math.floor(S.lastNow / 1000)) + '</b> <span>' + ageTick(Math.floor(S.lastNow / 1000)) + '</span>' : 'loading…';
    // nav highlights + who's signed in
    document.querySelectorAll('.nav a').forEach(function (a) {
      var p = a.getAttribute('href').replace(/\.html$/, '');      // the website serves /bluetooth.html as /bluetooth, a Burrow as written
      a.classList.toggle('on', p === '/' ? location.pathname === '/' : location.pathname.indexOf(p) === 0);
    });
    var role = S.me && S.me.role;
    $('#nav-admin').hidden = !(role === 'teacher' || role === 'admin');
    var who = $('#whoami');
    if (!S.local && S.me && S.me.ok) {
      who.hidden = false;
      var html = 'signed in as <b>' + esc(S.me.first_name || S.me.name || role) + '</b>' +
        (S.me.team && S.me.team.name ? ' · ' + esc(S.me.team.name) : '') + ' <button type="button" id="signout">sign out</button>';
      if (who._html !== html) {   // rebuilt only on change, so a focused sign-out button survives the per-row re-render
        who.innerHTML = html; who._html = html;
        $('#signout').onclick = function () { api('/api/logout', { method: 'POST', body: {} }).catch(function () { }).then(function () { S.me = { ok: false }; render(); }); };
      }
    } else if (!S.local && S.me) {
      who.hidden = false;
      var h2 = '<a href="/login" id="signin">sign in</a> <span class="muted">to send messages or change things</span>';
      if (who._html !== h2) { who.innerHTML = h2; who._html = h2; }
    } else { who.hidden = true; who._html = null; }
  }
  // relative times drift; refresh the header text once a second (cheap)
  setInterval(function () { if (S.lastNow) { var ck = $('#clock span'); if (ck) ck.textContent = ageTick(Math.floor(S.lastNow / 1000)); } }, 1000);

  /* ---- routing ------------------------------------------------------- */
  function parseRoute(path) {
    var m;
    if (path === '/' || path === '' || path === '/index.html') return { name: 'wall' };
    if ((m = path.match(/^\/bin\/([^/]+)\/?$/))) return { name: 'bin', uid: decodeURIComponent(m[1]) };
    // the live page lives at /feed: on a Burrow GET /live IS the SSE stream (server.py), so it can't be a page there
    if (path === '/feed' || path === '/feed/' || path === '/live/') return { name: 'live' };
    if ((m = path.match(/^\/signal(?:\/([0-3]))?\/?$/))) return { name: 'signal', room: m[1] != null ? Number(m[1]) : null };
    if (path === '/login') return { name: 'login' };
    if (path.indexOf('/admin') === 0) return { name: 'admin', tab: path.split('/')[2] || 'edges' };
    if (path === '/about') return { name: 'about' };
    // the newspapers: /news (the paper this reader gets), /news/world, /news/c/<class>, /news/bin/<uid>
    if (path === '/news' || path === '/news/') return { name: 'news' };
    if (path === '/news/world') return { name: 'news', key: 'world' };
    if ((m = path.match(/^\/news\/c\/([^/]+)\/?$/))) return { name: 'news', key: decodeURIComponent(m[1]) };
    if ((m = path.match(/^\/news\/bin\/([^/]+)\/?$/))) return { name: 'news', uid: decodeURIComponent(m[1]) };
    return { name: 'wall' };
  }
  var NEEDS_LOGIN = { login: true, admin: true, signal: true };
  /* which pages are popular: one count per page opened (by page, never by person) */
  var lastCounted = null;
  function countView(path, key) {
    var k = path + '|' + (key || ''); if (k === lastCounted) return; lastCounted = k;
    try { fetch('/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: path, key: key || '' }), keepalive: true }).catch(function () { }); } catch (e) { }
  }
  /* the newspapers load their own scripts the first time they are opened (the rest of the site never needs them) */
  var NEWS_FILES = ['engine.js', 'copy-soil.js', 'copy-moist.js', 'copy-air.js', 'copy-surface.js', 'copy-combos.js', 'copy-combos2.js', 'copy-papers.js', 'copy-quirks.js', 'copy-events.js', 'copy-events2.js', 'copy-fillers.js', 'copy-fillers2.js', 'art.js', 'page.js'];
  var newsLoading = null;
  function loadNews() {
    if (newsLoading) return newsLoading;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/news/page.css'; document.head.appendChild(css);
    newsLoading = NEWS_FILES.reduce(function (p, f) {
      return p.then(function () { return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = '/news/' + f; s.onload = ok; s.onerror = function () { bad(new Error('could not load ' + f)); }; document.head.appendChild(s); }); });
    }, Promise.resolve());
    newsLoading.catch(function () { newsLoading = null; });
    return newsLoading;
  }
  function viewNews(main, r) {
    if (S.local) { main.appendChild(el('div', 'card empty', 'The newspapers are on the website.')); return { destroy: function () { } }; }
    var inner = null, gone = false;
    main.appendChild(el('div', 'np-loading', 'Hot off the press…'));
    loadNews().then(function () {
      if (gone) return;
      main.innerHTML = '';
      inner = window.News.mountPage(main, r, { S: S, api: api, navigate: navigate, nowS: nowS, ago: ago,
        hit: function (path, key) { countView(path, key); } });
    }).catch(function (e) { main.innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; });
    return { onNow: function () { if (inner && inner.onNow) inner.onNow(); }, destroy: function () { gone = true; if (inner && inner.destroy) inner.destroy(); } };
  }
  function navigate(path) { if (location.pathname !== path) history.pushState(null, '', path); render(); }
  document.addEventListener('click', function (ev) {
    if (STATIC) return;      // a real page load brings the app
    var a = ev.target.closest && ev.target.closest('a[href]');
    if (!a || a.target || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var href = a.getAttribute('href');
    if (href.charAt(0) !== '/' || href.indexOf('/api/') === 0 || /\.html(\?|#|$)/.test(href) || a.hasAttribute('download')) return;   // other .html files are their own pages
    ev.preventDefault(); navigate(href);
  });
  window.addEventListener('popstate', render);

  function render() {
    if (STATIC) {
      if (S.me && !S.local && !S.me.ok) { location.reload(); return; }     // signed out on a login-only page: the server sends the login form
      if (S.me) startPolling();
      renderHeader(); return;
    }
    var r = parseRoute(location.pathname);
    var main = $('#view');
    if (S.view && S.view.destroy) S.view.destroy();
    S.view = null; S.rowListeners = [];
    main.innerHTML = '';
    document.body.classList.remove('print-cards');
    if (!S.me) { main.appendChild(el('div', 'empty', 'connecting…')); return; }
    // Surface, not signed in: viewing is open to anyone; the pages that change things (admin) or
    // reach into a room (the signal meter) show the login form, URL kept so signing in lands back here
    if (!S.local && !S.me.ok && NEEDS_LOGIN[r.name]) { S.view = viewLogin(main); renderHeader(); return; }
    S.route = r;
    startPolling();   // the header (counts, edges, clock) is on every page
    var v = { wall: viewWall, bin: viewBin, live: viewLive, signal: viewSignal, login: viewLogin, admin: viewAdmin, about: viewAbout, news: viewNews }[r.name];
    if (!S.local && r.name !== 'news') countView(location.pathname);
    S.view = v(main, r);
    renderHeader();
  }

  /* ---- view: status wall --------------------------------------------- */
  /* A bin's air sensor (BME280). A board with ONE of them shows it as AIR on its screen whichever
     address it answers at (0x76 "in" or 0x77 "out"), and so does the wall; only a board with both
     has an inside (air) and an outside (room) reading. 2026-12-07: every sensor fitted so far
     answers at 0x77, and the wall, reading "in" only, showed no air temperature for any bin. */
  function airOf(d) {
    var hasIn = isNum(d.in_temp_c) || isNum(d.in_hum_pct) || isNum(d.in_press_hpa);
    var hasOut = isNum(d.out_temp_c) || isNum(d.out_hum_pct) || isNum(d.out_press_hpa);
    var w = hasIn || !hasOut ? 'in' : 'out';
    return { t: d[w + '_temp_c'], h: d[w + '_hum_pct'], p: d[w + '_press_hpa'], room: hasIn && hasOut ? d.out_temp_c : null };
  }
  /* what a bin can be filtered by: a sensor that is sending a number right now */
  var SENSORS = [
    ['air', 'air temp', function (d) { return isNum(airOf(d).t); }],
    ['hum', 'air humidity', function (d) { return isNum(airOf(d).h); }],
    ['press', 'air pressure', function (d) { return isNum(airOf(d).p); }],
    ['moist', 'soil moisture', function (d) { return moistures(d).length > 0; }],
    ['soil', 'soil temp', function (d) { return Array.isArray(d.probe_temps_c) && d.probe_temps_c.some(isNum); }],
    ['surface', 'surface distance', function (d) { return isNum(d.surface_mm); }],
    ['light', 'light', function (d) { return isNum(d.light_pct) || isNum(d.lux); }],
    ['sound', 'sound', function (d) { return isNum(d.sound_pct); }]
  ];
  /* ---- the wall's advanced filter: every thing a bin can be asked about -----------------------
     type num: above / below / between / exactly / has a reading / has no reading (a list of
     numbers, like the soil probes, passes when ANY of them does); choice: is / is not, picked from
     what the bins on the wall actually say; text: contains / does not contain. */
  function numsOf(v) { return Array.isArray(v) ? v.filter(isNum) : isNum(v) ? [v] : []; }
  function dOf(e) { return (e && e.d) || {}; }
  var WALL_FIELDS = [
    { k: 'burrow', label: 'Burrow', type: 'choice', get: function (e) { return e.edge; } },
    { k: 'since', label: 'time since last reading', type: 'num', unit: 'min', get: function (e, now) { return isNum(e.ts) ? Math.max(0, (now - e.ts) / 60) : null; } },
    { k: 'status', label: 'status', type: 'choice', get: function (e, now) { return STATUS_LABEL[statusOf(e, now)]; } },
    { k: 'cls', label: 'class', type: 'choice', get: function (e) { var c = classOf(e); return c ? c.cls : null; } },
    { k: 'period', label: 'period', type: 'choice', get: function (e) { return periodOf(e); } },
    { k: 'room', label: 'room', type: 'choice', get: function (e) { return roomOf(e); } },
    { k: 'team', label: 'team name', type: 'text', get: function (e) { return teamOf(e); } },
    { k: 'bin', label: 'bin number', type: 'num', get: function (e) { return binNoOf(e); } },
    { k: 'air', label: 'air temp', type: 'num', unit: '°C', get: function (e) { return airOf(dOf(e)).t; } },
    { k: 'hum', label: 'air humidity', type: 'num', unit: '%', get: function (e) { return airOf(dOf(e)).h; } },
    { k: 'press', label: 'air pressure', type: 'num', unit: 'hPa', get: function (e) { return airOf(dOf(e)).p; } },
    { k: 'soil', label: 'soil temp (any probe)', type: 'num', unit: '°C', get: function (e) { return dOf(e).probe_temps_c; } },
    { k: 'moist', label: 'soil moisture (any probe)', type: 'num', unit: '%', get: function (e) { return [dOf(e).moist1_pct, dOf(e).moist2_pct]; } },
    { k: 'surface', label: 'surface distance', type: 'num', unit: 'mm', get: function (e) { return dOf(e).surface_mm; } },
    { k: 'light', label: 'light', type: 'num', unit: '%', get: function (e) { return dOf(e).light_pct; } },
    { k: 'sound', label: 'sound', type: 'num', unit: '%', get: function (e) { return dOf(e).sound_pct; } },
    { k: 'missing', label: 'parts not answering', type: 'num', get: function (e) { var q = partsOk(dOf(e), e.uid); return q.total ? q.total - q.ok : null; } },
    { k: 'rssi', label: 'Wi-Fi signal', type: 'num', unit: 'dBm', get: function (e) { return dOf(e).rssi; } },
    { k: 'net', label: 'Wi-Fi network', type: 'choice', get: function (e) { return dOf(e).net; } },
    { k: 'code', label: 'code version', type: 'choice', get: function (e) { return dOf(e).code; } },
    { k: 'up', label: 'time since the board started', type: 'num', unit: 'h', get: function (e) { return isNum(dOf(e).up) ? dOf(e).up / 3600 : null; } },
    { k: 'buffered', label: 'readings waiting on the board', type: 'num', get: function (e) { return dOf(e).buffered; } }
  ];
  var WALL_OPS = {
    num: [['gt', 'is above'], ['lt', 'is below'], ['between', 'is between'], ['eq', 'is exactly'], ['has', 'has a reading'], ['none', 'has no reading']],
    choice: [['is', 'is'], ['not', 'is not']],
    text: [['has', 'contains'], ['not', 'does not contain']]
  };
  function wallField(k) { for (var i = 0; i < WALL_FIELDS.length; i++) if (WALL_FIELDS[i].k === k) return WALL_FIELDS[i]; return null; }
  function choiceText(v) { return v == null || v === '' ? '(none)' : String(v); }
  function toNum(x) { var n = parseFloat(x); return isNaN(n) ? null : n; }
  /* does this bin pass one condition? A condition not filled in yet passes (it is not a condition yet). */
  function wallRuleOk(r, e, now) {
    var f = wallField(r.f); if (!f) return true;
    var v = f.get(e, now);
    if (f.type === 'num') {
      var vals = numsOf(v), a = toNum(r.a), b = toNum(r.b);
      if (r.op === 'has') return vals.length > 0;
      if (r.op === 'none') return vals.length === 0;
      if (a === null || (r.op === 'between' && b === null)) return true;
      var lo = Math.min(a, b === null ? a : b), hi = Math.max(a, b === null ? a : b);
      return vals.some(function (x) { return r.op === 'gt' ? x > a : r.op === 'lt' ? x < a : r.op === 'between' ? x >= lo && x <= hi : Math.abs(x - a) < 0.05; });
    }
    if (f.type === 'choice') {
      if (r.a == null || r.a === '') return true;
      return (choiceText(v) === r.a) === (r.op !== 'not');
    }
    var needle = String(r.a || '').trim().toLowerCase();
    if (!needle) return true;
    return (String(v || '').toLowerCase().indexOf(needle) >= 0) === (r.op !== 'not');
  }
  /* for sorting and grouping: one comparable value per bin (the lowest of a list), nothing last */
  function wallValue(f, e, now) {
    var v = f.get(e, now);
    if (f.type === 'num') { var vals = numsOf(v); return vals.length ? Math.min.apply(null, vals) : null; }
    return v == null || v === '' ? null : v;
  }
  function wallCmp(x, y) {
    if (x == null || y == null) return (x == null) - (y == null);
    if (isNum(x) && isNum(y)) return x - y;
    return String(x).localeCompare(String(y), undefined, { numeric: true });
  }
  function hasSensor(key, e) { for (var i = 0; i < SENSORS.length; i++) if (SENSORS[i][0] === key) return SENSORS[i][2]((e && e.d) || {}); return true; }
  function tileHTML(e, now) {
    var d = e.d || {}, st = statusOf(e, now), p = partsOk(d, e.uid), ms = moistures(d);
    var probes = Array.isArray(d.probe_temps_c) ? d.probe_temps_c.filter(isNum) : [];
    var air = airOf(d), t = air.t;
    var tCls = isNum(t) ? (t > 30 || t < 10 ? 'bad' : t > 27 || t < 15 ? 'meh' : '') : '';
    function mCls(m) { return !isNum(m) ? '' : m < 15 ? 'bad' : m < 25 ? 'meh' : ''; }
    /* Every tile has the same readings in the same places, a dash where a bin has none: a value
       is found by where it is, down the whole wall (they used to come and go, so the same reading
       sat in different places on neighbouring tiles). Each value sits in a box with a border that
       is see-through until the wall marks it (data-f: the advanced filter's name for it), so
       marking a value never moves anything. Room temp, only on a board with two air sensors,
       comes last, where it shifts nothing. */
    function cell(f, label, html, two) { return '<div class="rd"><span class="k">' + label + '</span><span class="v' + (two ? ' two' : '') + '" data-f="' + f + '">' + html + '</span></div>'; }
    var rd = '';
    rd += cell('air', 'air temp', '<span class="' + tCls + '">' + f1(t) + '</span><small>°C</small>');
    rd += cell('hum', 'air humidity', f1(air.h) + '<small>%</small>');
    rd += cell('soil', 'soil temp', (probes.length ? probes.map(function (x) { return f1(x); }).join('<small> · </small>') : '–') + '<small>°C</small>', probes.length > 1);
    rd += cell('moist', 'soil moisture', (ms.length ? [d.moist1_pct, d.moist2_pct].filter(isNum).map(function (m) { return '<span class="' + mCls(m) + '">' + f1(m) + '</span>'; }).join('<small> · </small>') : '–') + '<small>%</small>', ms.length > 1);
    rd += cell('press', 'air pressure', (isNum(air.p) ? Math.round(air.p) : '–') + '<small> hPa</small>');
    rd += cell('surface', 'surface', (isNum(d.surface_mm) ? Math.round(d.surface_mm) : '–') + '<small> mm</small>');
    if (isNum(air.room)) rd += '<div class="rd"><span class="k">room temp</span><span class="v">' + f1(air.room) + '<small>°C</small></span></div>';
    var c = classOf(e);
    function mark(f, html) { return '<span class="hf" data-f="' + f + '">' + html + '</span>'; }
    return '<div class="who"><span>' + mark('period', 'P' + esc(periodOf(e) != null ? periodOf(e) : '?')) + (c ? ' · ' + (c.tbin != null ? 'bin ' + esc(c.tbin) : 'group ' + esc(c.group)) + ' · Pico ' : ' · Bin ') + mark('bin', esc(binNoOf(e) != null ? binNoOf(e) : '?')) + '</span>' +
      '<span class="lamp hf" data-f="status" title="' + esc(statusWhy(e, now)) + '"><i></i>' + STATUS_LABEL[st] + '</span></div>' +
      '<div class="team" title="' + esc(teamOf(e)) + '"><span class="hf" data-f="team">' + esc(teamOf(e)) + '</span></div>' +
      '<div class="readings">' + rd + '</div>' +
      '<div class="foot"><span class="parts hf ' + (p.total && p.ok < p.total ? 'bad' : '') + '" data-f="missing" data-tip-title="Parts: ' + (p.total ? p.ok + ' of ' + p.total + ' answering' : 'none reported') + '" data-tip="' + esc(partsTip(d, e.uid) || 'The board has not said which parts it has.') + '">' +
      (p.total ? 'parts ' + p.ok + '/' + p.total : 'parts –') + '</span>' +
      '<span class="via" data-tip-title="How it reaches the website" data-tip="' + esc((d.mode ? 'Wi-Fi: ' + d.mode + ' (joined: on a Burrow\'s network; ap: its own hotspot)\n' : '') + '• through ' + (e.edge || 'no Burrow') + (isNum(d.rssi) ? '\n• signal ' + d.rssi + ' dBm (above -60 strong, below -75 weak)' : '')) + '">' +
        (d.mode ? esc(d.mode) + ' · ' : '') + mark('burrow', esc(e.edge || '–')) + (isNum(d.rssi) ? ' ' + mark('rssi', d.rssi + ' dBm') : '') + '</span>' +
      '<span class="age hf agefix" data-f="since" data-ts="' + (e.ts || 0) + '">' + agoFixed(e.ts) + '</span></div>';
  }

  var SKINS = [['', 'Standard wall'], ['deck', 'Skin: Flight Deck'], ['bin', 'Skin: The Living Bin'], ['board', 'Skin: The Leaderboard'],
    ['net', 'Skin: WORM//NET'], ['paper', 'The newspapers (The Daily Worm and friends)'], ['orbital', 'Skin: Orbital'], ['garden', 'Skin: Worm Ranch']];
  function viewWall(main) {
    var NO_CLASS = '(no class yet)';        // a Pico that is in nobody's class list
    /* a link from another page says which bins to show: /?burrow=burrow1, /?bins=<uid>,<uid>,
       /?status=warn, /?teacher=<name>, /?period=2. Applied once; the address goes back to "/". */
    var linked = (function () {
      var q = new URLSearchParams(location.search), o = {};
      if (q.get('burrow')) o.burrow = q.get('burrow');
      if (q.get('bins')) o.bins = q.get('bins').split(',').filter(Boolean);
      if (STATUS_LABEL[q.get('status')]) S.wallStatus = q.get('status');
      if (q.get('teacher')) o.cls = q.get('teacher');
      if (/^\d$/.test(q.get('period') || '')) o.period = q.get('period');
      if (location.search && !/[?&]skin=/.test(location.search)) history.replaceState(null, '', '/');
      return o;
    })();
    var filter = { burrow: linked.burrow || '', bins: linked.bins || null, status: S.wallStatus || '', q: '', cls: linked.cls || '', period: linked.period || '', stat: '', has: '', quick: (function () { try { return localStorage.getItem('dash.quick') || ''; } catch (x) { return ''; } })(), seen: (function () { try { return localStorage.getItem('dash.seen') || ''; } catch (x) { return ''; } })() };
    var tiles = {};   // uid -> {a, sig, group}
    var tb = el('div', 'toolbar');
    tb.innerHTML = '<label class="sr-only" for="look">look</label><select id="look" title="How the wall looks: the standard tiles, or one of the mission-control skins for a big screen">' +
      SKINS.map(function (s) { return '<option value="' + s[0] + '">' + s[1] + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn ghost sm" id="skinfull" hidden title="the skin on the whole screen (Esc to leave)">full screen</button>' +
      '<span id="filters"><label class="sr-only" for="q">filter by team</label><input type="text" id="q" placeholder="filter teams…" autocomplete="off">' +
      '<label class="sr-only" for="fteacher">teacher</label><select id="fteacher" title="One teacher\'s bins (the class lists say whose a bin is). Signed out, classes go by a letter, not a name."><option value="">all teachers</option></select>' +
      '<label class="sr-only" for="fper">period</label><select id="fper"><option value="">all periods</option>' + [1, 2, 3, 4, 5, 6, 7].map(function (p) { return '<option>' + p + '</option>'; }).join('') + '</select>' +
      '<label class="sr-only" for="fseen">seen</label><select id="fseen" title="Active: a reading in the last 2 minutes. Dropped: its last reading is 2 to 4 minutes old, so it went quiet in the last 2 minutes.">' +
      [['', 'all bins'], ['recent', 'active or just dropped (2 min)'], ['active', 'active in the last 2 min'], ['dropped', 'dropped in the last 2 min']].map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>' +
      '<label class="sr-only" for="fstatus">status</label><select id="fstatus" title="NOMINAL, WARN, ALARM or STALE: the same as the coloured counts at the very top">' +
      '<option value="">any status</option>' + ['ok', 'warn', 'alarm', 'stale'].map(function (k) { return '<option value="' + k + '">' + STATUS_LABEL[k] + '</option>'; }).join('') + '</select>' +
      '<label class="sr-only" for="fhas">sensor</label><select id="fhas" title="Show only the bins whose board is sending this reading right now. The number is how many bins have it.">' +
      '<option value="">any sensor</option>' + SENSORS.map(function (s) { return '<option value="' + s[0] + '">has ' + s[1] + '</option>'; }).join('') + '</select>' +
      '<label class="sr-only" for="fquick">quick filter</label><select id="fquick" hidden title="Ready-made filters, made by the admin"></select>' +
      '<button type="button" class="btn ghost sm" id="advbtn" aria-expanded="false" title="Conditions on anything a bin reports, and how to group and sort the wall">advanced filters</button>' +
      '<span id="linkedchip"></span><span class="hint" id="shown"></span></span>';
    var statbar = el('div', 'statbar'); statbar.setAttribute('aria-label', 'bins on the air'); main.appendChild(statbar);
    main.appendChild(tb);
    /* ---- advanced filters: conditions picked from lists, match all or any, group by, sort by.
       Kept on this browser. They work together with the quick filters above (both must pass). */
    /* adv.root is a tree: a group {type:'group', op:'all'|'any', not, items:[...]} of conditions
       {f, op, a, b, not} and of groups (the parentheses). NOT turns a condition or a whole group
       round. A condition not filled in yet, and a group with nothing filled in, count for nothing. */
    function newGroup(op) { return { type: 'group', op: op || 'all', not: false, items: [] }; }
    function cleanNode(n, depth) {
      if (!n || typeof n !== 'object') return null;
      if (n.type === 'group') {
        if (depth > 6) return null;
        return { type: 'group', op: n.op === 'any' ? 'any' : 'all', not: !!n.not, items: (Array.isArray(n.items) ? n.items : []).map(function (x) { return cleanNode(x, depth + 1); }).filter(Boolean) };
      }
      var f = wallField(n.f); if (!f) return null;
      var ops = WALL_OPS[f.type].map(function (o) { return o[0]; });
      return { f: n.f, op: ops.indexOf(n.op) >= 0 ? n.op : ops[0], a: n.a == null ? '' : String(n.a), b: n.b == null ? '' : String(n.b), not: !!n.not };
    }
    function cleanDef(j) {
      var d = { root: newGroup('all'), group: '', sort: '', dir: 'asc' };
      if (!j || typeof j !== 'object') return d;
      if (j.root) d.root = cleanNode(j.root, 0) || newGroup('all');
      else if (Array.isArray(j.rules)) { d.root = cleanNode({ type: 'group', op: j.match === 'any' ? 'any' : 'all', items: j.rules }, 0); }   // the flat list of the first version
      if (d.root.type !== 'group') d.root = { type: 'group', op: 'all', not: false, items: [d.root] };
      d.group = j.group === 'none' || wallField(j.group) ? j.group : '';
      d.sort = wallField(j.sort) ? j.sort : '';
      d.dir = j.dir === 'desc' ? 'desc' : 'asc';
      return d;
    }
    var adv = (function () {
      var j = null; try { j = JSON.parse(localStorage.getItem('dash.adv') || 'null'); } catch (x) { }
      var d = cleanDef(j); d.open = !!(j && j.open);
      return d;
    })();
    function advSave() { try { localStorage.setItem('dash.adv', JSON.stringify(adv)); } catch (x) { } }
    function advRuleFilled(r) { var f = wallField(r.f); return !!f && ((f.type === 'num' && (r.op === 'has' || r.op === 'none')) || (r.a != null && String(r.a).trim() !== '' && (r.op !== 'between' || (r.b != null && String(r.b).trim() !== '')))); }
    /* the tree with everything unfinished left out; null when nothing is left */
    function prune(n) {
      if (n.type !== 'group') return advRuleFilled(n) ? n : null;
      var items = n.items.map(prune).filter(Boolean);
      return items.length ? { type: 'group', op: n.op, not: n.not, items: items } : null;
    }
    function evalNode(n, e, now) {
      var v = n.type === 'group' ? (n.op === 'any' ? n.items.some(function (x) { return evalNode(x, e, now); }) : n.items.every(function (x) { return evalNode(x, e, now); })) : wallRuleOk(n, e, now);
      return n.not ? !v : v;
    }
    function countRules(n) { return !n ? 0 : n.type === 'group' ? n.items.reduce(function (a, x) { return a + countRules(x); }, 0) : 1; }
    /* What the eye should find: every value that is in the question asked gets a coloured box on
       every tile (its border and a tint: reserved space, nothing moves), one colour per thing asked
       about; the value the wall is sorted by gets a dashed line round it, green for lowest first,
       red for highest first. The same colour marks that condition in the panel. Done with one
       style sheet, so no tile is redrawn. */
    var HL_COLORS = ['#2E7DBC', '#8E44AD', '#00897B', '#C2185B', '#B7791F', '#5C6BC0', '#6D4C41'];
    var hlStyle = el('style'); main.appendChild(hlStyle);
    var hlSig = null, hlColors = {};
    function fieldsOf(n, out) { if (!n) return out; if (n.type === 'group') n.items.forEach(function (x) { fieldsOf(x, out); }); else if (out.indexOf(n.f) < 0) out.push(n.f); return out; }
    function applyHighlights() {
      var asked = fieldsOf(advTree, []); fieldsOf(quickTree, asked);
      if (filter.has && asked.indexOf(filter.has) < 0) asked.push(filter.has);
      if (filter.status && asked.indexOf('status') < 0) asked.push('status');
      if (filter.burrow && asked.indexOf('burrow') < 0) asked.push('burrow');
      var sig = asked.join(',') + '|' + adv.sort + '|' + adv.dir;
      if (sig === hlSig) return;
      hlSig = sig; hlColors = {};
      var css = asked.map(function (f, i) {
        var c = HL_COLORS[i % HL_COLORS.length]; hlColors[f] = c;
        return '.wall .tile [data-f="' + f + '"] { border-color: ' + c + '; background: ' + c + '22; }';
      }).join('\n');
      if (adv.sort) css += '\n.wall .tile [data-f="' + adv.sort + '"] { outline: 2px dashed ' + (adv.dir === 'desc' ? 'var(--alarm)' : '#2E9D43') + '; outline-offset: 1px; }';
      hlStyle.textContent = css;
    }
    var advTree = prune(adv.root);          // what is applied: worked out again whenever the panel changes
    function advOk(e, now) { return !advTree || evalNode(advTree, e, now); }
    /* in words, with the parentheses: soil moisture is exactly 100 AND NOT (Burrow is burrow1 OR ...) */
    function describe(n, top) {
      if (!n) return '';
      if (n.type !== 'group') {
        var f = wallField(n.f), opl = (WALL_OPS[f.type].filter(function (o) { return o[0] === n.op; })[0] || [])[1] || n.op;
        var val = f.type === 'num' ? (n.op === 'has' || n.op === 'none' ? '' : ' ' + n.a + (n.op === 'between' ? ' and ' + n.b : '') + (f.unit ? ' ' + f.unit : '')) : ' ' + (f.type === 'text' ? '"' + n.a + '"' : n.a);
        return (n.not ? 'NOT ' : '') + f.label + ' ' + opl + val;
      }
      var inner = n.items.map(function (x) { return describe(x, false); }).join(n.op === 'any' ? ' OR ' : ' AND ');
      return n.not ? 'NOT (' + inner + ')' : (top || n.items.length < 2 ? inner : '(' + inner + ')');
    }
    function nodeAt(path) { var n = adv.root; if (path) path.split('.').forEach(function (i) { n = n && n.items ? n.items[Number(i)] : null; }); return n; }
    function parentOf(path) { var parts = path.split('.'), i = Number(parts.pop()); return [nodeAt(parts.join('.')), i]; }
    /* saved on this browser, by name; and the ones an admin published for everyone (the quick filters) */
    var savedFilters = (function () { try { var j = JSON.parse(localStorage.getItem('dash.adv.saved') || '[]'); return Array.isArray(j) ? j.filter(function (x) { return x && x.name && x.def; }) : []; } catch (x) { return []; } })();
    function savedStore() { try { localStorage.setItem('dash.adv.saved', JSON.stringify(savedFilters)); } catch (x) { } }
    var published = [], quickTree = null;
    function setQuick(name) {
      filter.quick = name || '';
      var f = published.filter(function (x) { return x.name === filter.quick; })[0];
      quickTree = f ? prune(cleanDef(f.def).root) : null;
      if (!f) filter.quick = '';
      try { localStorage.setItem('dash.quick', filter.quick); } catch (x) { }
      var sel = $('#fquick', tb); if (sel) sel.value = filter.quick;
    }
    function drawQuick() {
      var sel = $('#fquick', tb);
      sel.hidden = !published.length;
      sel.innerHTML = '<option value="">quick filter…</option>' + published.map(function (x) { return '<option value="' + esc(x.name) + '">' + esc(x.name) + '</option>'; }).join('');
      setQuick(filter.quick);
    }
    function loadPublished() {
      if (S.local) return;
      api('/api/filters').then(function (j) { published = (j && j.filters) || []; drawQuick(); advRender(); draw(); }).catch(function () { });
    }
    var advp = el('div', 'card advp'); advp.hidden = true; main.appendChild(advp);
    function advChoices(f) {
      var now = nowS(), seen = {};
      Object.keys(S.bins).forEach(function (uid) { seen[choiceText(f.get(S.bins[uid], now))] = 1; });
      return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
    }
    function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (String(v) === String(cur == null ? '' : cur) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    function notBtn(n, path) { return '<button type="button" class="btn sm notbtn ' + (n.not ? 'on' : 'ghost') + '" data-act="not" data-path="' + path + '" aria-pressed="' + !!n.not + '" title="NOT: turn this ' + (n.type === 'group' ? 'whole group' : 'condition') + ' round">NOT</button> '; }
    function ruleHTML(r, path) {
      var f = wallField(r.f), ops = WALL_OPS[f.type], val = '', at = ' data-path="' + path + '"';
      if (f.type === 'choice') { var ch = advChoices(f); if (r.a && ch.indexOf(r.a) < 0) ch.unshift(r.a); val = '<select' + at + ' data-p="a" aria-label="value"><option value="">choose…</option>' + ch.map(function (c) { return opt(c, c, r.a); }).join('') + '</select>'; }
      else if (f.type === 'text') val = '<input type="text"' + at + ' data-p="a" aria-label="text" value="' + esc(r.a || '') + '" placeholder="text">';
      else if (r.op !== 'has' && r.op !== 'none') val = '<input type="number" step="any"' + at + ' data-p="a" aria-label="value" value="' + esc(r.a == null ? '' : r.a) + '">' +
        (r.op === 'between' ? ' and <input type="number" step="any"' + at + ' data-p="b" aria-label="second value" value="' + esc(r.b == null ? '' : r.b) + '">' : '') + (f.unit ? ' <span class="muted">' + esc(f.unit) + '</span>' : '');
      return '<div class="advrow" data-node="' + path + '">' + notBtn(r, path) + '<select' + at + ' data-p="f" aria-label="what">' + WALL_FIELDS.map(function (x) { return opt(x.k, x.label, r.f); }).join('') + '</select> ' +
        '<select' + at + ' data-p="op" aria-label="how">' + ops.map(function (o) { return opt(o[0], o[1], r.op); }).join('') + '</select> ' + val +
        ' <button type="button" class="btn ghost sm" data-act="del" data-path="' + path + '" title="remove this condition" aria-label="remove this condition">✕</button></div>';
    }
    function groupHTML(g, path, depth) {
      var kids = g.items.map(function (x, i) { var p = path === '' ? String(i) : path + '.' + i; return x.type === 'group' ? groupHTML(x, p, depth + 1) : ruleHTML(x, p); }).join('');
      var head = depth === 0 ? '<b>Show the bins where</b> ' : '';
      return '<div class="advgroup' + (depth ? ' nested' : '') + (g.not ? ' negated' : '') + '" data-node="' + path + '">' +
        '<div class="advhead">' + (depth ? notBtn(g, path) : '') + head +
        '<select data-path="' + path + '" data-p="gop" aria-label="all or any"' + (depth === 0 ? ' id="advmatch"' : '') + '>' + opt('all', 'all of these are true (AND)', g.op) + opt('any', 'any of these is true (OR)', g.op) + '</select>' +
        (depth ? ' <button type="button" class="btn ghost sm" data-act="del" data-path="' + path + '" title="remove this group and what is in it" aria-label="remove this group">✕ group</button>' : '') + '</div>' +
        (kids || '<div class="muted advnone">' + (depth ? 'nothing in this group yet' : 'no conditions yet: every bin is shown') + '</div>') +
        '<div class="advrow"><button type="button" class="btn sm" data-act="addrule" data-path="' + path + '"' + (depth === 0 ? ' id="advadd"' : '') + '>+ condition</button>' +
        (depth < 4 ? ' <button type="button" class="btn ghost sm" data-act="addgroup" data-path="' + path + '">+ group ( … )</button>' : '') + '</div></div>';
    }
    function advBadge() {
      var btn = $('#advbtn', tb), n = countRules(advTree) + (adv.group ? 1 : 0) + (adv.sort ? 1 : 0);
      btn.textContent = 'advanced filters' + (n ? ' (' + n + ')' : ''); btn.classList.toggle('on', !!n); btn.setAttribute('aria-expanded', String(adv.open));
      var w = $('#advwords', advp); if (w) w.textContent = advTree ? describe(advTree, true) : '';
      applyHighlights();
      // the same colours on the conditions themselves, and the dashed line on what is sorted by
      Array.prototype.forEach.call(advp.querySelectorAll('select[data-p="f"]'), function (sel) {
        var r = nodeAt(sel.dataset.path), c = r && advRuleFilled(r) ? hlColors[r.f] : null;
        sel.style.boxShadow = c ? 'inset 5px 0 0 ' + c : ''; sel.style.borderColor = c || '';
      });
      var so = $('#advsort', advp); if (so) so.style.outline = adv.sort ? '2px dashed ' + (adv.dir === 'desc' ? 'var(--alarm)' : '#2E9D43') : '';
    }
    function advRender() {
      advTree = prune(adv.root);
      advp.hidden = !adv.open || !!look.value;       // a skin has its own wall: the panel belongs to the standard one
      if (!adv.open) { advBadge(); return; }
      var groupable = WALL_FIELDS.filter(function (x) { return x.type === 'choice'; });
      var isAdmin = !S.local && S.me && S.me.role === 'admin';
      advp.innerHTML = groupHTML(adv.root, '', 0) +
        '<div class="advwords muted" id="advwords" aria-live="polite"></div>' +
        '<div class="advrow advgs"><label>group by <select id="advgroup">' + opt('', 'class and period (as usual)', adv.group) + groupable.map(function (x) { return opt(x.k, x.label, adv.group); }).join('') + opt('none', 'nothing: one list', adv.group) + '</select></label> ' +
        '<label>sort by <select id="advsort">' + opt('', 'the usual order', adv.sort) + WALL_FIELDS.map(function (x) { return opt(x.k, x.label, adv.sort); }).join('') + '</select></label> ' +
        (adv.sort ? '<select id="advdir" aria-label="direction">' + opt('asc', 'lowest first (A to Z)', adv.dir) + opt('desc', 'highest first (Z to A)', adv.dir) + '</select> ' : '') +
        '<button type="button" class="btn ghost sm" id="advclear">clear all</button></div>' +
        '<div class="advrow advgs"><label>my filters <select id="advmine"><option value="">' + (savedFilters.length ? 'open one…' : 'none saved yet') + '</option>' + savedFilters.map(function (x) { return opt(x.name, x.name, ''); }).join('') + '</select></label> ' +
        '<button type="button" class="btn sm" id="advsaveas" title="Keep these conditions, grouping and sorting under a name, on this browser">save as…</button> ' +
        (savedFilters.length ? '<button type="button" class="btn ghost sm" id="advforget" title="Remove one of my saved filters">remove one…</button> ' : '') + '</div>' +
        (isAdmin ? '<div class="advrow advgs"><b>For everyone:</b> <button type="button" class="btn sm" id="advpublish" title="Make these conditions a quick filter in the dropdown above the wall, for everyone">publish as a quick filter…</button> ' +
          (published.length ? '<span class="muted">published:</span> ' + published.map(function (x) { return '<span class="chip">' + esc(x.name) + ' <button type="button" class="btn ghost sm" data-unpub="' + esc(x.name) + '" title="take this quick filter away from everyone" aria-label="unpublish ' + esc(x.name) + '">✕</button></span>'; }).join(' ') : '<span class="muted">none published yet</span>') + '</div>' : '');
      advBadge();
    }
    function advChanged(rerender) { advTree = prune(adv.root); advSave(); if (rerender) advRender(); else advBadge(); draw(); }
    function currentDef() { return { root: JSON.parse(JSON.stringify(adv.root)), group: adv.group, sort: adv.sort, dir: adv.dir }; }
    function applyDef(def) { var d = cleanDef(def); adv.root = d.root; adv.group = d.group; adv.sort = d.sort; adv.dir = d.dir; advChanged(true); }
    $('#advbtn', tb).onclick = function () { adv.open = !adv.open; advSave(); advRender(); };
    $('#fquick', tb).onchange = function () { setQuick(this.value); draw(); };
    advp.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('button') : null; if (!t || !advp.contains(t)) return;
      var act = t.dataset.act, path = t.dataset.path;
      if (act === 'addrule') { nodeAt(path).items.push({ f: 'since', op: 'gt', a: '', b: '', not: false }); advChanged(true); }
      else if (act === 'addgroup') { var g = newGroup(nodeAt(path).op === 'all' ? 'any' : 'all'); g.items.push({ f: 'since', op: 'gt', a: '', b: '', not: false }); nodeAt(path).items.push(g); advChanged(true); }
      else if (act === 'del') { var pi = parentOf(path); pi[0].items.splice(pi[1], 1); advChanged(true); }
      else if (act === 'not') { var n = nodeAt(path); n.not = !n.not; advChanged(true); }
      else if (t.id === 'advclear') { adv.root = newGroup('all'); adv.group = ''; adv.sort = ''; adv.dir = 'asc'; advChanged(true); }
      else if (t.id === 'advsaveas') {
        if (!advTree && !adv.group && !adv.sort) { tell('There is nothing to save yet: add a condition, a grouping or a sorting first.', { title: 'An empty filter' }); return; }
        askText('A name for this filter. It is kept on this browser; the same name again replaces the old one.', '', { title: 'Save this filter', ok: 'Save' }).then(function (name) {
          name = (name || '').trim().slice(0, 60); if (!name) return;
          savedFilters = savedFilters.filter(function (x) { return x.name !== name; }).concat([{ name: name, def: currentDef() }]).sort(function (a, b) { return a.name.localeCompare(b.name); });
          savedStore(); advRender();
        });
      }
      else if (t.id === 'advforget') {
        askText('Which one? Type its name:\n\n' + savedFilters.map(function (x) { return x.name; }).join('\n'), '', { title: 'Remove a saved filter', ok: 'Remove' }).then(function (name) {
          name = (name || '').trim(); if (!name) return;
          var n0 = savedFilters.length; savedFilters = savedFilters.filter(function (x) { return x.name.toLowerCase() !== name.toLowerCase(); });
          if (savedFilters.length === n0) tell('No saved filter is called "' + name + '".', { title: 'Not found' });
          savedStore(); advRender();
        });
      }
      else if (t.id === 'advpublish') {
        if (!advTree) { tell('Add at least one condition first: a quick filter is a set of conditions.', { title: 'Nothing to publish' }); return; }
        askText('A name for the quick filter. Everyone gets it in the dropdown above the wall; the same name again replaces it.\n\nIt will show the bins where:\n' + describe(advTree, true), '', { title: 'Publish a quick filter', ok: 'Publish' }).then(function (name) {
          name = (name || '').trim(); if (!name) return;
          api('/api/admin/filters', { method: 'POST', body: { name: name, def: { root: adv.root } } }).then(function (j) { published = (j && j.filters) || []; drawQuick(); advRender(); })
            .catch(function (e) { tell(e.message, { title: 'Not published', warn: true }); });
        });
      }
      else if (t.dataset.unpub) {
        var nm = t.dataset.unpub;
        ask('"' + nm + '" leaves the quick filters for everyone.', { title: 'Unpublish this quick filter?', ok: 'Unpublish' }).then(function (yes) {
          if (yes) api('/api/admin/filters?name=' + encodeURIComponent(nm), { method: 'DELETE' }).then(function (j) { published = (j && j.filters) || []; drawQuick(); advRender(); draw(); })
            .catch(function (e) { tell(e.message, { title: 'That did not work', warn: true }); });
        });
      }
    });
    function advInput(ev) {
      var t = ev.target;
      if (t.id === 'advgroup') { adv.group = t.value; return advChanged(false); }
      if (t.id === 'advsort') { adv.sort = t.value; return advChanged(true); }
      if (t.id === 'advdir') { adv.dir = t.value; return advChanged(false); }
      if (t.id === 'advmine') { var sv = savedFilters.filter(function (x) { return x.name === t.value; })[0]; if (sv) applyDef(sv.def); return; }
      if (!t.dataset || t.dataset.path === undefined) return;
      var n = nodeAt(t.dataset.path), prop = t.dataset.p; if (!n) return;
      if (prop === 'gop') { n.op = t.value; return advChanged(false); }
      if (prop === 'f') { n.f = t.value; n.op = WALL_OPS[wallField(n.f).type][0][0]; n.a = ''; n.b = ''; return advChanged(true); }
      if (prop === 'op') { n.op = t.value; return advChanged(true); }
      n[prop] = t.value; advChanged(false);          // a value being typed: the wall follows, the box keeps its cursor
    }
    advp.addEventListener('input', advInput);
    if (!/^(recent|active|dropped)$/.test(filter.seen)) filter.seen = '';
    $('#fseen', tb).value = filter.seen;
    var wall = el('div', 'wall'); main.appendChild(wall);
    var empty = el('div', 'empty', 'No bins yet. When a Bin posts to this Burrow its tile appears here.'); empty.hidden = true; main.appendChild(empty);
    /* skins: wall.html in a frame under the site's own header (its skin buttons hidden, the
       dropdown above picks one); the choice is remembered on this browser */
    var frame = null, look = $('#look', tb);
    function fitFrame() { if (frame) frame.style.height = Math.max(320, window.innerHeight - frame.getBoundingClientRect().top - 12) + 'px'; }
    function setLook(v) {
      if (v === 'paper') { try { localStorage.setItem('dash.skin', ''); } catch (x) { } navigate('/news'); return; }     // the newspapers have their own page now
      if (!SKINS.some(function (s) { return s[0] === v; })) v = '';
      look.value = v;
      try { localStorage.setItem('dash.skin', v); } catch (x) { }
      $('#filters', tb).hidden = !!v; $('#skinfull', tb).hidden = !v; advp.hidden = !adv.open || !!v;
      wall.hidden = !!v; if (v) empty.hidden = true;
      if (!v) { if (frame) { frame.remove(); frame = null; } draw(); return; }
      if (frame) { frame.contentWindow.postMessage({ skin: v }, location.origin); return; }
      frame = el('iframe', 'skinframe'); frame.title = 'mission control skin'; frame.src = '/wall.html?embed=1&skin=' + encodeURIComponent(v);
      main.appendChild(frame); fitFrame();
    }
    look.onchange = function () { setLook(this.value); };
    $('#skinfull', tb).onclick = function () { if (frame && frame.requestFullscreen) frame.requestFullscreen(); };
    window.addEventListener('resize', fitFrame);
    $('#q', tb).oninput = function () { filter.q = this.value.trim().toLowerCase(); draw(); };
    $('#fteacher', tb).onchange = function () { filter.cls = this.value; draw(); };
    function setStatus(k) { filter.status = STATUS_LABEL[k] ? k : ''; S.wallStatus = filter.status; $('#fstatus', tb).value = filter.status; if (look.value) setLook(''); draw(); renderHeader(); }
    $('#fstatus', tb).onchange = function () { setStatus(this.value); };
    $('#fper', tb).onchange = function () { filter.period = this.value; draw(); };
    $('#fhas', tb).onchange = function () { filter.has = this.value; draw(); };
    $('#fseen', tb).onchange = function () { filter.seen = this.value; try { localStorage.setItem('dash.seen', filter.seen); } catch (x) { } draw(); };
    /* active: heard in the last SEEN_S. dropped: was active SEEN_S ago and is not now (its last
       reading is SEEN_S to 2 x SEEN_S old). gone: quiet for longer than that, or never heard. */
    function seenState(e, now) { if (!isNum(e.ts)) return 'gone'; var a = now - e.ts; return a <= SEEN_S ? 'active' : a <= 2 * SEEN_S ? 'dropped' : 'gone'; }

    /* A teacher looks for a class: period first. Which Burrow a bin reports through, and which
       room its Opal is in, is plumbing; it shows small on the tile and can be filtered, but it
       never splits a class into two groups. */
    function clsOf(e) { var c = classOf(e); return c ? c.cls : ''; }
    function advGroupOf(e, now) {          // [key, label, sort value] when the advanced panel groups the wall, else null
      if (!adv.group) return null;
      if (adv.group === 'none') return ['g-all', 'All bins', 0];
      var f = wallField(adv.group), v = choiceText(f.get(e, now));
      return ['g-' + adv.group + '-' + v.replace(/[^A-Za-z0-9]/g, '_'), esc(f.label) + ': ' + esc(v), v === '(none)' ? null : v];
    }
    function groupKey0(e) { return 'p' + (periodOf(e) != null ? periodOf(e) : 99) + (clsOf(e) ? '-' + clsOf(e).replace(/[^A-Za-z0-9]/g, '_') : ''); }
    function groupKey(e) { var g = advGroupOf(e, nowS()); return g ? g[0] : groupKey0(e); }
    function groupLabel(e) { var g = advGroupOf(e, nowS()); return g ? g[1] : groupLabel0(e); }
    function groupLabel0(e) { return periodOf(e) != null ? (clsOf(e) ? esc(clsOf(e)) + ' · ' : '') + 'Period ' + esc(periodOf(e)) : 'No class yet <small>(a Pico not in the class lists)</small>'; }
    /* a click on one of the numbers above the wall shows just those bins (and a second click, or
       "heard in 24 h", shows all again). The numbers count every bin, so the click also clears
       the other filters: "4 dropped off" then shows exactly 4. */
    var statSets = { recovered: {}, drops: {} };
    function inStat(e, uid, now) {
      if (filter.stat === 'active') return seenState(e, now) === 'active';
      if (filter.stat === 'off') return seenState(e, now) !== 'active';
      if (filter.stat === 'recovered' || filter.stat === 'drops') return !!statSets[filter.stat][uid];
      return true;
    }
    statbar.onclick = function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-stat]') : null; if (!b) return;
      var k = b.getAttribute('data-stat');
      filter.stat = (k === 'all' || filter.stat === k) ? '' : k;
      if (filter.stat || k === 'all') {        // a number, or "heard in 24 h" (every bin): the quick filters let go, so the wall shows what it says
        filter.q = ''; filter.cls = ''; filter.period = ''; filter.seen = ''; filter.has = ''; setQuick('');
        filter.status = ''; S.wallStatus = ''; $('#fstatus', tb).value = ''; renderHeader(); filter.burrow = ''; filter.bins = null;
        $('#q', tb).value = ''; $('#fteacher', tb).value = ''; $('#fper', tb).value = ''; $('#fseen', tb).value = ''; $('#fhas', tb).value = '';
        try { localStorage.setItem('dash.seen', ''); } catch (x) { }
      }
      statSig = null; draw();
    };
    var statSig = null;
    function visible(e, now, uid) {
      if (filter.stat && !inStat(e, uid, now)) return false;
      if (filter.has && !hasSensor(filter.has, e)) return false;
      if (quickTree && !evalNode(quickTree, e, now)) return false;
      if (!advOk(e, now)) return false;
      if (filter.seen) { var ss = seenState(e, now); if (filter.seen === 'recent' ? ss === 'gone' : ss !== filter.seen) return false; }
      if (filter.burrow && e.edge !== filter.burrow) return false;
      if (filter.bins && filter.bins.indexOf(uid) < 0) return false;
      if (filter.status && statusOf(e, now) !== filter.status) return false;
      if (filter.cls && (clsOf(e) || NO_CLASS) !== filter.cls) return false;
      if (filter.period && String(periodOf(e)) !== filter.period) return false;
      if (filter.q && teamOf(e).toLowerCase().indexOf(filter.q) < 0) return false;
      return true;
    }

    /* Update in place, keyed by uid: a tile only re-renders when its row changed,
       and only moves when its room/period changed, so the wall never jumps. */
    function draw() {
      var now = nowS(), uids = Object.keys(S.bins), shown = 0;
      var groups = {}, cursors = {}, lastGroup = null;
      applyHighlights();
      function place(parent, node, after) {       // put node right after `after` (or first) only if it is not already there
        if (node.parentNode !== parent || node.previousElementSibling !== after) parent.insertBefore(node, after ? after.nextSibling : parent.firstChild);
      }
      var sortF = adv.sort ? wallField(adv.sort) : null;
      uids.sort(function (a, b) {
        var ea = S.bins[a], eb = S.bins[b];
        if (adv.group) { var ga = advGroupOf(ea, now), gb = advGroupOf(eb, now), gc = wallCmp(ga[2], gb[2]); if (gc) return gc; }
        if (sortF) {      // a bin with no value for it comes last whichever way the rest is turned
          var va = wallValue(sortF, ea, now), vb = wallValue(sortF, eb, now);
          if (va == null || vb == null) { if ((va == null) !== (vb == null)) return (va == null) - (vb == null); }
          else { var sc = wallCmp(va, vb) * (adv.dir === 'desc' ? -1 : 1); if (sc) return sc; }
        }
        var ca = classOf(ea), cb = classOf(eb);
        if (ca || cb) return (ca ? 0 : 1) - (cb ? 0 : 1) || clsOf(ea).localeCompare(clsOf(eb)) || cmpNum(periodOf(ea), periodOf(eb)) || cmpNum(ca.group, cb.group) || cmpNum(binNoOf(ea), binNoOf(eb));
        return cmpNum(roomOf(ea), roomOf(eb)) || cmpNum(periodOf(ea), periodOf(eb)) || cmpNum(binNoOf(ea), binNoOf(eb)) || teamOf(ea).localeCompare(teamOf(eb));
      });
      uids.forEach(function (uid) {
        var e = S.bins[uid], gk = groupKey(e);
        var g = groups[gk];
        if (!g) {
          g = wall.querySelector('[data-group="' + gk + '"]');
          if (!g) { g = el('section', 'group'); g.dataset.group = gk; g.innerHTML = '<h2>' + groupLabel(e) + '</h2><div class="tiles"></div>'; }
          groups[gk] = g;
        }
        if (!cursors.hasOwnProperty(gk)) { place(wall, g, lastGroup); lastGroup = g; cursors[gk] = null; }   // groups land in sorted order too
        var t = tiles[uid];
        if (!t) {
          var a = el('a', 'tile'); a.href = '/bin/' + encodeURIComponent(uid); a.dataset.uid = uid;
          t = tiles[uid] = { a: a, sig: null };
        }
        var sig = (e.ts || 0) + ':' + statusOf(e, now) + ':' + JSON.stringify(classOf(e));
        if (t.sig !== sig) { t.a.innerHTML = tileHTML(e, now); t.a.className = 'tile ' + statusOf(e, now); t.sig = sig; }
        t.a.classList.toggle('dropped', seenState(e, now) === 'dropped');
        var v = visible(e, now, uid); t.a.hidden = !v; if (v) shown++;
        place(g.querySelector('.tiles'), t.a, cursors[gk]); cursors[gk] = t.a;
      });
      // drop tiles for bins that vanished, and empty groups
      Object.keys(tiles).forEach(function (uid) { if (!S.bins[uid]) { tiles[uid].a.remove(); delete tiles[uid]; } });
      Array.prototype.forEach.call(wall.querySelectorAll('.group'), function (g) {
        var any = Array.prototype.some.call(g.querySelectorAll('.tile'), function (a) { return !a.hidden; });
        g.hidden = !any;
        if (!g.querySelector('.tile')) g.remove();
      });
      empty.hidden = uids.length > 0 || !!look.value;
      /* the numbers: active = a reading in the last 2 minutes; off = heard in the last 24 hours (as
         long as the wall keeps a bin) and quiet now; recovered and drops come from the Burrows'
         own "went quiet" / "reporting again" events, on the website only */
      var active = 0; uids.forEach(function (uid) { if (seenState(S.bins[uid], now) === 'active') active++; });
      var st = S.stats, off = uids.length - active;
      function stat(key, n, cls, label, tip) {
        var on = filter.stat === key;
        return '<button type="button" class="stat ' + cls + (on ? ' on' : '') + '" data-stat="' + key + '" aria-pressed="' + on + '" data-tip-title="' + esc(n + ' ' + label) + '" data-tip="' + esc(tip + '.') + '" data-tip-foot="' + (on ? 'Showing just these. Click again for every bin.' : 'Click to show just these.') + '"><b>' + n + '</b> ' + label + '</button>';
      }
      var hasSets = !!(st && st.recovered_uids && st.dropped_uids);      // which bins, not only how many (the website)
      if (hasSets) {
        statSets = { recovered: {}, drops: {} };
        st.recovered_uids.forEach(function (u) { statSets.recovered[u] = 1; }); st.dropped_uids.forEach(function (u) { statSets.drops[u] = 1; });
      } else if (filter.stat === 'recovered' || filter.stat === 'drops') filter.stat = '';
      var html = stat('active', active, 'ok', 'active now', 'Bins with a reading in the last 2 minutes') +
        stat('off', off, off ? 'bad' : '', 'dropped off, not back', 'Bins heard in the last 24 hours that have sent nothing for 2 minutes or more') +
        (st ? stat(hasSets ? 'recovered' : 'all', st.recovered, '', 'dropped and recovered', 'Bins that went quiet (several minutes, by their Burrow\'s count) and came back, in the last 24 hours') +
              stat(hasSets ? 'drops' : 'all', st.drops, '', 'drops in all', 'How many times a bin went quiet in the last 24 hours; one bin can count more than once. A click shows every bin that dropped') : '') +
        '<button type="button" class="stat' + (filter.stat ? '' : ' on') + '" data-stat="all" aria-pressed="' + !filter.stat + '" data-tip-title="' + uids.length + ' heard in 24 h" data-tip="Every bin with a reading in the last 24 hours. A bin silent for longer leaves the wall." data-tip-foot="Click to show every bin."><b>' + uids.length + '</b> heard in 24 h</button>';
      if (html !== statSig) { statbar.innerHTML = html; statSig = html; }       // only when something changed: a button being clicked is not replaced under the finger
      // the teachers (or, signed out, the lettered classes) the bins on the wall belong to
      var tsel = $('#fteacher', tb), tcount = {};
      uids.forEach(function (uid) { var k = clsOf(S.bins[uid]) || NO_CLASS; tcount[k] = (tcount[k] || 0) + 1; });
      var tnames = Object.keys(tcount).sort(function (a, b) { return (a === NO_CLASS) - (b === NO_CLASS) || a.localeCompare(b); });
      var signedIn = !!(S.me && S.me.ok), tsig = signedIn + '|' + tnames.map(function (k) { return k + ':' + tcount[k]; }).join('|');
      if (tsel.dataset.sig !== tsig) {
        tsel.dataset.sig = tsig;
        if (filter.cls && !tcount[filter.cls]) filter.cls = '';          // that teacher has no bin on the wall any more
        tsel.innerHTML = '<option value="">' + (signedIn || S.local ? 'all teachers' : 'all classes') + '</option>' +
          tnames.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + ' (' + tcount[k] + ')</option>'; }).join('');
        tsel.value = filter.cls;
      }
      // how many bins have each sensor, in the list itself: "has air temp (5)"
      var hasSel = $('#fhas', tb);
      SENSORS.forEach(function (s, i) {
        var n = 0; uids.forEach(function (uid) { if (s[2](S.bins[uid].d || {})) n++; });
        var o = hasSel.options[i + 1], txt = 'has ' + s[1] + ' (' + n + ')';
        if (o && o.textContent !== txt) o.textContent = txt;
      });
      $('#shown', tb).textContent = uids.length ? shown + ' of ' + uids.length + ' bins' : '';
      var lc = $('#linkedchip', tb), lt = filter.burrow ? 'the bins in ' + filter.burrow + '\'s list' : filter.bins ? 'the ' + filter.bins.length + ' bin' + (filter.bins.length === 1 ? '' : 's') + ' you came for' : '';
      if (lc.dataset.t !== lt) {
        lc.dataset.t = lt;
        lc.innerHTML = lt ? '<button type="button" class="btn sm on" id="linkedx" data-tip-title="Showing ' + esc(lt) + '" data-tip="You came here from a link that picked these bins." data-tip-foot="Click to show every bin again.">' + esc(lt) + ' ✕</button>' : '';
        if (lt) $('#linkedx', lc).onclick = function () { filter.burrow = ''; filter.bins = null; draw(); };
      }
    }
    // "2 min ago" and stale-ness change without any new data: re-evaluate every 10 s
    var tick = setInterval(function () {
      var now = nowS();
      Object.keys(tiles).forEach(function (uid) {
        var e = S.bins[uid]; if (!e) return;
        var st = statusOf(e, now);
        if (!tiles[uid].a.classList.contains(st)) { tiles[uid].sig = null; }
        var age = tiles[uid].a.querySelector('.age'); if (age) age.textContent = agoFixed(e.ts);
      });
      draw();
    }, 10000);
    S.rowListeners.push(function (row) {
      draw();
      var t = tiles[row.uid];
      if (t) { t.a.classList.remove('flash'); void t.a.offsetWidth; t.a.classList.add('flash'); }
    });
    startPolling(); startSSE();
    draw();
    var saved = new URLSearchParams(location.search).get('skin');
    if (saved == null) { try { saved = localStorage.getItem('dash.skin') || ''; } catch (x) { saved = ''; } }
    setLook(saved);
    $('#fstatus', tb).value = filter.status;
    if (filter.cls) $('#fteacher', tb).value = filter.cls;
    if (filter.period) $('#fper', tb).value = filter.period;
    advRender();
    loadPublished();
    return { onNow: draw, setStatus: setStatus, destroy: function () { clearInterval(tick); window.removeEventListener('resize', fitFrame); } };
  }

  /* ---- view: deep history -------------------------------------------- */
  var RANGES = [['6h', 6 * 3600], ['24h', 86400], ['3d', 3 * 86400], ['7d', 7 * 86400], ['30d', 30 * 86400]];
  var UNITS = { _c: '°C', _pct: '%', _hpa: ' hPa', _mm: ' mm', lux: ' lx', rssi: ' dBm' };
  var SKIP_METRICS = { up: 1, probes: 1, probe_count: 1, big: 1, small: 1, relay: 1 };   // bookkeeping and actuators, not science
  function unitFor(m) {
    if (/_c(_\d+)?$/.test(m)) return UNITS._c;
    if (/_pct(_\d+)?$/.test(m)) return UNITS._pct;
    if (/_hpa$/.test(m)) return UNITS._hpa;
    if (/_mm$/.test(m)) return UNITS._mm;
    if (m === 'lux') return UNITS.lux;
    if (m === 'rssi') return UNITS.rssi;
    return '';
  }
  function prettyMetric(m) {
    var names = { in_temp_c: 'air temp', out_temp_c: 'room temp', in_hum_pct: 'air humidity', out_hum_pct: 'room humidity', moist1_pct: 'soil moisture 1', moist2_pct: 'soil moisture 2',
      light_pct: 'light', lux: 'lux', in_press_hpa: 'air pressure', in_press_raw_hpa: 'air pressure (raw)', out_press_hpa: 'room pressure', out_press_raw_hpa: 'room pressure (raw)',
      sound_pct: 'sound', surface_mm: 'surface', surface_raw_mm: 'surface (raw)', moist1_v: 'soil probe 1 volts', moist2_v: 'soil probe 2 volts', rssi: 'Wi-Fi signal' };
    if (names[m]) return names[m];
    var pm = m.match(/^probe_temps_c_(\d+)$/); if (pm) return 'soil temp ' + (parseInt(pm[1], 10) + 1);
    return m.replace(/_/g, ' ');
  }
  /* metric groups, in display order; anything numeric not listed gets its own small chart */
  var GROUPS = [
    { title: 'Temperature', unit: '°C', match: function (m) { return /^(in_temp_c|out_temp_c|probe_temps_c_\d+)$/.test(m); } },
    { title: 'Air humidity', unit: '%', min0: true, match: function (m) { return /^(in_hum_pct|out_hum_pct)$/.test(m); } },
    { title: 'Soil moisture', unit: '%', min0: true, match: function (m) { return /^moist\d_pct$/.test(m); } },
    { title: 'Air pressure', unit: ' hPa', match: function (m) { return /^(in|out)_press_hpa$/.test(m); } },
    { title: 'Light', unit: '', min0: true, match: function (m) { return /^(light_pct|lux)$/.test(m); } }
  ];
  var SERIES_COLORS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];
  function seriesColor(i) { return getComputedStyle(document.documentElement).getPropertyValue(SERIES_COLORS[i % SERIES_COLORS.length]).trim() || '#2E7DBC'; }

  /* ---- feeding and weighing (/api/care): the bin page's card and the Classes page's quick form ---- */
  var FOODS = ['banana peel', 'coffee grounds', 'apple scraps', 'lettuce', 'carrot peels', 'crushed eggshells', 'shredded paper', 'melon rind'];
  function todayLocal() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dayShort(day) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || ''); if (!m) return day || ''; return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
  function grams(g) { return g >= 1000 ? (g / 1000).toFixed(g >= 10000 ? 1 : 2) + ' kg' : Math.round(g * 10) / 10 + ' g'; }
  function mayCare(bn) { var me = S.me; return !!(me && !S.local && (me.role === 'teacher' || me.role === 'admin' || (me.role === 'team' && me.team && me.team.bin === bn))); }
  /* five stars: white with a gold outline, the chosen ones gold. clickable: buttons that log a rating */
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"/></svg>';
  function starsHTML(n, clickable, label) {
    var h = '';
    for (var k = 1; k <= 5; k++) {
      h += clickable ? '<button type="button" class="star' + (k <= n ? ' on' : '') + '" data-stars="' + k + '" aria-label="' + k + ' star' + (k > 1 ? 's' : '') + (label ? ', ' + esc(label) : '') + '" aria-pressed="' + (k === n) + '">' + STAR + '</button>'
        : '<span class="star' + (k <= n ? ' on' : '') + '">' + STAR + '</span>';
    }
    return '<span class="stars' + (clickable ? ' pick' : '') + '" role="' + (clickable ? 'group' : 'img') + '" aria-label="' + (n ? n + ' of 5 stars' : 'not rated') + (label ? ' (' + esc(label) + ')' : '') + '">' + h + '</span>';
  }
  function lidFor(s) { return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h'; }
  function starsText(n) { return n ? '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n) : 'not rated'; }
  function careForm(id, last) {
    var food = last && last.food || '';
    return '<form class="careform" id="' + id + '">' +
      '<label>day <input type="date" name="day" value="' + todayLocal() + '" max="' + todayLocal() + '" required></label>' +
      '<label>what <select name="kind"><option value="feed">feeding</option><option value="weigh">bin weight</option><option value="condition">worm condition</option></select></label>' +
      '<label class="cf-stars" hidden>stars <select name="stars"><option value="5">★★★★★ 5</option><option value="4">★★★★☆ 4</option><option value="3" selected>★★★☆☆ 3</option><option value="2">★★☆☆☆ 2</option><option value="1">★☆☆☆☆ 1</option></select></label>' +
      '<label class="cf-food">food <input type="text" name="food" list="' + id + '-foods" maxlength="40" value="' + esc(food) + '" placeholder="banana peel"></label>' +
      '<datalist id="' + id + '-foods">' + FOODS.map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist>' +
      '<label class="cf-grams">grams <input type="number" name="grams" min="0.1" step="0.1" max="100000" required value="' + (last && last.grams ? esc(last.grams) : '') + '" style="width:6em"></label>' +
      '<label class="cf-note">note <input type="text" name="note" maxlength="120" placeholder="optional"></label>' +
      '<button type="submit" class="btn sm">Log it</button> <span class="cf-msg muted"></span></form>';
  }
  /* wire a careForm: the kind switches the food box off for a weighing; posts; then(log) */
  function wireForm(form, bn, then) {
    var kind = form.elements.kind, food = form.querySelector('.cf-food'), st = form.querySelector('.cf-stars'), gr = form.querySelector('.cf-grams');
    kind.onchange = function () {
      var k = kind.value;
      food.hidden = k !== 'feed'; form.elements.food.required = k === 'feed';
      st.hidden = k !== 'condition'; gr.hidden = k === 'condition'; form.elements.grams.required = k !== 'condition';
    };
    kind.onchange();
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var f = form.elements, msg = form.querySelector('.cf-msg');
      msg.textContent = 'saving…';
      var body = { bin: bn, kind: f.kind.value, day: f.day.value, note: f.note.value };
      if (body.kind === 'condition') body.stars = Number(f.stars.value); else { body.grams = Number(f.grams.value); if (body.kind === 'feed') body.food = f.food.value; }
      api('/api/care', { method: 'POST', body: body })
        .then(function (j) { msg.textContent = 'logged ✓'; then(j.log || [], j); })
        .catch(function (e) { msg.textContent = (e.body && e.body.error) || e.message; msg.className = 'cf-msg bad'; });
    };
  }
  function careHTML(log, o) {
    var feeds = log.filter(function (x) { return x.kind === 'feed'; }), weighs = log.filter(function (x) { return x.kind === 'weigh'; });
    var lf = feeds[0], lw = weighs[0], pw = weighs[1], lid = log.filter(function (x) { return x.kind === 'lid'; })[0];
    var since = new Date(Date.now() - 30 * 86400000), sinceDay = since.getFullYear() + '-' + ('0' + (since.getMonth() + 1)).slice(-2) + '-' + ('0' + since.getDate()).slice(-2);
    var month = feeds.filter(function (x) { return x.day >= sinceDay; }).reduce(function (a, x) { return a + (x.grams || 0); }, 0);
    var h = '<h3>Worm care: feeding, weight and condition</h3><div class="caresum">' +
      '<div><span class="k">last fed</span><span class="v">' + (lf ? esc(dayShort(lf.day)) + ' · ' + esc(lf.food || '') + ' · ' + grams(lf.grams) : '<span class="muted">not logged yet</span>') + '</span></div>' +
      '<div><span class="k">fed in the last 30 days</span><span class="v">' + (month ? grams(month) : '–') + '</span></div>' +
      '<div><span class="k">bin weight</span><span class="v">' + (lw ? grams(lw.grams) + ' <small>(' + esc(dayShort(lw.day)) + ')</small>' +
        (pw ? ' <small class="muted">' + (lw.grams >= pw.grams ? '+' : '−') + grams(Math.abs(lw.grams - pw.grams)) + ' since ' + esc(dayShort(pw.day)) + '</small>' : '') : '<span class="muted">not weighed yet</span>') + '</span></div>' +
      '<div><span class="k">lid last opened</span><span class="v">' + (lid ? esc(dayShort(lid.day)) + ' ' + esc(clock(lid.at)) + ' <small>' + (lid.secs != null ? 'for ' + lidFor(lid.secs) : 'open now?') + '</small>'
        : '<span class="muted">not seen yet</span>') + '</span></div></div>';
    /* worm condition: the kids' rating and (teachers only: the website never sends it to a team) the teacher's */
    var conds = log.filter(function (x) { return x.kind === 'condition'; });
    var kids = conds.filter(function (x) { return x.rater === 'kids'; })[0], tch = conds.filter(function (x) { return x.rater === 'teacher'; })[0];
    var staff0 = o.me && (o.me.role === 'teacher' || o.me.role === 'admin');
    var row = function (who, r, mine, hint) {
      return '<div class="condrow"><span class="k">' + who + '</span>' + starsHTML(r ? r.stars : 0, mine, who) +
        '<span class="condnote">' + (r ? esc(dayShort(r.day)) + (r.note ? ' · ' + esc(r.note) : '') : '<span class="muted">not rated yet</span>') + '</span>' +
        (hint ? ' <small class="muted">' + hint + '</small>' : '') + '</div>';
    };
    h += '<div class="cond"><h4>Worm condition</h4>' +
      (staff0 ? row('teacher', tch, o.canLog, 'only teachers see this one') + row('kids', kids, false) : row('kids', kids, o.canLog)) +
      (o.canLog ? '<label class="condnotebox">note <span class="muted">(goes with the stars you click)</span><textarea id="condnote-' + o.bin + '" maxlength="120" rows="2" placeholder="lively? too wet? mites? smell?"></textarea></label>' : '') +
      '</div>';
    if (o.canLog) h += careForm('careform-' + o.bin, lf);
    else if (!o.me) h += '<p class="muted">Sign in to log a feeding or a weighing.</p>';
    return h + careHistory(log, o);
  }
  /* every entry, newest first, with delete for whoever may (the bin page's card, the Classes page's log panel) */
  function careHistory(log, o) {
    var h = '';
    if (!log.length) return '<p class="muted">Nothing logged yet.</p>';
    if (log.length) {
      var staff = o.me && (o.me.role === 'teacher' || o.me.role === 'admin');
      h += '<div class="tablewrap"><table class="caretable"><thead><tr><th>day</th><th>what</th><th>grams</th><th>note</th><th>logged by</th><th></th></tr></thead><tbody>' +
        log.map(function (x) {
          var mine = staff || (o.me && o.me.team && x.by_team === o.me.team.id);
          var what = x.kind === 'lid' ? '<b>lid off</b> ' + esc(clock(x.at)) + (x.secs != null ? ' for ' + lidFor(x.secs) : '') : x.kind === 'weigh' ? '<b>bin weight</b>' : x.kind === 'condition' ? '<b>condition</b> ' + starsHTML(x.stars, false) + (x.rater === 'teacher' ? ' <small class="muted">teacher</small>' : '') : esc(x.food || 'fed');
          return '<tr><td>' + esc(dayShort(x.day)) + '</td><td>' + what + '</td><td>' + (x.grams ? grams(x.grams) : '') + '</td>' +
            '<td>' + esc(x.note || '') + '</td><td class="muted">' + esc(x.by_name || '') + '</td>' +
            '<td>' + (mine ? '<button type="button" class="btn sm ghost" data-care-del="' + x.id + '">delete</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    return h;
  }
  function rateStars(bn, stars, note) {
    return api('/api/care', { method: 'POST', body: { bin: bn, kind: 'condition', day: todayLocal(), stars: stars, note: note || '' } });
  }
  function wireCare(root, bn, then) {
    var form = root.querySelector('.careform'); if (form) wireForm(form, bn, then);
    Array.prototype.forEach.call(root.querySelectorAll('.cond .stars.pick .star'), function (b) {
      b.onclick = function () {
        var note = root.querySelector('#condnote-' + bn);
        rateStars(bn, Number(b.dataset.stars), note && note.value).then(function (j) { then(j.log || []); })
          .catch(function (e) { tell((e.body && e.body.error) || e.message, { warn: true }); });
      };
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-care-del]'), function (b) {
      b.onclick = function () {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'delete it?'; b.classList.remove('ghost'); return; }   // a second click deletes: no confirm box
        api('/api/care', { method: 'POST', body: { action: 'delete', id: Number(b.dataset.careDel) } }).then(function (j) { then(j.log || []); })
          .catch(function (e) { tell((e.body && e.body.error) || e.message, { warn: true }); });
      };
    });
  }

  function viewBin(main, r) {
    var uid = r.uid, e = S.bins[uid], charts = [];      // [{ch, ms, card}]
    /* the live range: readings from the 1 Hz watch stream (and the 60 s pushes) kept for the
       last LIVE_WINDOW_S and drawn with the same charts as the history ranges, one point per
       second instead of one bucket per 5 minutes. Kept only while this page is open. */
    var LIVE_WINDOW_S = 600, liveRows = [], liveSig = null;
    /* the bin's own shows at the top, playing as on its screen: its team's name and picture, its teacher's name */
    var reel = el('div', 'card binreel'); main.appendChild(reel);
    var reelPlayer = !S.local && window.Shows && Shows.player ? Shows.player(reel, { uid: uid }) : (reel.hidden = true, null);
    var head = el('div', 'card binhead'); main.appendChild(head);
    /* its code (admins): what it runs, and an update on its way or one that rolled back (/api/admin/pico) */
    var codeInfo = null;
    function loadCode() {
      if (S.local || !S.me || S.me.role !== 'admin') return;
      api('/api/admin/pico').then(function (j) { codeInfo = j; drawHead(); }).catch(function () { });
    }
    function codeState() {
      if (!codeInfo) return '';
      var b = (codeInfo.bins || []).filter(function (x) { return x.uid === uid; })[0];
      if (!b) return '';
      var star = null, own = null;
      (codeInfo.targets || []).forEach(function (t) { if (t.uid === '*') star = t; else if (t.uid === uid) own = t; });
      var want = own && (!star || (own.set_at || 0) > (star.set_at || 0)) ? own : star;     // the newest instruction wins
      if (b.error) return ' · <span class="bad">last update rolled back: ' + esc(b.error) + '</span>';
      if (b.trial) return ' · <span class="warn">trying ' + esc(b.code) + ' (keeps it after a minute)</span>';
      if (want && want.version && want.version !== b.code) return ' · <span class="warn">update to <span class="mono">' + esc(want.version) + '</span> on its way' + (want.set_at ? ' (asked ' + esc(ago(want.set_at)) + ')' : '') + '</span>';
      return ' · up to date';
    }
    /* the bin's PIN, for a signed-in teacher or admin: worked out by the website from the name and
       address the bin last reported (the board's own rule); shown on demand, hidden again on a click */
    var staff = !S.local && S.me && (S.me.role === 'teacher' || S.me.role === 'admin');
    var pinShown = null, pinKnown = null, pinBusy = false;     // shown on the page / looked up (a message on the projector uses it unseen)
    function pinButton() {
      // never on the big screen: Projector mode is for the class to see, and a PIN on it is a PIN for everyone
      if (!staff || document.body.classList.contains('projector')) return '';
      if (pinShown) return '<button type="button" class="btn sm pinbtn on" id="pinbtn" data-tip-title="PIN ' + esc(pinShown.pin) + '" data-tip="' +
        esc('Worked out from the name "' + pinShown.name + '" and the address ' + pinShown.ip + ' this bin last reported' + (pinShown.ts ? ' (' + ago(pinShown.ts) + ')' : '') + '.\n• it changes when the name or the address changes\n• the look-up is noted under your name') + '" data-tip-foot="Click to hide it.">PIN <b class="mono">' + esc(pinShown.pin) + '</b></button> ';
      return '<button type="button" class="btn ghost sm pinbtn" id="pinbtn"' + (pinBusy ? ' disabled' : '') + ' data-tip-title="Reveal this bin\'s PIN" data-tip="For opening its page or Bluetooth on a phone, or sending it a message. Teachers and admins only.\n• the look-up is noted under your name" data-tip-foot="Click to show it.">' + (pinBusy ? 'looking up…' : 'reveal PIN') + '</button> ';
    }
    function revealPin() {
      if (pinKnown) { if (!document.body.classList.contains('projector')) pinShown = pinKnown; drawHead(); return Promise.resolve(pinKnown.pin); }
      pinBusy = true; drawHead();
      return api('/api/admin/pin?uid=' + encodeURIComponent(uid)).then(function (j) {
        pinKnown = j; if (!document.body.classList.contains('projector')) pinShown = j;
        pinBusy = false; drawHead(); return j.pin;
      })
        .catch(function (e) { pinBusy = false; drawHead(); tell(e.message, { title: 'No PIN to show', warn: true }); return null; });
    }
    function onProjector(on) { if (on) { pinShown = null; tipHide(); } drawHead(); }
    head.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('#pinbtn') : null; if (!b) return;
      if (pinShown) { pinShown = null; tipHide(); drawHead(); } else revealPin();
    });
    var watchbar = el('div', 'card watchbar'); main.appendChild(watchbar);
    var msgcard = el('div', 'card msgcard'); main.appendChild(msgcard); drawMessages();
    var showcard = el('div', 'card showcard'); main.appendChild(showcard); drawShows();
    var carecard = el('div', 'card carecard'); main.appendChild(carecard); carecard.hidden = true;
    var ranges = el('div', 'ranges'); main.appendChild(ranges);
    var lastLive = 0;
    var out = el('div', 'charts'); main.appendChild(out);
    var curRange = (function () { try { return localStorage.getItem('dash.range') || '24h'; } catch (x) { return '24h'; } })();
    var roster = null;

    function drawHead() {
      var e = S.bins[uid];
      var name = e ? teamOf(e) : (roster && roster.team) || (roster && roster.name) || uid;
      var per = e ? periodOf(e) : roster && roster.period, bn = e ? binNoOf(e) : roster && roster.bin, room = e ? roomOf(e) : roster && roster.room;
      var st = e ? statusOf(e) : 'stale';
      var d = (e && e.d) || {};
      var c = e ? classOf(e) : null, edge = (e && (e.edge || d.edge)) || null;
      head.innerHTML = '<div><div class="team">' + esc(name) + '</div>' +
        '<div class="meta">' + (c ? esc(c.cls || '?') + ' · Period ' + esc(c.period != null ? c.period : '?') + ' · Group ' + esc(c.group != null ? c.group : '?')
          : 'Period ' + esc(per != null ? per : '?') + ' · <span class="muted">in no class yet</span>') + '</div>' +
        '<div class="meta">Pico ' + esc(bn != null ? bn : '?') + ' · Room ' + esc(room != null ? room : '?') + ' · Burrow ' + (edge ? esc(edge) : '?') +
        ' · code <span class="mono">' + esc(d.code || '?') + '</span>' + codeState() +
        ' · <span class="mono">' + esc(uid) + '</span>' + (d.name && d.name !== name ? ' · ' + esc(d.name) : '') + '</div>' +
        '<div class="meta"><span class="lamp tile-' + st + '" title="' + (e ? esc(statusWhy(e)) : '') + '">' + STATUS_LABEL[st] + '</span> · last reading ' + (e ? '<span class="agefix">' + agoFixed(e.ts) + '</span> (' + clock(e.ts) + ', clock ' + esc(e.clk || '?') + ')' : 'none yet') +
        (d.ip ? ' · <span class="mono">' + esc(d.ip) + '</span>' : '') + (isNum(d.rssi) ? ' · ' + d.rssi + ' dBm' : '') + '</div></div>' +
        '<div class="nowrow">' + [['air temp', airOf(d).t, '°C'], ['air humidity', airOf(d).h, '%'], ['air pressure', isNum(airOf(d).p) ? Math.round(airOf(d).p) : null, ' hPa'], ['room temp', airOf(d).room, '°C'], ['soil moisture 1', d.moist1_pct, '%'], ['soil moisture 2', d.moist2_pct, '%'],
          ['soil temp', Array.isArray(d.probe_temps_c) ? d.probe_temps_c.filter(isNum).map(function (x) { return f1(x); }).join(' · ') : null, '°C'],
          ['surface', isNum(d.surface_mm) ? Math.round(d.surface_mm) : null, ' mm'], ['light', d.light_pct, '%'], ['parts', (function () { var p = partsOk(d, uid); return p.total ? p.ok + '/' + p.total : null; })(), ''], ['buffered', isNum(d.buffered) && d.buffered > 0 ? d.buffered : null, ' rows']]
          .filter(function (x) { return x[1] != null && x[1] !== ''; })
          .map(function (x) { return '<div class="rd"><span class="k">' + x[0] + '</span><span class="v">' + (typeof x[1] === 'number' ? f1(x[1]) : esc(x[1])) + '<small>' + x[2] + '</small></span></div>'; }).join('') +
        '</div>' + '<div class="spacer"></div>' +
        (S.local ? '<a class="btn ghost sm" href="/api/undated?uid=' + encodeURIComponent(uid) + '&csv=1" title="Readings this bin buffered while it had no clock: kept, in buffer order (boot, seconds since boot)">undated readings (CSV)</a> '
                 : (isNum(room) && S.me && S.me.ok ? '<a class="btn ghost sm" href="/api/edge/' + room + '/undated?uid=' + encodeURIComponent(uid) + '&csv=1" title="Readings this bin buffered while it had no clock: kept, in buffer order (boot, seconds since boot), from its room\'s Burrow">undated readings (CSV)</a> ' : '')) +
        pinButton() +
        (!S.local && S.me && (S.me.role === 'teacher' || S.me.role === 'admin') ? '<a class="btn ghost sm" href="/admin/cal?bin=' + encodeURIComponent(uid) + '" title="Calibrate this bin\'s sensors, one step at a time">calibrate</a> ' : '') +
        '<a class="btn ghost sm" href="/">← wall</a>';
    }
    /* messages for the bin's screen (Surface only, signed in; msg.js is the same widget the board's
       own page uses, here with a transport that posts to /api/messages and keeps the PIN per bin).
       A team edits slots 1-3 of its own bin; a teacher or admin any slot of any bin. */
    function drawMessages() {
      var role = S.me && S.me.role;
      if (S.local || !window.Msg || !role || role === 'local') { msgcard.hidden = true; return; }
      var mine = role === 'teacher' || role === 'admin';
      if (!mine) {
        var e0 = S.bins[uid], bn = e0 ? binNoOf(e0) : (roster && roster.bin);
        mine = S.me.team && bn != null && bn === S.me.team.bin;
      }
      if (!mine) { msgcard.hidden = true; return; }
      msgcard.hidden = false;
      var pinKey = 'pin:' + uid, seenRev = null;
      /* the board is the truth: what it reports is shown in the slots (with who set it and how); the
         Surface's own copy only matters while a message is still on its way ("waiting for the bin").
         A save carries the board revision this page saw; the Surface refuses a save based on an older one. */
      function shape(j) {
        if (j && j.board) {
          seenRev = j.board.rev;
          j.queued = j.slots;                            // the Surface's copies, for the pending notes
          j.slots = j.board.slots;
          j.board_seen = j.board.seen_at;
        } else if (j) seenRev = null;
        return j;
      }
      var pinAsked = null;        // the PIN typed on this page (also kept on the browser when it lets us)
      function send(q, cb, ctx) {
        if (!q) { api('/api/messages?uid=' + encodeURIComponent(uid)).then(function (j) { cb(true, shape(j)); }).catch(function (e) { cb(false, e.body); }); return; }
        var pin = pinAsked;
        if (staff) pin = pin || (pinKnown && pinKnown.pin);       // staff: the PIN as of now, never an old one kept on the browser
        else try { pin = localStorage.getItem(pinKey) || pin; } catch (x) {}
        if (!pin && staff) {      // a teacher or admin: the website works the PIN out (and notes it)
          revealPin().then(function (v) { if (!v) { cb(false); return; } pinAsked = v; send(q, cb, ctx); });
          return;
        }
        if (!pin) {       // ask once, then come back through here with it remembered
          askText('The board\'s PIN?\n\nIt is on the board\'s screen (name and address); see the lab guide.', '', { title: 'The bin\'s PIN' }).then(function (v) {
            if (!v) { cb(false); return; }
            try { localStorage.setItem(pinKey, v); } catch (x) {}
            pinAsked = v; send(q, cb, ctx);
          });
          return;
        }
        var body = Msg.queryToBody(q); body.uid = uid; body.pin = pin;
        if (seenRev != null) { body.rev = seenRev; body.seen = (ctx && ctx.seen) || null; }
        api('/api/messages', { method: 'POST', body: body }).then(function (j) { cb(true, shape(j)); }).catch(function (e) {
          if (e.status === 409 && e.body) {
            // this slot changed on the board: hand the widget theirs; nothing is reloaded, the typing stays
            if (e.body.board) seenRev = e.body.board.rev;
            cb(false, { conflict: true, theirs: e.body.theirs || null, error: e.body.error });
            return;
          }
          cb(false, e.body || { error: e.message });
        });
      }
      Msg.create(msgcard, {
        send: send, open: false, identity: false,            // the login is the name here
        canEdit: function (i) { return role !== 'team' || i < Msg.TEAM; },
        hint: 'Type a message and it goes down to the bin\'s screen through its Burrow (within a couple of minutes of the bin\'s next push). ' +
          'The board checks its PIN, so the message needs the PIN that is on the board\'s screen. A title and up to five lines of 16 characters; ' +
          'a start and/or end time, or a number of showings (blank: forever); "at power-on" slots show when the board starts.',
        failText: 'Could not read the messages for this bin.'
      });
    }
    /* feeding and weighing (/api/care): the log for anyone to read; a teacher, or the bin's own team, logs */
    var careBin = null, careLog = null;
    function drawCare() {
      if (S.local) return;
      var e0 = S.bins[uid], bn = e0 ? binNoOf(e0) : (roster && roster.bin);
      if (bn == null) return;
      if (careBin !== bn) {
        careBin = bn;
        api('/api/care?bin=' + encodeURIComponent(bn)).then(function (j) { careLog = j.log || []; drawCare(); }).catch(function () { careLog = []; drawCare(); });
        return;
      }
      if (!careLog) return;
      carecard.hidden = false;
      carecard.innerHTML = careHTML(careLog, { bin: bn, canLog: mayCare(bn), me: S.me });
      wireCare(carecard, bn, function (log) { careLog = log; drawCare(); });
    }
    /* shows for the bin's screen (Surface only, signed in, the same people as messages): shows.js */
    function drawShows() {
      var role = S.me && S.me.role;
      if (S.local || !window.Shows || !role || role === 'local') { showcard.hidden = true; return; }
      var mine = role === 'teacher' || role === 'admin';
      if (!mine) {
        var e0 = S.bins[uid], bn = e0 ? binNoOf(e0) : (roster && roster.bin);
        mine = S.me.team && bn != null && bn === S.me.team.bin;
      }
      if (!mine) { showcard.hidden = true; return; }
      showcard.hidden = false;
      Shows.create(showcard, { uid: uid, api: api });
    }
    /* the 1 Hz live view: while the button is on, this page's stream carries ?watch=<uid> and the
       Burrow polls the bin every second; the readings above and the ticker update each second.
       Only the status text is redrawn per reading, so the button keeps focus. */
    /* What the live view is doing, always said in so many words (HTML): a beating dot and a count
       while readings arrive; how long it has been trying; and, when the website cannot open this
       room's stream, that live is not available (2026-12-07: "connecting to the live stream…"
       stood there for ever at the school, where no Burrow can be reached from outside). */
    var watchSince = 0, liveCount = 0, lastLiveAt = 0;
    var NOT_AVAILABLE = '<b class="bad">Live is not available right now.</b> The website cannot reach the Burrow in this bin\'s room ' +
      '(its link for live viewing is down). The readings above and the charts still update about once a minute.';
    function watchInfo() {
      if (!S.watch[uid]) return 'the Burrow asks this bin for a fresh reading every second while you watch; nothing extra is stored';
      var e = S.bins[uid], st = liveStateFor(uid), waited = Math.max(0, Math.round(Date.now() / 1000 - watchSince));
      if (st === 'down') return NOT_AVAILABLE;
      if (st === 'on' && liveCount) {
        var quiet = Math.round(Date.now() / 1000 - lastLiveAt);
        return '<span class="beat' + (quiet > 5 ? ' late' : '') + '"></span> <b>live</b> · ' + liveCount + ' reading' + (liveCount === 1 ? '' : 's') + ' so far · ' +
          (quiet > 5 ? '<span class="bad">none for ' + quiet + ' s</span>' : 'last one ' + (quiet <= 1 ? 'just now' : quiet + ' s ago')) +
          (e && e.d && isNum(e.d.surface_mm) ? ' · surface ' + Math.round(e.d.surface_mm) + ' mm' : '');
      }
      if (st === 'on') return '<span class="beat late"></span> connected: waiting for the first reading from the bin… <span class="muted">(' + waited + ' s)</span>' +
        (waited > 15 ? ' <span class="bad">The Burrow is not getting an answer from this bin.</span>' : '');
      return '<span class="beat late"></span> connecting to the live stream, please stand by… <span class="muted">(' + waited + ' s)</span>';
    }
    function showInfo() { var i = $('#watchinfo', watchbar); if (i) i.innerHTML = watchInfo(); }
    function drawWatch() {
      var on = !!S.watch[uid];
      if (on && !watchSince) { watchSince = Date.now() / 1000; liveCount = 0; lastLiveAt = 0; }
      if (!on) watchSince = 0;
      watchbar.innerHTML = '<button type="button" class="btn sm ' + (on ? 'on' : 'ghost') + '" id="watch" aria-pressed="' + on + '">' +
        (on ? '■ stop watching' : '▶ watch live (1 reading/s)') + '</button> <span class="muted" id="watchinfo">' + watchInfo() + '</span>';
      $('#watch', watchbar).onclick = function () { selectRange(on ? ((function () { try { return localStorage.getItem('dash.range') || '24h'; } catch (x) { return '24h'; } })()) : 'live'); };
    }
    function drawRanges(step, n) {
      ranges.innerHTML = [['live', 'live 1/s']].concat(RANGES).map(function (x) { return '<button type="button" data-r="' + x[0] + '" class="' + (x[0] === curRange ? 'on' : '') + '" aria-pressed="' + (x[0] === curRange) + '">' + (x[0] === 'live' ? x[1] : x[0]) + '</button>'; }).join('') +
        '<span class="step">' + (step === 'live' ? 'one point per second · ' + n + ' readings · last 10 min' : step ? 'step ' + esc(step) + ' · ' + n + ' buckets' : '') + '</span>';
      Array.prototype.forEach.call(ranges.querySelectorAll('button'), function (b) { b.onclick = function () { if (b.dataset.r !== curRange) selectRange(b.dataset.r); }; });
    }
    function destroyCharts() { charts.forEach(function (c) { c.ch.destroy(); }); charts = []; out.innerHTML = ''; liveSig = null; }
    function flattenNumeric(d) {
      var f = {};
      Object.keys(d || {}).forEach(function (k) {
        var v = d[k];
        if (isNum(v) && typeof v !== 'boolean') f[k] = v;
        else if (Array.isArray(v)) v.forEach(function (x, i) { if (isNum(x)) f[k + '_' + i] = x; });
      });
      return f;
    }
    function selectRange(rname) {
      var wasLive = curRange === 'live';
      curRange = rname;
      if (rname === 'live') { setWatch(uid, true); drawLive(); }
      else { try { localStorage.setItem('dash.range', curRange); } catch (x) { } if (wasLive) setWatch(uid, false); load(); }
      drawWatch();
    }
    function drawLive() {
      var now = nowS();
      while (liveRows.length && liveRows[0].t < now - LIVE_WINDOW_S) liveRows.shift();
      // the window starts at the first reading we have (at least a minute wide) and grows to
      // 10 minutes, then scrolls: eight readings fill the chart instead of hugging its right edge
      var from = Math.min(liveRows.length ? liveRows[0].t : now, now - 60);
      var byMetric = {};
      liveRows.forEach(function (r) {
        Object.keys(r.f).forEach(function (m) {
          if (SKIP_METRICS[m] || /^probe_ok/.test(m)) return;
          var v = r.f[m];
          (byMetric[m] = byMetric[m] || []).push({ t: r.t, min: v, avg: v, max: v, n: 1 });
        });
      });
      var metrics = Object.keys(byMetric).sort(), sig = metrics.join(',');
      drawRanges('live', liveRows.length);
      if (!metrics.length) {
        if (!charts.length) out.innerHTML = '<div class="card empty">' + (liveStateFor(uid) === 'down' ? NOT_AVAILABLE + '<br><span class="muted">Pick 6h or 24h above for the stored readings.</span>'
          : 'Waiting for the first live reading…<br><span class="muted">one point per second for the last 10 minutes; the Burrow polls the bin while you watch</span>') + '</div>';
        return;
      }
      if (sig !== liveSig) {            // first reading, or a part appeared/vanished: rebuild the cards
        destroyCharts(); liveSig = sig;
        var used = {};
        GROUPS.forEach(function (g) {
          var ms = metrics.filter(g.match); if (!ms.length) return;
          ms.forEach(function (m) { used[m] = 1; });
          addChart(g.title, g.unit, ms, false, g.min0, from, now, 1, byMetric);
        });
        metrics.filter(function (m) { return !used[m]; }).forEach(function (m) { addChart(prettyMetric(m), unitFor(m), [m], true, false, from, now, 1, byMetric); });
        return;
      }
      charts.forEach(function (h) {       // same parts as last second: refresh in place
        var series = seriesFor(h.ms, byMetric);
        $('.legend', h.card).innerHTML = legendFor(series, h.unit);
        h.ch.set(series, { from: from, to: now });
      });
    }

    function load() {
      drawRanges(null, 0);
      var span = RANGES.filter(function (x) { return x[0] === curRange; })[0][1];
      var to = nowS(), from = to - span;
      out.innerHTML = '<div class="empty">loading history…</div>';
      api('/api/history?uid=' + encodeURIComponent(uid) + '&from=' + from + '&to=' + to).then(function (h) {
        destroyCharts();
        var pts = (h && h.points) || [], step = (h && h.step) || '5m';
        var stepS = step === '1h' ? 3600 : 300;
        drawRanges(step, pts.length);
        if (!pts.length) {
          out.innerHTML = '<div class="card empty">No history yet for this range.<br><span class="muted">Castings seal every 15 minutes; the first buckets appear after the next quarter hour.</span></div>';
          return;
        }
        // pivot: metric -> [{t,min,avg,max,n}]
        var byMetric = {};
        pts.forEach(function (p) {
          var ts = p[0], data = p[1] || {};
          Object.keys(data).forEach(function (m) {
            var a = data[m]; if (!Array.isArray(a) || !isNum(a[1])) return;
            (byMetric[m] = byMetric[m] || []).push({ t: ts, min: isNum(a[0]) ? a[0] : a[1], avg: a[1], max: isNum(a[2]) ? a[2] : a[1], n: a[3] || 1 });
          });
        });
        var metrics = Object.keys(byMetric).filter(function (m) { return !SKIP_METRICS[m] && !/^probe_ok/.test(m); }).sort();
        var used = {};
        GROUPS.forEach(function (g) {
          var ms = metrics.filter(g.match); if (!ms.length) return;
          ms.forEach(function (m) { used[m] = 1; });
          addChart(g.title, g.unit, ms, false, g.min0, from, to, stepS, byMetric);
        });
        metrics.filter(function (m) { return !used[m]; }).forEach(function (m) { addChart(prettyMetric(m), unitFor(m), [m], true, false, from, to, stepS, byMetric); });
      }).catch(function (err) {
        if (err.message === 'not signed in') return;
        out.innerHTML = '<div class="notice err">Could not load history: ' + esc(err.message) + '</div>';
      });
    }
    function summary(points) {
      var lo = Infinity, hi = -Infinity, sum = 0, n = 0;
      points.forEach(function (p) { if (p.min < lo) lo = p.min; if (p.max > hi) hi = p.max; sum += p.avg * p.n; n += p.n; });
      return { min: lo, max: hi, avg: n ? sum / n : NaN };
    }
    function seriesFor(ms, byMetric) {
      return ms.map(function (m, i) {
        // probes dashed, "room" (out_*) dotted-ish, so lines differ by more than hue
        return { name: prettyMetric(m), color: seriesColor(i), dash: /^probe_|^out_/.test(m), points: byMetric[m] || [] };
      });
    }
    function legendFor(series, unit) {
      return series.map(function (s) {
        var sm = summary(s.points), pts = s.points || [];
        var span = pts.length > 1 ? pts[pts.length - 1].t - pts[0].t : 0;
        var trend = span > 0 && window.linearFit ? window.trendLabel(window.linearFit(pts), span, unit) : '';
        return '<span class="li"><span class="sw ' + (s.dash ? 'dash' : '') + '" style="border-color:' + s.color + '"></span>' + esc(s.name) +
          ' <span class="mm">min ' + f1(sm.min) + ' · avg ' + f1(sm.avg) + ' · max ' + f1(sm.max) + (trend ? ' · <span class="trend" title="least-squares trend over what is on the chart">trend ' + esc(trend) + '</span>' : '') + '</span></span>';
      }).join('');
    }
    function addChart(title, unit, ms, small, min0, from, to, stepS, byMetric) {
      var card = el('div', 'chart-card' + (small ? ' small' : ''));
      var series = seriesFor(ms, byMetric);
      card.innerHTML = '<h3>' + esc(title) + ' <small>' + esc(unit.trim()) + '</small></h3><div class="legend">' + legendFor(series, unit) + '</div><div class="chartbox"></div>';
      out.appendChild(card);
      // a live chart breaks its line after a 5 s hole (a missed poll); a rollup chart after 1.5 buckets
      var ch = LineChart($('.chartbox', card), { unit: unit, gapS: stepS === 1 ? 5 : stepS * 1.5, min0: min0 });
      ch.set(series, { from: from, to: to });
      charts.push({ ch: ch, ms: ms, card: card, unit: unit });
    }

    drawHead(); drawWatch(); loadCode(); drawCare();
    var codeTick = setInterval(function () { if (!document.hidden && (Date.now() - lastTouch < ACTIVE_MS || schoolHours())) loadCode(); }, 60000);   // not in a hidden tab or a page left alone after hours
    if (!e) api('/api/bins').then(function (b) { roster = b && b[uid]; drawHead(); drawCare(); }).catch(function () { });
    load();
    startPolling(); startSSE();
    S.rowListeners.push(function (row) {
      if (row.uid !== uid) return;
      if (row.src === 'live') { liveCount++; lastLiveAt = Date.now() / 1000; }
      drawHead(); showInfo();
      if (S.watch[uid] || row.src === 'live') {          // every reading while watching feeds the live range
        liveRows.push({ t: row.ts, f: flattenNumeric(row.d) });
        if (curRange === 'live') drawLive();
      }
    });
    var watchTick = setInterval(function () { if (S.watch[uid]) showInfo(); }, 1000);
    return { onNow: function () { drawHead(); drawCare(); }, onProjector: onProjector, onSSE: function () { showInfo(); if (curRange === 'live' && !charts.length) drawLive(); },
      destroy: function () { clearInterval(watchTick); clearInterval(codeTick); if (reelPlayer) reelPlayer.destroy(); setWatch(uid, false); destroyCharts(); } };
  }

  /* ---- view: live ---------------------------------------------------- */
  var SPARK_METRICS = [['in_temp_c', 'air temp °C'], ['in_hum_pct', 'air humidity %'], ['moist1_pct', 'soil moisture 1 %'], ['moist2_pct', 'soil moisture 2 %']];
  var WATCH = ['in_temp_c', 'in_hum_pct', 'moist1_pct', 'moist2_pct', 'out_temp_c', 'light_pct', 'surface_mm'];
  function viewLive(main) {
    var sparkMetric = 'in_temp_c';
    var banner = el('div', 'notice'); banner.hidden = true; main.appendChild(banner);
    var grid = el('div', 'livegrid'); main.appendChild(grid);
    var left = el('div', 'card ticker'); left.innerHTML = '<h3>Incoming readings</h3><ol id="tick"></ol>'; grid.appendChild(left);
    var right = el('div'); right.innerHTML = '<div class="toolbar"><label for="sm">sparkline</label><select id="sm">' +
      SPARK_METRICS.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select><span class="hint">last 60 readings, held in this tab only</span></div><div class="sparks" id="sparks"></div>';
    grid.appendChild(right);
    var ol = $('#tick', left), sparks = $('#sparks', right), cards = {};
    $('#sm', right).onchange = function () { sparkMetric = this.value; drawSparks(true); };

    function changes(d, prev) {
      var parts = [];
      WATCH.forEach(function (k) {
        if (!isNum(d[k])) return;
        var p = prev && prev.d && prev.d[k], delta = isNum(p) ? d[k] - p : null;
        var arrow = delta === null || Math.abs(delta) < 0.05 ? '' : (delta > 0 ? ' <span class="up">▲' + f1(Math.abs(delta)) + '</span>' : ' <span class="dn">▼' + f1(Math.abs(delta)) + '</span>');
        parts.push(prettyMetric(k) + ' <b>' + (k === 'surface_mm' ? Math.round(d[k]) : f1(d[k])) + '</b>' + arrow);
      });
      return parts.join(' · ');
    }
    function addTick(item, isNew) {
      var row = item.row, e = entryFromRow(row);
      var li = el('li', isNew ? 'new' : '');
      li.innerHTML = '<span class="t">' + clock(row.ts) + '</span><a class="n" href="/bin/' + encodeURIComponent(row.uid) + '">' + esc(teamOf(e)) + '</a>' +
        '<span class="ch">' + changes(e.d || {}, item.prev) + (row.src === 'pull' ? ' · <i>pulled</i>' : '') + '</span>';
      if (isNew) ol.insertBefore(li, ol.firstChild); else ol.appendChild(li);
      while (ol.children.length > 150) ol.removeChild(ol.lastChild);
    }
    function drawSparks(force) {
      var now = nowS(), uids = Object.keys(S.bins).sort(function (a, b) { return teamOf(S.bins[a]).localeCompare(teamOf(S.bins[b])); });
      uids.forEach(function (uid) {
        var e = S.bins[uid], c = cards[uid];
        if (!c) {
          c = cards[uid] = el('a', 'spark'); c.href = '/bin/' + encodeURIComponent(uid);
          c.innerHTML = '<div class="n"></div><div class="v"><span></span><b></b></div><canvas height="40"></canvas>';
        }
        c.className = 'spark ' + statusOf(e, now);
        $('.n', c).textContent = teamOf(e);
        var vals = (S.liveBuf[uid] && S.liveBuf[uid][sparkMetric]) || [];
        var cur = e.d && e.d[sparkMetric];
        $('.v span', c).textContent = vals.length + ' pts · ' + ago(e.ts);
        $('.v b', c).textContent = f1(cur) + (unitFor(sparkMetric).trim());
        sparks.appendChild(c);
        if (force || c._n !== vals.length) { sparkline($('canvas', c), vals, seriesColor(0)); c._n = vals.length; }
      });
    }
    function banner_() {
      var st = sseState();
      banner.hidden = st === 'on' || st === 'connecting';
      banner.textContent = st === 'down' ? 'Edge live stream offline — polling /api/now every 15 s instead.' : 'Live stream unavailable in this browser — polling instead.';
    }
    // when SSE is down, poll results still produce "rows" for the ticker: any bin whose ts moved
    var lastTs = {}, lastEntry = {};
    function onNow() {
      Object.keys(S.bins).forEach(function (uid) {
        var e = S.bins[uid], prev = lastEntry[uid];
        lastEntry[uid] = e;
        if (sseState() !== 'on' && lastTs[uid] && e.ts > lastTs[uid]) {
          var row = { ts: e.ts, uid: uid, name: e.name, room: e.room, edge: e.edge, src: e.src, d: e.d, clk: e.clk };
          onRow(row, prev); return;   // onRow fans out to the listener below, which draws the tick
        }
        lastTs[uid] = e.ts;
      });
      drawSparks(false); banner_();
    }
    S.ticker.slice(0, 150).forEach(function (it) { addTick(it, false); });
    S.rowListeners.push(function (row, e) { lastTs[row.uid] = row.ts; lastEntry[row.uid] = e; addTick(S.ticker[0], true); drawSparks(false); });
    startPolling(); startSSE();
    drawSparks(true); banner_();
    if (!ol.children.length) ol.innerHTML = '<li class="muted">waiting for the first reading…</li>';
    var firstReal = S.rowListeners[S.rowListeners.length - 1];
    S.rowListeners[S.rowListeners.length - 1] = function (row, e) { var w = ol.querySelector('li.muted'); if (w) w.remove(); firstReal(row, e); };
    return { onNow: onNow, onSSE: banner_, destroy: function () { } };
  }

  /* ---- view: login (Surface only) ------------------------------------ */
  function viewLogin(main) {
    if (S.local) {   // a Burrow has no accounts: physical presence is the credential
      main.appendChild(el('div', 'card empty', 'No sign-in here: this classroom Burrow is open to everyone in the room. <a href="/">Back to the wall</a>.'));
      return { destroy: function () { } };
    }
    var box = el('div', 'card login');
    box.innerHTML = '<h1>Sign in</h1><p class="muted">Pick your team, type the team passphrase and your first name.</p>' +
      '<form id="lf"><div class="field" id="teamf"><label for="team">Team</label><select id="team" required><option value="">loading teams…</option></select></div>' +
      '<div class="field" id="namef" hidden><label for="sn">Staff name</label><input type="text" id="sn" maxlength="40" autocomplete="username"></div>' +
      '<div class="field"><label for="pp" id="ppl">Passphrase</label><input type="password" id="pp" required autocomplete="current-password"></div>' +
      '<div class="field" id="fnf"><label for="fn">Your first name</label><input type="text" id="fn" required maxlength="40" autocomplete="given-name"></div>' +
      '<div class="notice err" id="lerr" hidden></div><button class="btn g" type="submit">Sign in</button> ' +
      '<button class="btn ghost sm" type="button" id="staff">Teacher or admin? Sign in by name</button></form>';
    main.appendChild(box);
    var sel = $('#team', box), err = $('#lerr', box), staff = false;
    /* Staff accounts are not in the public team list: they sign in with a
       name and a real password instead of a team and a passphrase. */
    $('#staff', box).onclick = function () {
      staff = !staff;
      $('#teamf', box).hidden = staff; $('#namef', box).hidden = !staff; $('#fnf', box).hidden = staff;
      sel.required = !staff; $('#fn', box).required = !staff; $('#sn', box).required = staff;
      $('#ppl', box).textContent = staff ? 'Password' : 'Passphrase';
      this.textContent = staff ? 'Student? Sign in with your team' : 'Teacher or admin? Sign in by name';
      (staff ? $('#sn', box) : sel).focus();
    };
    api('/api/teams').then(function (teams) {
      teams = Array.isArray(teams) ? teams : (teams && teams.teams) || [];
      var byP = {};
      teams.forEach(function (t) { var p = t.period != null ? t.period : '?'; (byP[p] = byP[p] || []).push(t); });
      sel.innerHTML = '<option value="">choose your team…</option>' + Object.keys(byP).sort(function (a, b) { return cmpNum(+a, +b); }).map(function (p) {
        return '<optgroup label="Period ' + esc(p) + '">' + byP[p].sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); })
          .map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + (t.bin != null ? ' (bin ' + esc(t.bin) + ')' : '') + '</option>'; }).join('') + '</optgroup>';
      }).join('');
    }).catch(function (e) { sel.innerHTML = '<option value="">teams unavailable</option>'; err.hidden = false; err.textContent = 'Could not load the team list: ' + e.message; });
    $('#lf', box).onsubmit = function (ev) {
      ev.preventDefault(); err.hidden = true;
      var btn = $('button[type=submit]', box); btn.disabled = true;
      var body = staff ? { name: $('#sn', box).value.trim(), passphrase: $('#pp', box).value }
                       : { team_id: sel.value, passphrase: $('#pp', box).value, first_name: $('#fn', box).value.trim() };
      api('/api/login', { method: 'POST', body: body })
        .then(function (j) {
          S.me = j && j.me ? Object.assign({ ok: true }, j.me) : null;
          return S.me ? null : api('/api/me').then(function (m) { S.me = m; });
        })
        .then(function () {
          S.local = false;
          // ?next= (from a login-only page outside this app, e.g. /bluetooth.html): a full page load
          var next = new URLSearchParams(location.search).get('next');
          if (next && /^\/[a-z0-9._\/-]*$/i.test(next) && next.indexOf('//') < 0) { location.href = next; return; }
          navigate(location.pathname === '/login' ? '/' : location.pathname);
        })
        .catch(function (e) { btn.disabled = false; err.hidden = false; err.textContent = e.status === 429 ? 'Too many tries; wait a minute.' : e.status === 401 || e.status === 403 ? 'Wrong team or passphrase.' : e.message; });
    };
    return { destroy: function () { } };
  }

  /* ---- view: signal meter -------------------------------------------------
     For walking around with a phone while placing the Opals: this Burrow's Opal
     reports the signal of its own upstream hop twice a second (a Tunnel: the 5 GHz
     link to the Portal; the Portal: the school/home network). On the Surface the
     same page reads any room through /api/edge/<room>/signal. */
  function sigClass(dbm) { return !isNum(dbm) ? 'none' : dbm >= -50 ? 'great' : dbm >= -62 ? 'good' : dbm >= -72 ? 'fair' : 'weak'; }
  function sigWord(dbm) { return { great: 'excellent', good: 'good', fair: 'fair', weak: 'weak', none: 'no link' }[sigClass(dbm)]; }
  function viewSignal(main, r) {
    var room = r.room != null ? r.room : (S.local ? null : 1);
    var samples = [], timer = null, alive = true, lastAt = 0, errors = 0;
    var box = el('div', 'card signal'); main.appendChild(box);
    box.innerHTML = (S.local ? '' : '<div class="toolbar"><label for="sroom">room</label><select id="sroom">' + [0, 1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (n === room ? ' selected' : '') + '>' + (n === 0 ? '0 · Portal (worm room)' : n + ' · Tunnel ' + n) + '</option>'; }).join('') + '</select></div>') +
      '<div class="big"><div class="dbm">–</div><div class="word">connecting…</div></div>' +
      '<div class="bar"><i></i></div>' +
      '<canvas class="spark" height="70"></canvas>' +
      '<div class="meta" id="smeta"></div><div class="clients" id="sclients"></div>' +
      '<p class="muted small">Twice a second. Green is −50 dBm or better, orange below −62, red below −72. The line is the last minute. Walk, pause two seconds, read.</p>';
    if (!S.local) $('#sroom', box).onchange = function () { navigate('/signal/' + this.value); };
    var dbmEl = $('.dbm', box), wordEl = $('.word', box), bar = $('.bar i', box), canvas = $('.spark', box), meta = $('#smeta', box), clients = $('#sclients', box);
    function draw() {
      var W = canvas.width = canvas.clientWidth || 320, H = canvas.height, ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      var lo = -90, hi = -30, n = 120, pts = samples.slice(-n);
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--line').trim() || '#ddd'; ctx.lineWidth = 1;
      [-50, -62, -72].forEach(function (v) { var y = H - (v - lo) / (hi - lo) * H; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); });
      ctx.strokeStyle = '#2E7DBC'; ctx.lineWidth = 2; ctx.beginPath();
      var started = false;
      pts.forEach(function (s, i) {
        if (!isNum(s)) { started = false; return; }
        var x = i / (n - 1) * W, y = H - (Math.max(lo, Math.min(hi, s)) - lo) / (hi - lo) * H;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    function show(j) {
      var dbm = j && isNum(j.signal) ? j.signal : null, cls = sigClass(dbm);
      samples.push(dbm); if (samples.length > 240) samples.shift();
      box.className = 'card signal ' + cls;
      dbmEl.textContent = isNum(dbm) ? dbm + ' dBm' : (j && j.error ? 'no answer' : '–');
      wordEl.textContent = isNum(dbm) ? sigWord(dbm) + (j.ssid ? ' · ' + j.ssid : '') : (j && j.error ? j.error : (j && j.state) || 'no link');
      bar.style.width = (isNum(dbm) ? Math.max(0, Math.min(100, (dbm + 90) / 60 * 100)) : 0) + '%';
      meta.innerHTML = (j && j.host ? 'Opal <span class="mono">' + esc(j.host) + '</span> · ' : '') + (j && j.state ? esc(j.state) : '') + (j && j.band ? ' · ' + esc(j.band) : '') + (j && j.ip ? ' · got <span class="mono">' + esc(j.ip) + '</span>' : '') +
        ' · <span id="sage"></span>' + (errors ? ' · <span class="bad">' + errors + ' misses</span>' : '');
      if (j && Array.isArray(j.clients)) {
        var cs = j.clients.filter(function (c) { return isNum(c.signal); });
        clients.innerHTML = cs.length ? '<h3>Seen from the Portal</h3>' + cs.sort(function (a, b) { return b.signal - a.signal; }).map(function (c) {
          return '<div class="cl ' + sigClass(c.signal) + '"><b>' + esc(c.name || c.mac) + '</b> <span class="mono">' + esc(c.ip || '') + '</span> <span class="v">' + c.signal + ' dBm</span>' + (c.band ? ' <span class="muted">' + esc(c.band) + '</span>' : '') + '</div>';
        }).join('') : '';
      }
      draw();
    }
    function tick() {
      if (!alive) return;
      var url = S.local ? '/api/signal' : '/api/edge/' + room + '/signal';
      api(url).then(function (j) { lastAt = Date.now(); show(j); }).catch(function (e) { errors++; if (e.message !== 'not signed in') show({ error: e.message }); })
        .then(function () { if (alive) timer = setTimeout(tick, 500); });
    }
    var ageT = setInterval(function () { var a = $('#sage', box); if (a) a.textContent = lastAt ? 'updated ' + ((Date.now() - lastAt) / 1000).toFixed(1) + ' s ago' : 'no sample yet'; }, 200);
    tick();
    return { destroy: function () { alive = false; clearTimeout(timer); clearInterval(ageT); } };
  }

  /* ---- view: admin (Surface, teacher/admin) --------------------------- */
  var TABS = [['edges', 'Devices'], ['sessions', "Who's looking"], ['visits', 'Visits'], ['cal', 'Calibrate'], ['classes', 'Classes'], ['teams', 'Teams'], ['castings', 'Castings'], ['stats', 'Stats'], ['password', 'My password']];

  /* ---- Devices: the Burrows and their Opals, as machines (not the worm data) ----------
     One card per Burrow from its status brief: the same object a Burrow serves at
     /api/status and uploads in every snapshot, so the Surface shows it remotely. */
  function mbps(v) { return isNum(v) ? (v >= 100 ? Math.round(v) : v.toFixed(1)) : '–'; }
  function dur(s) { if (!isNum(s)) return '–'; if (s < 3600) return Math.floor(s / 60) + ' min'; if (s < 86400) return (s / 3600).toFixed(1) + ' h'; return (s / 86400).toFixed(1) + ' d'; }
  function deviceCard(name, s, meta, peerNet) {
    s = s || {}; meta = meta || {};
    var now = nowS(), seen = meta.last_seen || s.ts, up = isNum(seen) && now - seen < 300;
    // the snapshot carries the watchdog's brief (upstream/signal/last_event flattened); a Burrow's own
    // /api/status carries the full state (repeater{}, events[], reboots[]): read either
    var t = s.tunnel || {}, rep = t.repeater || {}, ev = (t.events || []).slice(-1)[0] || [];
    var upstream = t.upstream || rep.ssid, signal = isNum(t.signal) ? t.signal : rep.signal;
    var reboots = Array.isArray(t.reboots) ? t.reboots.length : t.reboots, lastEvent = t.last_event || ev[1], lastEventAt = t.last_event_at || ev[0];
    var net = s.net || {}, cls = up ? (t.state && t.state !== 'ok' ? 'warn' : 'ok') : 'stale';
    var netNames = Object.keys(net).sort(function (a, b) { return (a === 'internet') - (b === 'internet') || a.localeCompare(b); });   // peers first, internet last
    var tun = t.state ? esc(t.state) + (upstream ? ' · on <b>' + esc(upstream) + '</b>' : '') + (isNum(signal) ? ' ' + signal + ' dBm' : '') +
      (isNum(t.clients) ? ' · ' + t.clients + ' clients' : '') + (reboots ? ' · ' + reboots + ' reboots' : '') +
      (t.down_since ? ' · <span class="bad">down since ' + esc(clock(t.down_since)) + '</span>' : '') +
      (lastEvent ? '<div class="muted small">' + esc(lastEvent) + (lastEventAt ? ' (' + ago(lastEventAt) + ')' : '') + '</div>' : '') : '<span class="muted">no Opal watchdog</span>';
    /* this Pi's Cloudflare tunnel (Live page, signal meter, 1/s view, ssh), as the Burrow itself finds it */
    var cf = s.cf, cfLine = '';
    if (cf && !cf.error) {
      var portOk = cf.tcp7844 === true;
      cfLine = (cf.service === 'active' ? 'service running' : '<span class="bad">service ' + esc(cf.service || '?') + '</span>') + ' · ' +
        (portOk ? '<span class="good">port 7844 open</span>'
          : '<span class="bad">port 7844 to Cloudflare blocked</span>' + (cf.tcp443 ? ' <span class="muted">(443 to the same hosts works: this network lets only web ports out)</span>' : ' <span class="muted">(443 fails too: ' + esc(cf.tcp7844_error || 'no route') + ')</span>')) +
        (cf.log && !(portOk && cf.service === 'active') ? '<div class="muted small mono">' + esc(cf.log) + '</div>' : '') +
        (cf.at ? ' <span class="muted">' + ago(cf.at) + '</span>' : '');
    } else if (cf && cf.error) cfLine = '<span class="muted">could not look: ' + esc(cf.error) + '</span>';
    var links = netNames.map(function (p) {
      var n = net[p] || {};
      if (!n.at) return '<div><b>' + esc(p) + '</b> <span class="muted">not measured yet</span></div>';
      /* the internet row pings 1.1.1.1; a network that drops ping (the school's does) is timed by a
         TCP handshake to it instead (ping_via tcp). A Burrow still on the old code has no such
         fallback: with a working download, "no ping reply" only says the network drops ping. */
      var works = isNum(n.up_mbps) && !n.error;
      var ping = isNum(n.ms) ? ' · ping ' + n.ms + ' ms' + (n.ping_via === 'tcp' ? ' <span class="muted" title="This network drops ping; this is the time of a TCP handshake to the same address.">(tcp)</span>' : '') +
          (isNum(n.ms_max) && n.ms_max > 3 * n.ms ? ' <span class="muted">(max ' + n.ms_max + ')</span>' : '')
        : (isNum(n.loss_pct) ? (p === 'internet' && works ? ' · <span class="muted">ping not answered (this network drops it)</span>' : ' · <span class="bad">no ping reply</span>') : '');
      /* where that other Burrow is: the network its Opal is on, as it reports itself */
      var pt = peerNet && peerNet[p], where = pt && pt.upstream ? ' <span class="muted">(on ' + esc(pt.upstream) + (isNum(pt.signal) ? ' ' + pt.signal + ' dBm' : '') + ')</span>' : '';
      var mine = (s.tunnel || {}).upstream;
      /* a peer that cannot be reached: say so first; an old measurement is not the link's speed now */
      if (n.error && p !== 'internet') return '<div><b>' + esc(p) + '</b>' + where + ' <span class="bad">not reachable from here</span>' +
        (pt && pt.upstream && mine && pt.upstream !== 'WormHole-Core' && pt.upstream !== mine ? ' <span class="muted">· it is on another network</span>' : '') +
        ' <span class="muted">' + ago(n.at) + (isNum(n.up_mbps) ? ' · when last reached: ↑ ' + mbps(n.up_mbps) + ' ↓ ' + mbps(n.down_mbps) + ' Mbit/s' : '') + '</span></div>';
      var loss = isNum(n.loss_pct) && n.loss_pct > 0 && n.loss_pct < 100 ? ' · <span class="bad">' + n.loss_pct + '% loss</span>' : '';
      if (n.error && !isNum(n.up_mbps)) return '<div><b>' + esc(p) + '</b> <span class="bad">' + esc(n.error) + '</span>' + ping + loss + ' <span class="muted">' + ago(n.at) + '</span></div>';
      return '<div><b>' + esc(p) + '</b>' + where + ' ↑ ' + mbps(n.up_mbps) + ' ↓ ' + mbps(n.down_mbps) + ' Mbit/s' + ping + loss + ' <span class="muted">' + ago(n.at) + (n.error ? ' · last try failed: ' + esc(n.error) : '') + '</span></div>';
    }).join('') || '<span class="muted">no throughput targets</span>';
    var roomNo = meta.room != null ? meta.room : s.room;
    return '<div class="card device ' + cls + '" id="dev-' + esc(name) + '"><h3><span class="lamp tile-' + cls + '"></span>' + esc(name) + ' <small class="muted">room ' + esc(roomNo) + ' · v' + esc(s.version || '?') + (s.build ? ' · <span class="mono">' + esc(String(s.build).split(' ')[0]) + '</span>' : ' · <span class="bad">no build stamp</span>') + '</small>' +
      (isNum(roomNo) ? '<a class="btn ghost sm" href="' + (S.local ? '/signal' : '/signal/' + roomNo) + '">signal meter</a>' : '') + '</h3>' +
      '<dl class="kv">' +
      '<dt>seen</dt><dd>' + (isNum(seen) ? esc(ago(seen)) + ' <span class="muted">(' + esc(dateTime(seen)) + ')</span>' : '–') + '</dd>' +
      (meta.enrolled ? '<dt>Pi</dt><dd class="mono">' + esc(meta.enrolled.serial) + ' <span class="muted">enrolled ' + esc(ago(meta.enrolled.enrolled_at)) + (meta.enrolled.replaced ? ', replaced ' + esc(meta.enrolled.replaced) : '') + '</span></dd>' : '') +
      '<dt>up</dt><dd>' + dur(s.up_s) + ' <span class="muted">· clock ' + esc(s.clk || '?') + ' · disk ' + (isNum(s.disk_pct) ? s.disk_pct + '%' : '–') + '</span></dd>' +
      '<dt>links</dt><dd>' + (s.cloud_ok ? '<span class="good">cloud ok</span>' : '<span class="bad">cloud down</span>') + (isNum(s.peers_ok) ? ' · peers ' + s.peers_ok : '') +
        ' · ' + (s.bins ? '<a href="/?burrow=' + encodeURIComponent(name) + '" data-tip-title="' + s.bins + ' bins in ' + esc(name) + '\'s list" data-tip="The bins this Burrow hears, or hears of from another Burrow." data-tip-foot="Click to see them on the wall.">bins ' + s.bins + '</a>' : 'bins ' + (s.bins != null ? s.bins : '–')) + (s.live_clients ? ' · ' + s.live_clients + ' live viewers' : '') + (s.watching ? ' · watching ' + s.watching : '') + '</dd>' +
      ((s.quiet && s.quiet.length) ? '<dt>quiet</dt><dd><a class="bad" href="/?bins=' + s.quiet.map(encodeURIComponent).join(',') + '" data-tip-title="' + s.quiet.length + ' bin' + (s.quiet.length > 1 ? 's' : '') + ' silent" data-tip="Bins this Burrow heard, that have sent nothing for over 10 minutes." data-tip-foot="Click to see them on the wall.">' + s.quiet.length + ' bin' + (s.quiet.length > 1 ? 's' : '') + ' silent over 10 min</a></dd>' : '') +
      ((s.events && s.events.queued) ? '<dt>events</dt><dd><span class="bad">' + s.events.queued + ' queued, not yet delivered</span>' + (s.events.last_error ? ' <span class="muted">' + esc(s.events.last_error) + '</span>' : '') + '</dd>' : '') +
      '<dt>Opal</dt><dd>' + tun + '</dd>' +
      (cfLine ? '<dt>tunnel</dt><dd>' + cfLine + '</dd>' : '') +
      '<dt>throughput</dt><dd>' + links + '</dd>' +
      (isNum(s.castings) ? '<dt>castings</dt><dd>' + s.castings + (s.unverified ? ' <span class="bad">(' + s.unverified + ' unverified)</span>' : '') + '</dd>' : '') +
      '</dl>' + binsUnder(meta.bins) + '</div>';
  }
  /* the bins a Burrow knows: the ones pushing to it, and the ones it learnt from a peer (via). Click to expand. */
  function binsUnder(bins) {
    if (!Array.isArray(bins)) return '';
    var now = nowS(), mine = bins.filter(function (b) { return !b.via; }), peers = bins.length - mine.length;
    var fresh = bins.filter(function (b) { return isNum(b.ts) && now - b.ts < 300; }).length;
    if (!bins.length) return '<details class="bins"><summary>no bins heard</summary><div class="muted small">No bin has pushed to this Burrow and no peer has told it about one.</div></details>';
    return '<details class="bins"><summary>' + mine.length + ' bin' + (mine.length === 1 ? '' : 's') + ' pushing here' + (peers ? ', ' + peers + ' via other Burrows' : '') +
      ' <span class="muted">(' + fresh + ' heard in the last 5 min)</span></summary>' +
      '<div class="tablewrap"><table><thead><tr><th>team</th><th>bin</th><th>period</th><th>last reading</th><th>how</th><th>address</th></tr></thead><tbody>' +
      bins.map(function (b) {
        var st = isNum(b.ts) ? (now - b.ts < 300 ? 'ok' : (now - b.ts < 3600 ? 'warn' : 'stale')) : 'stale';
        return '<tr><td><span class="lamp tile-' + st + '"></span> <a href="/bin/' + encodeURIComponent(b.uid) + '">' + esc(b.team || b.name || b.uid) + '</a>' + (b.name && b.team && b.name !== b.team ? ' <span class="muted">' + esc(b.name) + '</span>' : '') + '</td>' +
          '<td class="num">' + (b.bin != null ? esc(b.bin) : '–') + '</td><td class="num">' + (b.period != null ? esc(b.period) : '–') + '</td>' +
          '<td>' + (isNum(b.ts) ? esc(ago(b.ts)) + ' <span class="muted">clock ' + esc(b.clk || '?') + '</span>' : '–') + (b.buffered > 0 ? ' <span class="bad">' + b.buffered + ' buffered</span>' : '') + '</td>' +
          '<td>' + (b.via ? 'via <b>' + esc(b.via) + '</b>' : esc(b.src || 'push')) + '</td><td class="mono">' + esc(b.ip || '') + '</td></tr>';
      }).join('') + '</tbody></table></div></details>';
  }
  /* rollouts: one Burrow at a time. Type a commit, click Update on one Pi; the next button stays off
     until that Pi reports the new build (its snapshot carries it) or the request errors out. */
  function rolloutHTML(j, rows) {
    var open = j && j.open, byEdge = {};
    ((j && j.rollouts) || []).forEach(function (r) { byEdge[r.edge] = r; });
    var remembered = ''; try { remembered = localStorage.getItem('rollout.build') || ''; } catch (e) {}
    var h = '<h3>Update the Burrows <small class="muted">one at a time</small></h3>' +
      '<p class="muted">Paste the commit (from <span class="mono">git log</span> on main) and click Update on one Burrow. ' +
      'It downloads that commit from GitHub, checks the hash the Surface computed, installs and restarts, then reports its build here. ' +
      'The other buttons wake up when it is done.</p>' +
      '<div class="toolbar">commit <input id="rollout-build" class="mono" placeholder="e.g. 4df0cf4" value="' + esc(remembered) + '" style="width:12em"></div>' +
      '<div class="tablewrap"><table><thead><tr><th>Burrow</th><th>running</th><th>asked for</th><th>state</th><th></th></tr></thead><tbody>';
    rows.forEach(function (x) {
      var r = byEdge[x.edge] || null, running = x.status && x.status.build ? String(x.status.build).split(' ')[0] : '';
      var state = !r ? '' : r.error ? '<span class="bad">' + esc(r.error) + '</span>' : r.done_at ? '<span class="good">done ' + esc(ago(r.done_at)) + '</span>' : '<span class="warn">updating… since ' + esc(ago(r.requested_at)) + '</span>';
      var busy = open && open !== x.edge, mine = open === x.edge;
      h += '<tr><td><b>' + esc(x.edge) + '</b></td><td class="mono">' + esc(running || '?') + '</td><td class="mono">' + esc(r ? r.build : '') + '</td><td>' + state + '</td><td>' +
        (mine ? '<button type="button" class="btn sm ghost" data-edge="' + esc(x.edge) + '" data-act="cancel">cancel</button>'
              : '<button type="button" class="btn sm" data-edge="' + esc(x.edge) + '" data-act="go"' + (busy ? ' disabled title="' + esc(open) + ' is updating"' : '') + '>Update</button>') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }
  /* Pico code over Wi-Fi (lib/ota.py on the Bins): make a release from a commit, send it to one
     bin, then (once that one is running it) to every bin. A bin keeps its name, shows, messages,
     calibration, Wi-Fi and its main.py settings; a version that does not start cleanly rolls back. */
  /* A row's colour says where the bin stands, the most urgent first:
       red     rolled back (an update failed there and the old code is back)
       orange  silent: nothing heard for over 10 minutes, so it cannot be updated or checked now
       green   updating: asked for another version and on its way, or trying it out
       yellow  two or more releases behind the newest (or older than every release)
       gray    one release behind
       white   on the newest release
     When a row's colour changes between two refreshes it flashes the old and the new a few times. */
  var PICO_STATES = { fail: 'rolled back', silent: 'silent over 10 min', busy: 'updating', old: 'two or more behind', one: 'one behind', ok: 'on the newest' };
  var PICO_SILENT_S = 600, picoWas = {};
  /* A legend chip has three states, a click going from one to the next: off -> only these ->
     all BUT these -> off. "All but: on the newest" is every bin that still needs attention.
     Kept across the page's refreshes. */
  var picoFilter = '', picoInvert = false;
  /* The table's own filters and sort, kept across refreshes: a box per column (bin: numbers and ranges
     like "30-34, 41"; name: any part of it) or a list of what is there (Burrow, running, asked for,
     state), and a click on a column's heading sorts by it (again: the other way). Ticked bins stay
     ticked. "Update selected" and "Update shown" give those bins the release in one request. */
  var picoCols = { bin: '', name: '', team: '', teacher: '', period: '', group: '', edge: '', code: '', want: '', state: '' };
  var picoSort = { k: 'bin', dir: 1 }, picoSel = {};
  var PICO_ORDER = ['fail', 'silent', 'busy', 'old', 'one', 'ok'];
  function picoBinMatch(q, bin) {
    var toks = String(q).trim().replace(/\s*-\s*/g, '-').split(/[\s,]+/).filter(Boolean);
    if (!toks.length) return true;
    var n = bin === '' ? NaN : Number(bin);
    return toks.some(function (t) {
      var m = /^(\d+)-(\d+)$/.exec(t);
      if (m) return n >= +m[1] && n <= +m[2];
      if (/^\d+$/.test(t)) return n === +t;
      return String(bin).indexOf(t) >= 0;
    });
  }
  function picoRowShown(tr) {
    if (picoFilter && ((tr.dataset.state === picoFilter) === picoInvert)) return false;
    var c = picoCols;
    if (c.bin && !picoBinMatch(c.bin, tr.dataset.bin)) return false;
    if (c.name && tr.dataset.label.toLowerCase().indexOf(c.name.trim().toLowerCase()) < 0) return false;
    if (c.team && tr.dataset.team.toLowerCase().indexOf(c.team.trim().toLowerCase()) < 0) return false;
    return ['teacher', 'period', 'group', 'edge', 'code', 'want', 'state'].every(function (k) { return !c[k] || tr.dataset[k] === (c[k] === '(none)' ? '' : c[k]); });
  }
  function picoCount(root) {
    var trs = Array.prototype.slice.call(root.querySelectorAll('.picotable tbody tr'));
    var shown = trs.filter(function (t) { return !t.hidden; });
    var sel = trs.filter(function (t) { return picoSel[t.dataset.uid]; });
    var shownSel = shown.filter(function (t) { return picoSel[t.dataset.uid]; });
    var put = function (sel2, n) { var b = root.querySelector(sel2); if (!b) return; b.querySelector('.pico-n').textContent = n; b.disabled = !n; };
    put('[data-pico-many="sel"]', sel.length); put('[data-pico-many="shown"]', shown.length);
    var all = root.querySelector('#pico-all');
    if (all) { all.checked = !!shown.length && shownSel.length === shown.length; all.indeterminate = !!shownSel.length && shownSel.length < shown.length; }
    var un = root.querySelector('#pico-unsel'); if (un) un.style.visibility = sel.length ? 'visible' : 'hidden';
    var any = Object.keys(picoCols).some(function (k) { return picoCols[k]; });
    var cl = root.querySelector('#pico-clear'); if (cl) cl.style.visibility = any ? 'visible' : 'hidden';
  }
  function picoApplySort(root) {
    var tb = root.querySelector('.picotable tbody'); if (!tb) return;
    var k = picoSort.k, d = picoSort.dir;
    var key = function (t) {
      return k === 'bin' ? Number(t.dataset.bin === '' ? 1e9 : t.dataset.bin) : k === 'code' ? Number(t.dataset.codeidx) : k === 'want' ? Number(t.dataset.wantidx)
        : k === 'state' ? PICO_ORDER.indexOf(t.dataset.state) : k === 'period' || k === 'group' ? Number(t.dataset[k] === '' ? 1e9 : t.dataset[k])
        : (k === 'name' ? t.dataset.label : (k === 'team' || k === 'teacher' ? t.dataset[k] : t.dataset.edge) || '~').toLowerCase();
    };
    var trs = Array.prototype.slice.call(tb.children);
    trs.sort(function (a, b) { var x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : Number(a.dataset.bin || 1e9) - Number(b.dataset.bin || 1e9)) * (x === y ? 1 : d); });
    trs.forEach(function (t) { tb.appendChild(t); });
    Array.prototype.forEach.call(root.querySelectorAll('.picotable [data-sort]'), function (b) {
      var on = b.getAttribute('data-sort') === k, th = b.closest('th');
      b.querySelector('.sortmark').textContent = on ? (d > 0 ? '▲' : '▼') : '▲';
      b.querySelector('.sortmark').style.visibility = on ? 'visible' : 'hidden';
      th.setAttribute('aria-sort', on ? (d > 0 ? 'ascending' : 'descending') : 'none');
    });
  }
  function picoApplyFilter(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.picotable tbody tr'), function (tr) { tr.hidden = !picoRowShown(tr); });
    picoCount(root);
    Array.prototype.forEach.call(root.querySelectorAll('.picolegend [data-pstate]'), function (c) {
      var k = c.getAttribute('data-pstate'), mine = k === picoFilter, st = !k ? (picoFilter ? 'off' : 'on') : mine ? (picoInvert ? 'not' : 'on') : 'off';
      c.classList.toggle('on', st === 'on'); c.classList.toggle('inv', st === 'not');
      c.setAttribute('aria-pressed', st === 'off' ? 'false' : st === 'on' ? 'true' : 'mixed');
      c.setAttribute('data-mode', st);
      if (k) c.title = st === 'off' ? 'Click: show only these bins' : st === 'on' ? 'Showing only these. Click again: show every bin BUT these' : 'Showing every bin but these. Click again: show all';
      var pre = c.querySelector('.notmark'); if (pre) pre.hidden = st !== 'not';
    });
  }
  function picoChipClick(k) {
    if (!k) { picoFilter = ''; picoInvert = false; }
    else if (picoFilter !== k) { picoFilter = k; picoInvert = false; }
    else if (!picoInvert) picoInvert = true;
    else { picoFilter = ''; picoInvert = false; }
  }
  function picoState(b, want, real, now) {
    if (b.error) return 'fail';
    if (isNum(b.ts) && now - b.ts > PICO_SILENT_S) return 'silent';
    if (b.trial || (want && b.code !== want)) return 'busy';
    var i = real.indexOf(b.code);
    return i === 0 ? 'ok' : i === 1 ? 'one' : 'old';
  }
  /* The Burrows a bin should not be updated through right now: {name: why}. One that is being
     updated itself (it restarts in the middle of handing the bin its files), and one that has not
     reported for 3 minutes. */
  function burrowsBusy(rollout, edges, now) {
    var out = {};
    ((rollout && rollout.rollouts) || []).forEach(function (r) { if (r && !r.done_at && !r.error) out[r.edge] = 'being updated to ' + r.build; });
    (edges || []).forEach(function (x) { var seen = x.last_seen; if (x.edge && !out[x.edge] && isNum(seen) && now - seen > 180) out[x.edge] = 'not heard for ' + ago(seen).replace(/ ago$/, ''); });
    return out;
  }
  function picoHTML(j, rollout, edges) {
    if (!j) return '<h3>Update the Bins\' code</h3><div class="empty">not available (deploy the Surface and run schema.sql)</div>';
    var rel = j.releases || [], tg = {}, star = null;
    var tgAt = {}, starAt = null;        // when each was asked for: an update that is "on its way" for long is stuck
    (j.targets || []).forEach(function (t) { if (t.uid === '*') { star = t.version; starAt = t.set_at; } else { tg[t.uid] = t.version; tgAt[t.uid] = t.set_at; } });
    var latest = rel[0] ? rel[0].version : '';
    var remembered = ''; try { remembered = localStorage.getItem('pico.commit') || ''; } catch (e) {}
    var h = '<h3>Update the Bins\' code <small class="muted">over Wi-Fi, settings kept</small></h3>' +
      '<p class="muted">Paste a commit and Make release, then Update one bin and watch it here; when it runs the new version, Update every bin. ' +
      'A bin keeps its name, shows, messages, calibration, Wi-Fi and the settings in its main.py; one that does not start cleanly within 5 minutes puts its old code back.</p>' +
      '<div class="toolbar">commit <input id="pico-commit" class="mono" placeholder="e.g. 4df0cf4" value="' + esc(remembered) + '" style="width:12em"> ' +
      '<button type="button" class="btn sm" id="pico-release">Make release</button> ' +
      (latest ? 'release <select id="pico-version" class="mono">' + rel.map(function (r) { return '<option>' + esc(r.version) + '</option>'; }).join('') + '</select> ' +
        '<button type="button" class="btn sm" data-pico="*">Update every bin</button> ' +
        '<button type="button" class="btn sm" data-pico-many="sel">Update selected (<span class="pico-n">0</span>)</button> ' +
        '<button type="button" class="btn sm" data-pico-many="shown">Update shown (<span class="pico-n">0</span>)</button> ' +
        '<button type="button" class="btn sm ghost" id="pico-unsel" style="visibility:hidden">untick all</button>' +
        (star ? ' <button type="button" class="btn sm ghost" data-pico-stop="*">stop (every bin: ' + esc(star) + ')</button>' : '') : '') +
      ' <span id="pico-out" class="muted"></span></div>' +
      '';
    /* the releases made on purpose, newest first (a "baseline" is only what some board was found running) */
    /* ...and only those LIVE: running on some bin, past its trial. A release still on its way (or
       that no bin has taken yet) makes nobody "behind" until it is running somewhere. */
    var live = {}; (j.bins || []).forEach(function (b) { if (b.code && !b.trial && !b.error) live[b.code] = 1; });
    var real = rel.filter(function (r) { return r.created_by !== 'baseline' && live[r.version]; }).map(function (r) { return r.version; });
    var now = nowS(), rows = '', counts = {}, seenNow = {}, busy = burrowsBusy(rollout, edges, now);
    var relIdx = {}; rel.forEach(function (r, i) { relIdx[r.version] = i; });
    var vals = { teacher: {}, period: {}, group: {}, edge: {}, code: {}, want: {}, state: {} }, here = {};
    var tally = function (k, v) { vals[k][v] = (vals[k][v] || 0) + 1; };
    (j.bins || []).forEach(function (b) {
      // the newest instruction wins (as the Surface's targetFor): its own target only if set after every bin's
      var own = tg[b.uid] && (!star || (tgAt[b.uid] || 0) > (starAt || 0));
      var want = (own ? tg[b.uid] : star) || '';
      var ps = picoState(b, want, real, now), behind = real.indexOf(b.code), askedAt = own ? tgAt[b.uid] : starAt;
      counts[ps] = (counts[ps] || 0) + 1;
      var was = picoWas[b.uid]; seenNow[b.uid] = ps;
      var state = ps === 'fail' ? '<span class="bad">rolled back: ' + esc(b.error) + '</span>'
        : ps === 'silent' ? 'silent: last heard ' + esc(ago(b.ts)) + (want && b.code !== want ? ' <span class="muted">(asked for ' + esc(want) + ')</span>' : '')
        : b.trial ? 'trying it (confirms after a minute)'
        : ps === 'busy' ? (isNum(askedAt) && now - askedAt > 600
            ? '<span class="bad">on its way for ' + esc(ago(askedAt).replace(/ ago$/, '')) + ': stuck?</span> <span class="muted">see what this bin says below</span>' : 'on its way')
        : ps === 'ok' ? 'up to date'
        : ps === 'one' ? '1 release behind'
        : behind > 1 ? behind + ' releases behind' : 'older than every release';
      here[b.uid] = 1;
      var cl = { team: b.team || '', teacher: b.teacher || '', period: b.period != null ? String(b.period) : '', group: b.group != null ? String(b.group) : '' };   // its class (the Classes page)
      tally('teacher', cl.teacher); tally('period', cl.period); tally('group', cl.group);
      tally('edge', b.edge || ''); tally('code', b.code || ''); tally('want', want); tally('state', ps);
      var label = b.name || b.uid;
      rows += '<tr class="pico-' + ps + (was && was !== ps ? ' pico-flash' : '') + '"' + (was && was !== ps ? ' style="--from: var(--pico-' + was + '); --to: var(--pico-' + ps + ')"' : '') +
        ' data-state="' + ps + '" data-uid="' + esc(b.uid) + '" data-bin="' + esc(b.bin != null ? b.bin : '') + '" data-label="' + esc(label) + '" data-team="' + esc(cl.team) + '" data-teacher="' + esc(cl.teacher) + '" data-period="' + esc(cl.period) + '" data-group="' + esc(cl.group) + '" data-edge="' + esc(b.edge || '') +
        '" data-code="' + esc(b.code || '') + '" data-want="' + esc(want) + '" data-codeidx="' + (b.code in relIdx ? relIdx[b.code] : 999) + '" data-wantidx="' + (want in relIdx ? relIdx[want] : 999) + '">' +
        '<td class="picksel"><input type="checkbox" class="pico-pick" aria-label="tick ' + esc(label) + '"' + (picoSel[b.uid] ? ' checked' : '') + '></td>' +
        '<td>' + binLink(b.uid, esc(b.bin != null ? b.bin : '?')) + '</td><td>' + binLink(b.uid, esc(label)) + '</td>' +
        '<td>' + (cl.team ? esc(cl.team) : '<span class="muted">–</span>') + '</td><td>' + (cl.teacher ? esc(cl.teacher) : '<span class="muted">–</span>') + '</td>' +
        '<td>' + (cl.period ? esc(cl.period) : '<span class="muted">–</span>') + '</td><td>' + (cl.group ? esc(cl.group) : '<span class="muted">–</span>') + '</td>' +
        '<td' + (busy[b.edge] ? ' class="pico-hold" title="' + esc(b.edge + ' is ' + busy[b.edge] + ': wait before updating this bin') + '"' : '') + ' data-burrow="' + esc(b.edge || '') + '">' + (b.edge ? devLink(b.edge) : '–') +
        (busy[b.edge] ? ' <small>' + esc(busy[b.edge]) + '</small>' : '') + '</td><td class="mono">' + esc(b.code || '?') + '</td><td class="mono">' + esc(want) +
        '</td><td>' + state + '</td><td>' + (latest ? '<button type="button" class="btn sm" data-pico="' + esc(b.uid) + '"' + (busy[b.edge] ? ' data-hold="' + esc(b.edge + ' is ' + busy[b.edge]) + '"' : '') + '>Update</button>' : '') +
        (own ? ' <button type="button" class="btn sm ghost" data-pico-stop="' + esc(b.uid) + '">stop</button>' : '') + '</td></tr>';
    });
    picoWas = seenNow;
    Object.keys(picoSel).forEach(function (u) { if (!here[u]) delete picoSel[u]; });      // a bin no longer listed is not ticked
    if (picoFilter && !picoInvert && !counts[picoFilter]) picoFilter = '';        // nothing left in that state: show all again
    // a heading sorts by its column; under it, that column's filter (a list of what is there, with how many)
    var sortTh = function (k, t) { return '<th aria-sort="none"><button type="button" class="sortbtn" data-sort="' + k + '" title="Sort by ' + t + '; again: the other way">' + t + '<span class="sortmark" aria-hidden="true">▲</span></button></th>'; };
    var nameOf = function (k, v) { return k === 'state' ? PICO_STATES[v] : v === '' ? '(none)' : v; };
    var pick = function (k, t) {
      var cur = picoCols[k], keys = Object.keys(vals[k]);
      if (cur && keys.indexOf(cur === '(none)' ? '' : cur) < 0) keys.push(cur === '(none)' ? '' : cur);     // chosen, now on no bin: kept, with 0
      keys.sort(function (a, b) { return k === 'state' ? PICO_ORDER.indexOf(a) - PICO_ORDER.indexOf(b) : k === 'edge' || k === 'teacher' ? (a < b ? -1 : 1)
        : k === 'period' || k === 'group' ? (a === '' ? 1e9 : +a) - (b === '' ? 1e9 : +b)
        : ((a in relIdx ? relIdx[a] : 999) - (b in relIdx ? relIdx[b] : 999)) || (a < b ? -1 : 1); });
      return '<th><select class="pico-f" data-col="' + k + '"' + (k === 'period' || k === 'group' ? ' style="width:5em"' : '') + ' aria-label="show only bins whose ' + t + ' is"><option value="">all</option>' + keys.map(function (v) {
        var val = v === '' ? '(none)' : v;
        return '<option value="' + esc(val) + '"' + (cur === val ? ' selected' : '') + '>' + esc(nameOf(k, v)) + ' (' + (vals[k][v] || 0) + ')</option>'; }).join('') + '</select></th>';
    };
    var thead = '<thead><tr><th></th>' + sortTh('bin', 'bin') + sortTh('name', 'name') + sortTh('team', 'team') + sortTh('teacher', 'teacher') + sortTh('period', 'period') + sortTh('group', 'group') + sortTh('edge', 'Burrow') + sortTh('code', 'running') + sortTh('want', 'asked for') + sortTh('state', 'state') + '<th></th></tr>' +
      '<tr class="picofilters"><th><input type="checkbox" id="pico-all" aria-label="tick every bin shown"></th>' +
      '<th><input type="text" class="pico-f" id="pico-f-bin" data-col="bin" placeholder="30-34, 41" value="' + esc(picoCols.bin) + '" autocomplete="off" aria-label="show only these bin numbers"></th>' +
      '<th><input type="text" class="pico-f" id="pico-f-name" data-col="name" placeholder="any part" value="' + esc(picoCols.name) + '" autocomplete="off" aria-label="show only names with"></th>' +
      '<th><input type="text" class="pico-f" id="pico-f-team" data-col="team" placeholder="any part" value="' + esc(picoCols.team) + '" autocomplete="off" aria-label="show only teams with"></th>' +
      pick('teacher', 'teacher') + pick('period', 'period') + pick('group', 'group number') +
      pick('edge', 'Burrow') + pick('code', 'running release') + pick('want', 'asked-for release') + pick('state', 'state') +
      '<th><button type="button" class="btn sm ghost" id="pico-clear" style="visibility:hidden">clear filters</button></th></tr></thead>';
    var total = (j.bins || []).length;
    h += '<div class="picolegend" aria-label="what the row colours mean; click one to show only those bins">' + ['fail', 'silent', 'busy', 'old', 'one', 'ok'].map(function (k) {
      return '<button type="button" class="chip pico-' + k + '" data-pstate="' + k + '" aria-pressed="false">' +
        '<span class="notmark" hidden>all but </span><b>' + (counts[k] || 0) + '</b> ' + PICO_STATES[k] + '</button>'; }).join('') +
      '<button type="button" class="chip" data-pstate="" aria-pressed="false" title="Show every bin"><b>' + total + '</b> all</button></div>' +
      '<div class="tablewrap"><table class="picotable">' + thead + '<tbody>';
    var held = Object.keys(busy).filter(function (k) { return (j.bins || []).some(function (b) { return b.edge === k; }); });   // a Burrow that is down with no bin on it: nothing to wait for
    if (held.length) h = h.replace('<div class="picolegend"', '<div class="notice" id="pico-hold">Wait before updating bins on ' +
      held.map(function (k) { return '<b>' + esc(k) + '</b> (' + esc(busy[k]) + ')'; }).join(', ') + ': their Burrow cell is marked.</div><div class="picolegend"');
    return h + rows + '</tbody></table></div>';
  }
  /* what the boards themselves logged (their Burrow passes it on): joins, pushes that failed, every
     step of a code update. Newest first; the box keeps only the lines that mention what is typed. */
  var binLogFilter = '';
  function binLogHTML(events) {
    var q = binLogFilter.trim().toLowerCase();
    var rows = events.filter(function (e) { return !q || String(e.text || '').toLowerCase().indexOf(q) >= 0; });
    return '<h3>What the bins say <small class="muted">their own logs, newest first (' + rows.length + (q ? ' of ' + events.length : '') + ')</small></h3>' +
      '<div class="toolbar"><label class="sr-only" for="binlog-q">filter</label><input type="text" id="binlog-q" placeholder="filter: Bin 67, code:, push…" value="' + esc(binLogFilter) + '" autocomplete="off"></div>' +
      (rows.length ? '<ul class="events binlog">' + rows.map(function (e) {
        return '<li><span class="t" title="' + esc(dateTime(e.ts)) + '">' + esc(clock(e.ts)) + '</span> <span class="muted">' + devLink(e.edge) + '</span> <span class="mono">' + binLink(evUid(e), esc(e.text || '')) + '</span></li>';
      }).join('') + '</ul>' : '<div class="empty">' + (events.length ? 'no line mentions that' : 'nothing yet: a bin sends its log once it runs picolab 0.2.7 and its Burrow is up to date') + '</div>');
  }
  var LEVEL_ICON = { alert: '🔴', warn: '🟠', info: '·' };
  /* a Burrow's name that goes to its card on Devices (on Devices: a jump on the page), a bin's to its page */
  function devLink(name) { return name ? '<a class="devlink" href="' + (location.pathname === '/admin/edges' ? '' : '/admin/edges') + '#dev-' + esc(name) + '">' + esc(name) + '</a>' : ''; }
  function binLink(uid, text) { return uid ? '<a href="/bin/' + encodeURIComponent(uid) + '">' + text + '</a>' : text; }
  function evUid(e) { var d = e && e.data; return d && typeof d === 'object' && typeof d.uid === 'string' ? d.uid : null; }
  function eventsHTML(events, title) {
    if (!events || !events.length) return '<h3>' + esc(title || 'Recent events') + '</h3><div class="empty">nothing has happened yet</div>';
    return '<h3>' + esc(title || 'Recent events') + ' <small class="muted">(' + events.length + ')</small></h3><ul class="events">' + events.map(function (e) {
      return '<li class="' + esc(e.level || 'info') + '"><span class="t" title="' + esc(dateTime(e.ts)) + '">' + esc(clock(e.ts)) + '</span> <span class="muted">' + esc(ago(e.ts)) + '</span> ' +
        '<b>' + (S.local ? esc(e.edge || '') : devLink(e.edge)) + '</b> <span class="kind">' + esc(e.kind || '') + '</span> ' + (LEVEL_ICON[e.level] || '') + ' ' + binLink(evUid(e), esc(e.text || '')) + '</li>';
    }).join('') + '</ul>';
  }
  function alertsHTML(a) {
    if (!a) return '';
    var open = a.open || [];
    var html = '<h3>Alerts' + (open.length ? ' <span class="bad">' + open.length + ' open</span>' : ' <small class="good">none open</small>') +
      ' <small class="muted">· notifier ' + esc(a.notifier || '?') + '</small>' +
      (S.me && S.me.role === 'admin' ? ' <button type="button" id="alert-test">send a test alert to the phone</button> <span id="alert-test-out" class="muted"></span>' : '') + '</h3>';
    if (open.length) html += '<ul class="events">' + open.map(function (x) {
      return '<li class="alert">🔴 <b>' + (x.edge ? devLink(x.edge) : esc(x.key)) + '</b> ' + esc(x.text) + ' <span class="muted">since ' + esc(clock(x.opened_at)) + ' (' + esc(ago(x.opened_at)) + ')' + (x.notify_error ? ' · not delivered: ' + esc(x.notify_error) : '') + '</span></li>';
    }).join('') + '</ul>';
    var standing = a.standing || [];
    if (standing.length) html += '<details><summary class="muted">how things have been for over 3 days (' + standing.length + '): no more reminders, each clears itself when it is fixed</summary><ul class="events">' + standing.map(function (x) {
      return '<li><b>' + (x.edge ? devLink(x.edge) : esc(x.key)) + '</b> ' + esc(x.text) + ' <span class="muted">since ' + esc(clock(x.opened_at)) + ' (' + esc(ago(x.opened_at)) + ')</span></li>';
    }).join('') + '</ul></details>';
    var closed = (a.closed || []).slice(0, 8);
    if (closed.length) html += '<details><summary class="muted">recently cleared (' + closed.length + ')</summary><ul class="events">' + closed.map(function (x) {
      return '<li>✅ <b>' + (x.edge ? devLink(x.edge) : esc(x.key)) + '</b> ' + esc(x.text) + ' <span class="muted">' + esc(clock(x.opened_at)) + ' → ' + esc(clock(x.closed_at)) + '</span></li>';
    }).join('') + '</ul></details>';
    return html;
  }
  function devicesHTML(list) {
    if (!list.length) return '<div class="empty">no Burrows have reported yet</div>';
    var peerNet = {};          // name -> its Opal's link (upstream network, signal), for the other cards' rows
    list.forEach(function (x) { if (x.status && x.status.tunnel) peerNet[x.name] = x.status.tunnel; });
    return '<p class="muted">Each Burrow reports this with every snapshot (about once a minute): its Opal through the watchdog, and every 15 minutes measured throughput: iperf3 to the other Burrows, and a timed download, upload and latency sample to the internet (speed.cloudflare.com). Signal is what the radio says; throughput is what the link actually carried.</p>' +
      '<div class="cards devices">' + list.map(function (x) { return deviceCard(x.name, x.status, x.meta, peerNet); }).join('') + '</div>';
  }
  function isTime(k, v) { return isNum(v) && v > 1e9 && /(^|_)(ts|at|seen|time|created|t0|t1|last_ok|expires)$/.test(k); }
  function fmtCell(k, v) {
    if (v == null) return '<span class="muted">–</span>';
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    if (isTime(k, v)) return esc(dateTime(v)) + ' <span class="muted">(' + ago(v) + ')</span>';
    if (typeof v === 'object') return '<span class="mono">' + esc(JSON.stringify(v)) + '</span>';
    return esc(v);
  }
  function table(rows, opts) {
    opts = opts || {};
    if (!Array.isArray(rows)) { if (rows && typeof rows === 'object') rows = Object.keys(rows).map(function (k) { return Object.assign({ key: k }, typeof rows[k] === 'object' ? rows[k] : { value: rows[k] }); }); else rows = []; }
    if (!rows.length) return '<div class="empty">nothing here yet</div>';
    var cols = opts.cols || [];
    rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0 && !(opts.hide && opts.hide.indexOf(k) >= 0)) cols.push(k); }); });
    return '<div class="tablewrap"><table><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c.replace(/_/g, ' ')) + '</th>'; }).join('') + (opts.actions ? '<th></th>' : '') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td class="' + (isNum(r[c]) && !isTime(c, r[c]) ? 'num' : '') + '">' + fmtCell(c, r[c]) + '</td>'; }).join('') + (opts.actions ? '<td>' + opts.actions(r) + '</td>' : '') + '</tr>'; }).join('') +
      '</tbody></table></div>';
  }
  function kv(obj) {
    if (!obj || typeof obj !== 'object') return '<div class="empty">nothing here yet</div>';
    return '<dl class="kv">' + Object.keys(obj).map(function (k) { return '<dt>' + esc(k.replace(/_/g, ' ')) + '</dt><dd>' + fmtCell(k, obj[k]) + '</dd>'; }).join('') + '</dl>';
  }

  function viewAdmin(main, r) {
    var role = S.me && S.me.role, isAdmin = role === 'admin';
    if (S.local) {
      // a Burrow has no teams or sessions, but it can show itself as a device
      var box = el('div'); main.appendChild(box);
      var t = setInterval(load, 60000);
      function load() {
        Promise.all([api('/api/status'), api('/api/events').catch(function () { return null; }), api('/api/now').catch(function () { return null; })]).then(function (r) {
          var s = r[0], ev = (r[1] && r[1].events) || s.recent_events || [];
          var nowBins = (r[2] && (r[2].bins || r[2])) || {};
          var bins = Object.keys(nowBins).filter(function (u) { return nowBins[u] && typeof nowBins[u] === 'object' && 'd' in nowBins[u]; }).map(function (u) {
            var e = nowBins[u], d = e.d || {}, b = d.bin || {};
            return { uid: u, name: e.name || d.name, team: e.team != null ? e.team : b.team, period: e.period != null ? e.period : b.period, bin: e.bin != null ? e.bin : b.bin,
              ts: e.ts, clk: e.clk, src: e.src, ip: d.ip, via: e.edge && e.edge !== s.edge ? e.edge : null, buffered: d.buffered };
          });
          box.innerHTML = devicesHTML([{ name: s.edge, status: s, meta: { room: s.room, last_seen: s.ts, bins: bins } }]) +
            '<div class="card">' + eventsHTML(ev.slice().reverse(), 'This Burrow\'s recent events') + '</div>' +
            '<p class="muted">This is the Burrow\'s own view. The Surface\'s Devices page shows every room side by side, with alerts.</p>';
        }).catch(function (e) { box.innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; });
      }
      load();
      return { destroy: function () { clearInterval(t); } };
    }
    if (!(role === 'teacher' || isAdmin)) {
      main.appendChild(el('div', 'card empty', 'This page is for teachers.'));
      return { destroy: function () { } };
    }
    var tab = r.tab, timers = [];
    var tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.innerHTML = TABS.filter(function (t) { return t[0] !== 'teams' && t[0] !== 'castings' || isAdmin; })
      .map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('');
    main.appendChild(tabs);
    Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { b.onclick = function () { navigate('/admin/' + b.dataset.tab); }; });
    var body = el('div', 'card'); main.appendChild(body);
    function fail(e) { body.innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; }
    /* Admin tabs refresh like the wall does: never while the browser tab is hidden (one fresh load
       when it is shown again), and out of school hours, untouched for 3 min, at most every 2 min.
       Devices tabs left open in the background read ~2.4 M D1 rows a day in Dec 2026. */
    var unhooks = [];
    function every(ms, fn) {
      var last = Date.now(), missed = false;
      fn();
      timers.push(setInterval(function () {
        if (document.hidden) { missed = true; return; }
        var idle = Date.now() - lastTouch >= ACTIVE_MS && !schoolHours();
        if (idle && Date.now() - last < Math.max(ms, POLL_QUIET_MS) - 100) return;
        last = Date.now(); missed = false; fn();
      }, ms));
      var shown = function () { if (!document.hidden && missed) { missed = false; last = Date.now(); fn(); } };
      document.addEventListener('visibilitychange', shown);
      unhooks.push(function () { document.removeEventListener('visibilitychange', shown); });
    }

    /* The Devices tab redraws itself in place, every minute and after each action: the page stays
       where it was scrolled to (an action used to rebuild the whole view and jump to the top). */
    /* a link to #dev-<name>: once the cards are drawn, scroll to that one and flash it (once per link) */
    var landed = null;
    function landOnCard() {
      var h = location.hash; if (!/^#dev-/.test(h) || h === landed) return;
      var c = document.getElementById(decodeURIComponent(h.slice(1))); if (!c) return;
      landed = h; c.scrollIntoView({ block: 'start', behavior: 'smooth' });
      c.classList.remove('landed'); void c.offsetWidth; c.classList.add('landed');
    }
    window.onhashchange = function () { landed = null; landOnCard(); };        // one handler, whichever view set it last
    function refreshEdges() {
      Promise.all([api('/api/admin/edges'), api('/api/admin/alerts').catch(function () { return null; }), api('/api/admin/events?limit=60&not=bin.log').catch(function () { return null; }), api('/api/admin/rollout').catch(function () { return null; }), isAdmin ? api('/api/admin/pico').catch(function () { return null; }) : null, api('/api/admin/events?limit=300&kind=bin.log').catch(function () { return null; })]).then(function (r) {
        var scrollY0 = window.scrollY;
        // a box being typed in keeps its focus and caret through the redraw (a filter, every 60 s)
        var focusId = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : '', caret = null;
        try { caret = focusId ? document.activeElement.selectionStart : null; } catch (x) { }
        var j = r[0], rows = Array.isArray(j) ? j : (j && (j.edges || j.rows)) || [];
        body.className = 'devices-wrap';
        body.innerHTML = '<div class="card">' + alertsHTML(r[1]) + '</div>' +
          '<h3>Devices <small class="muted">(refreshes every 60 s)</small></h3>' +
          devicesHTML(rows.map(function (x) { return { name: x.edge, status: x.status || {}, meta: { room: x.room, last_seen: x.last_seen, bins: x.bins, enrolled: x.enrolled } }; })) +
          (isAdmin ? '<div class="card" id="rollout">' + rolloutHTML(r[3], rows) + '</div>' : '') +
          (isAdmin ? '<div class="card" id="pico">' + picoHTML(r[4], r[3], rows) + '</div>' : '') +
          '<div class="card" id="binlog">' + binLogHTML((r[5] && r[5].events) || []) + '</div>' +
          '<div class="card">' + eventsHTML((r[2] && r[2].events) || [], 'Recent events, all rooms') + '</div>';
        var blq = body.querySelector('#binlog-q'), blEvents = (r[5] && r[5].events) || [];
        if (blq) blq.oninput = function () {
          binLogFilter = this.value; var at = this.selectionStart;
          body.querySelector('#binlog').innerHTML = binLogHTML(blEvents);
          var again = body.querySelector('#binlog-q'); again.oninput = blq.oninput; again.focus(); try { again.setSelectionRange(at, at); } catch (x) { }
        };
        var rb = body.querySelectorAll('#rollout button[data-edge]');
        for (var i = 0; i < rb.length; i++) rb[i].onclick = function (ev) {
          var edge = ev.target.getAttribute('data-edge'), act = ev.target.getAttribute('data-act');
          var build = (body.querySelector('#rollout-build') || {}).value || '';
          try { localStorage.setItem('rollout.build', build.trim()); } catch (e) {}
          if (act === 'cancel') { api('/api/admin/rollout/cancel', { method: 'POST', body: { edge: edge } }).then(refreshEdges).catch(fail); return; }
          if (!/^[0-9a-f]{7,40}$/.test(build.trim())) { tell('Type the commit to move to in the box first (7 or more characters, from git log).', { title: 'Which commit?' }); return; }
          var btn = ev.target;
          ask(edge + ' moves to ' + build.trim() + '.\n\nIt downloads the code, checks it, installs it and restarts: about two minutes, and its bins wait meanwhile.', { title: 'Update ' + edge + '?', ok: 'Update ' + edge }).then(function (yes) {
            if (!yes) return;
            btn.disabled = true;
            api('/api/admin/rollout', { method: 'POST', body: { edge: edge, build: build.trim() } }).then(refreshEdges).catch(function (e) { tell(e.message, { title: 'That did not work', warn: true }); btn.disabled = false; });
          });
        };
        var pout = function (t, cls) { var o = body.querySelector('#pico-out'); if (o) o.innerHTML = '<span class="' + (cls || 'muted') + '">' + esc(t) + '</span>'; };
        var prel = body.querySelector('#pico-release');
        if (prel) prel.onclick = function () {
          var c = ((body.querySelector('#pico-commit') || {}).value || '').trim();
          if (!/^[0-9a-f]{7,40}$/.test(c)) { tell('Type the commit in the box first (7 or more characters, from git log).', { title: 'Which commit?' }); return; }
          try { localStorage.setItem('pico.commit', c); } catch (e) {}
          prel.disabled = true; pout('fetching ' + c + ' from GitHub…');
          api('/api/admin/pico/release', { method: 'POST', body: { commit: c } }).then(refreshEdges).catch(function (e) { pout(e.message, 'bad'); prel.disabled = false; });
        };
        picoApplySort(body); picoApplyFilter(body);
        Array.prototype.forEach.call(body.querySelectorAll('#pico [data-sort]'), function (b) {
          b.onclick = function () { var k = b.getAttribute('data-sort'); picoSort = { k: k, dir: picoSort.k === k ? -picoSort.dir : 1 }; picoApplySort(body); };
        });
        Array.prototype.forEach.call(body.querySelectorAll('#pico .pico-f'), function (f) {
          f[f.tagName === 'SELECT' ? 'onchange' : 'oninput'] = function () { picoCols[f.getAttribute('data-col')] = f.value; picoApplyFilter(body); };
        });
        var pclear = body.querySelector('#pico-clear');
        if (pclear) pclear.onclick = function () {
          Object.keys(picoCols).forEach(function (k) { picoCols[k] = ''; });
          Array.prototype.forEach.call(body.querySelectorAll('#pico .pico-f'), function (f) { f.value = ''; });
          picoApplyFilter(body);
        };
        Array.prototype.forEach.call(body.querySelectorAll('#pico .pico-pick'), function (c) {
          c.onchange = function () { var u = c.closest('tr').dataset.uid; if (c.checked) picoSel[u] = 1; else delete picoSel[u]; picoCount(body); };
        });
        var pall = body.querySelector('#pico-all');
        if (pall) pall.onchange = function () {
          // ticks every bin shown; when they all are already, unticks them (the hidden ones keep theirs)
          var on = pall.checked;
          Array.prototype.forEach.call(body.querySelectorAll('#pico .picotable tbody tr'), function (tr) {
            if (tr.hidden) return;
            if (on) picoSel[tr.dataset.uid] = 1; else delete picoSel[tr.dataset.uid];
            tr.querySelector('.pico-pick').checked = on;
          });
          picoCount(body);
        };
        var punsel = body.querySelector('#pico-unsel');
        if (punsel) punsel.onclick = function () {
          picoSel = {}; Array.prototype.forEach.call(body.querySelectorAll('#pico .pico-pick'), function (c) { c.checked = false; }); picoCount(body);
        };
        Array.prototype.forEach.call(body.querySelectorAll('#pico [data-pico-many]'), function (b) {
          b.onclick = function () {
            var kind = b.getAttribute('data-pico-many'), v = (body.querySelector('#pico-version') || {}).value;
            var trs = Array.prototype.filter.call(body.querySelectorAll('#pico .picotable tbody tr'), function (tr) { return kind === 'sel' ? picoSel[tr.dataset.uid] : !tr.hidden; });
            if (!trs.length) return;
            var uids = trs.map(function (tr) { return tr.dataset.uid; });
            var names = trs.map(function (tr) { return tr.dataset.bin !== '' ? 'Bin ' + tr.dataset.bin : tr.dataset.label; });
            var held = {}; trs.forEach(function (tr) { var c = tr.querySelector('td.pico-hold'); if (c) held[tr.dataset.edge] = 1; });
            var heldList = Object.keys(held);
            var what = (kind === 'sel' ? 'The ' + uids.length + ' ticked bin' : 'The ' + uids.length + ' bin') + (uids.length === 1 ? '' : 's') + (kind === 'sel' ? '' : ' shown');
            ask((heldList.length ? 'Some are on ' + heldList.join(' and ') + (heldList.length > 1 ? ', which are' : ', which is') + ' busy or not heard: a bin updated through a Burrow that restarts can fail half way and roll back.\n\n' : '') +
              what + ' (' + names.join(', ') + ') get ' + v + ' on their next push (a few minutes). Their names, shows, messages and settings stay.',
              { warn: !!heldList.length, title: heldList.length ? 'Wait: not the best moment' : 'Update ' + uids.length + ' bin' + (uids.length === 1 ? '' : 's') + '?',
                ok: heldList.length ? 'Update anyway' : 'Update ' + uids.length, cancel: heldList.length ? 'I will wait' : 'Not now' }).then(function (yes) {
              if (!yes) return;
              b.disabled = true;
              api('/api/admin/pico/target', { method: 'POST', body: { uids: uids, version: v } }).then(function () {
                if (kind === 'sel') picoSel = {};
                refreshEdges();
              }).catch(function (e) { pout(e.message, 'bad'); b.disabled = false; });
            });
          };
        });
        if (focusId) {
          var back = document.getElementById(focusId);
          if (back && body.contains(back)) { back.focus(); try { if (caret != null) back.setSelectionRange(caret, caret); } catch (x) { } }
        }
        Array.prototype.forEach.call(body.querySelectorAll('#pico .picolegend [data-pstate]'), function (c) {
          c.onclick = function () { picoChipClick(c.getAttribute('data-pstate')); picoApplyFilter(body); };
        });
        Array.prototype.forEach.call(body.querySelectorAll('#pico [data-pico]'), function (b) {
          b.onclick = function () {
            var uid = b.getAttribute('data-pico'), v = (body.querySelector('#pico-version') || {}).value;
            var hold = uid === '*' ? ((body.querySelector('#pico-hold') || {}).textContent || '') : (b.getAttribute('data-hold') || '');
            var who = uid === '*' ? 'Every bin' : ((b.closest('tr') && b.closest('tr').dataset.label) || 'This bin');
            ask((hold ? (uid === '*' ? hold : hold + '.') + ' A bin updated through a Burrow that restarts can fail half way and roll back.\n\n' : '') +
              who + ' gets ' + v + ' on its next push (a few minutes). Its name, shows, messages and settings stay.',
              { warn: !!hold, title: hold ? 'Wait: not the best moment' : (uid === '*' ? 'Update every bin?' : 'Update ' + who + '?'), ok: hold ? 'Update anyway' : 'Update', cancel: hold ? 'I will wait' : 'Not now' }).then(function (yes) {
              if (yes) api('/api/admin/pico/target', { method: 'POST', body: { uid: uid, version: v } }).then(refreshEdges).catch(function (e) { pout(e.message, 'bad'); });
            });
          };
        });
        Array.prototype.forEach.call(body.querySelectorAll('#pico [data-pico-stop]'), function (b) {
          b.onclick = function () { api('/api/admin/pico/target', { method: 'POST', body: { uid: b.getAttribute('data-pico-stop'), version: null } }).then(refreshEdges).catch(function (e) { pout(e.message, 'bad'); }); };
        });
        var tb = body.querySelector('#alert-test');
        if (tb) tb.onclick = function () {
          var out = body.querySelector('#alert-test-out'); out.textContent = 'sending…'; tb.disabled = true;
          api('/api/admin/alerts/test', { method: 'POST', body: {} }).then(function (j) {
            out.innerHTML = (j.ok ? '<span class="good">delivered</span>' : '<span class="bad">not delivered: ' + esc(j.error || '?') + '</span>') + ' → ' + esc(j.target || 'no ALERT_URL');
          }).catch(function (e) { out.innerHTML = '<span class="bad">' + esc(e.message || String(e)) + '</span>'; }).then(function () { tb.disabled = false; });
        };
        if (Math.abs(window.scrollY - scrollY0) > 2) window.scrollTo(0, scrollY0);       // the redraw must not move the page
        landOnCard();
      }).catch(fail);
    }
    if (tab === 'edges') every(60000, refreshEdges);

    else if (tab === 'sessions') every(30000, function () {
      api('/api/admin/sessions').then(function (j) {
        var rows = Array.isArray(j) ? j : (j && (j.sessions || j.rows)) || [];
        body.innerHTML = '<h3>Signed in during the last 10 minutes <small class="muted">(refreshes every 30 s · ' + rows.length + ')</small></h3>' +
          table(rows.map(function (s) { return { first_name: s.first_name, team: s.team_name || (s.team && s.team.name) || s.team, period: s.period || (s.team && s.team.period), role: s.role, last_seen: s.last_seen, since: s.created }; }));
      }).catch(fail);
    });

    else if (tab === 'visits') api('/api/admin/visits').then(function (j) {
      var counts = (j && (j.counts || j.per_team)) || [], recent = (j && (j.recent || j.visits)) || (Array.isArray(j) ? j : []);
      if (!Array.isArray(counts)) counts = Object.keys(counts).map(function (k) { return { team: k, visits: counts[k] }; });
      body.innerHTML = '<h3>Views per team</h3>' + table(counts) + '<h3 style="margin-top:18px">Recent page views</h3>' + table(recent, { hide: ['ip_hash', 'ip'] });
    }).catch(fail);

    else if (tab === 'teams') teamsTab(body);

    else if (tab === 'password') passwordTab(body);
    else if (tab === 'cal') calTab(body, every);
    else if (tab === 'classes') classesTab(body, every);

    else if (tab === 'castings') {
      var today = new Date(), day = today.getFullYear() + '-' + pad2(today.getMonth() + 1) + '-' + pad2(today.getDate());
      body.innerHTML = '<div class="toolbar"><label for="croom">room</label><select id="croom"><option value="">all</option><option>1</option><option>2</option><option>3</option></select>' +
        '<label for="cday">day</label><input type="date" id="cday" value="' + day + '"><button class="btn sm" id="cgo" type="button">List</button></div><div id="clist"></div>';
      function listCastings() {
        var room = $('#croom', body).value, d = $('#cday', body).value;
        $('#clist', body).innerHTML = '<div class="empty">loading…</div>';
        api('/api/admin/castings?room=' + encodeURIComponent(room) + '&day=' + encodeURIComponent(d)).then(function (j) {
          var rows = Array.isArray(j) ? j : (j && (j.castings || j.rows)) || [];
          $('#clist', body).innerHTML = table(rows, { cols: ['id', 'room', 'rows', 'size', 't0', 't1', 'verified_at'], actions: function (c) {
            return c.id ? '<a class="btn sm" href="/api/admin/castings/' + encodeURIComponent(c.id) + '" download="' + esc(c.id) + '.jsonl.gz">download</a>' : '';
          } });
        }).catch(function (e) { $('#clist', body).innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; });
      }
      $('#cgo', body).onclick = listCastings; listCastings();
    }

    else if (tab === 'stats') Promise.all([api('/api/admin/stats'), api('/api/admin/dbcost?days=3').catch(function () { return null; }), api('/api/admin/pages?days=7').catch(function () { return null; })]).then(function (r) {
      var j = r[0], c = r[1], n = function (x) { return Number(x || 0).toLocaleString(); };
      /* what the database costs, by kind of request: the website counts the rows each one reads and writes */
      var cost = '<h3>What the database costs <small class="muted">(rows, by kind of request; UTC days; a few minutes behind)</small></h3>';
      if (!c || !c.days || !c.days.length) cost += '<div class="empty">' + esc((c && c.note) || 'nothing counted yet') + '</div>';
      else cost += c.days.map(function (d) {
        return '<h4>' + esc(d.day) + ': ' + n(d.rows_read) + ' rows read, ' + n(d.rows_written) + ' written, ' + n(d.requests) + ' requests</h4>' +
          '<div class="tablewrap"><table><thead><tr><th>request</th><th>how many</th><th>rows read</th><th>rows written</th><th>read each</th><th>written each</th></tr></thead><tbody>' +
          d.routes.map(function (x) { return '<tr><td class="mono">' + esc(x.route) + '</td><td>' + n(x.n) + '</td><td>' + n(x.rows_read) + '</td><td>' + n(x.rows_written) + '</td><td>' +
            (x.n ? (x.rows_read / x.n).toFixed(1) : '–') + '</td><td>' + (x.n ? (x.rows_written / x.n).toFixed(1) : '–') + '</td></tr>'; }).join('') + '</tbody></table></div>';
      }).join('');
      /* which pages are popular (counted by page and paper, never by person) */
      var pg = r[2], pages = '<h3>Popular pages <small class="muted">(the last 7 days; a newspaper is counted by its class)</small></h3>';
      if (!pg || !pg.pages || !pg.pages.length) pages += '<div class="empty">' + esc((pg && pg.note) || 'nothing counted yet') + '</div>';
      else pages += '<div class="tablewrap"><table><thead><tr><th>page</th><th>which</th><th>views</th></tr></thead><tbody>' + pg.pages.slice(0, 40).map(function (x) {
        var link = /^\/(news|admin|about|feed|bluetooth|)/.test(x.path) && x.path.indexOf('*') < 0 ? '<a href="' + esc(x.path === '/news' && x.key && x.key !== 'world' ? '/news/c/' + encodeURIComponent(x.key) : x.path === '/news' && x.key === 'world' ? '/news/world' : x.path) + '">' + esc(x.path) + '</a>' : esc(x.path);
        return '<tr><td class="mono">' + link + '</td><td>' + esc(x.key || '') + '</td><td>' + n(x.n) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      body.innerHTML = '<h3>Cloud stats</h3>' + kv(j) + pages + cost;
    }).catch(fail);

    else body.innerHTML = '<div class="empty">unknown tab</div>';

    return { destroy: function () { timers.forEach(clearInterval); unhooks.forEach(function (f) { f(); }); } };
  }

  /* ---- Calibrate: the teacher switches calibrate mode on for chosen bins; each bin takes its
     points by itself (lib/calmode.py) and reports back. Settings on top (the numbers every bin
     uses), then the mode, then one row per bin with what it measured; a value far from the
     other bins' is marked, so a sensor that starts out odd stands out. */
  var CAL_FIELDS = [['dist_long_mm', 'Empty bin: lid to floor, mm'], ['dist_short_mm', 'Short target: lid to target, mm'],
    ['ice_c', 'Ice water is really, °C'], ['moist_dry_min_v', 'Moisture: dry in air is at least, V'],
    ['moist_wet_max_v', 'Moisture: in water is at most, V'], ['minutes', 'Mode switches off after, minutes']];
  var CAL_PARTS = [['dist', 'distance'], ['temp', 'soil temperature (ice water)'], ['moist', 'moisture (dry air / water)']];
  function calMedian(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; }
  /* what one bin's cal.json says, as numbers that compare across bins */
  function calFacts(c, cfg) {
    var f = { probes: [] }, d = (c && c.data) || {};
    var dist = d.distance;
    if (dist && dist.scale) {       // how far off the raw sensor reads at each distance
      f.empty = (cfg.dist_long_mm - dist.offset) / dist.scale - cfg.dist_long_mm;
      if (Math.abs(dist.scale - 1) > 1e-6) f.short = (cfg.dist_short_mm - dist.offset) / dist.scale - cfg.dist_short_mm;
    }
    ['moist1', 'moist2'].forEach(function (id) {
      var m = d[id]; if (m && m.scale) f[id] = { dry: -m.offset / m.scale, wet: (100 - m.offset) / m.scale };
    });
    Object.keys(d).forEach(function (k) { if (/^[0-9a-f]{16}$/.test(k)) f.probes.push(d[k].offset); });
    return f;
  }
  function calTab(body, every) {
    var chosen = {}, last = null, busy = false, tickN = 0;
    var want = new URLSearchParams(location.search).get('bin');      // /admin/cal?bin=<uid>: from a bin's own page
    function binLabel(b) { return (b.bin != null ? 'Bin ' + b.bin + ' · ' : '') + (b.team || b.name || b.uid); }
    /* One bin at a time: the same mode, switched on for a single bin, shown as that bin's list of
       steps. "Next bin" starts a new run for the bin after it in the table. */
    function oneSteps(j, b) {
      var m = j.mode, cfg = m.cfg, c = b && b.cal, inRun = !!c && c.session === m.session;
      var pts = (inRun && c.pts) || {}, notes = (inRun && c.notes) || {}, rows = [];
      function row(done, what, said) { rows.push('<li class="' + (done ? 'done' : said && said.bad ? 'bad' : '') + '"><b>' + what + '</b><span>' + (done || (said && said.text) || 'waiting for a steady reading') + '</span></li>'); }
      function refused(k) { return notes[k] ? { bad: true, text: 'refused: ' + esc(notes[k]) } : null; }
      if (cfg.do.indexOf('dist') >= 0) {
        row('dist_long' in pts ? 'taken: the sensor read ' + esc(pts.dist_long) + ' mm for ' + cfg.dist_long_mm + ' mm' : '', 'Empty bin, lid on', refused('dist_long'));
        row('dist_short' in pts ? 'taken: the sensor read ' + esc(pts.dist_short) + ' mm for ' + cfg.dist_short_mm + ' mm' : '', 'Short target in (' + cfg.dist_short_mm + ' mm from the lid), lid on',
          refused('dist_short') || (m.mode === 'base' ? { text: 'dist_long' in pts ? 'put the target in, then press the button below' : 'after the empty bin' } : null));
      }
      if (cfg.do.indexOf('temp') >= 0) {
        var ice = Object.keys(pts).filter(function (k) { return k.indexOf('t:') === 0; });
        row(ice.length ? 'taken: ' + ice.map(function (k) { return 'probe …' + esc(k.slice(-4)) + ' read ' + esc(pts[k]) + ' °C'; }).join(', ') : '', 'Soil thermometer in the ice water', { text: 'waiting: steady and near freezing for 20 s' });
      }
      if (cfg.do.indexOf('moist') >= 0) [['_dry', 'Moisture probe dry, in air'], ['_wet', 'Moisture probe in water, up to the line']].forEach(function (x) {
        var ks = Object.keys(pts).filter(function (k) { return k.slice(-4) === x[0]; }), nk = Object.keys(notes).filter(function (k) { return k.slice(-4) === x[0]; })[0];
        row(ks.length ? 'taken: ' + ks.map(function (k) { return esc(pts[k]) + ' V'; }).join(', ') : '', x[1], nk ? refused(nk) : null);
      });
      var all = rows.length && rows.every(function (r) { return r.indexOf('class="done"') > 0; });
      return '<p class="muted">' + (inRun ? 'The bin has joined this run (last report ' + ago(c.seen_at) + ').' : 'Not heard from the bin in this run yet: it picks the mode up with its next check-in, within about a minute. Its screen then says CALIBRATE.') +
        (b && b.last_seen ? ' Last reading ' + ago(b.last_seen) + '.' : '') + '</p><ol class="calsteps">' + rows.join('') + '</ol>' +
        (all ? '<p><b>Every step is taken.</b> The corrections are saved on the bin.</p>' : '');
    }
    body.innerHTML = '<h3>Calibrate the bins</h3><div id="calmode"></div><div id="calset"></div><div id="calbins"></div>';
    function act(payload) {
      if (busy) return; busy = true;
      api('/api/admin/cal', { method: 'POST', body: payload }).then(function (j) {
        busy = false; draw(j, true);
        if (payload.action === 'config' && $('#calsaved', body)) $('#calsaved', body).textContent = 'Saved.';
      })
        .catch(function (e) { busy = false; $('#calmsg', body).textContent = e.message; });
    }
    function sgn(v, digits) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(digits); }
    function draw(j, force) {
      var m = j.mode, on = m.mode !== 'off', cfg = m.cfg, left = Math.max(0, m.until - j.now);
      var modeKey = m.mode + '/' + m.session;
      if (force || !last || last !== modeKey) {
        last = modeKey;
        if (on && m.uids) { chosen = {}; m.uids.forEach(function (u) { chosen[u] = true; }); }
        /* the mode */
        var one = on && m.uids && m.uids.length === 1 ? m.uids[0] : null;
        var oneBin = one && j.bins.filter(function (b) { return b.uid === one; })[0];
        var idx = one ? j.bins.map(function (b) { return b.uid; }).indexOf(one) : -1, next = idx >= 0 ? j.bins[idx + 1] : null;
        $('#calmode', body).innerHTML = one
          ? '<div class="notice info calone"><b>Calibrating one bin: ' + esc(oneBin ? binLabel(oneBin) : one) + '</b> (run ' + m.session + ', <span id="calleft"></span> left)' +
            '<div id="calonesteps"></div>' +
            (cfg.do.indexOf('dist') >= 0 ? (m.mode === 'base' ? '<button class="btn o" id="calshort">Short target is in: take the short distance</button> '
              : '<button class="btn ghost" id="calbase">Back to the empty-bin step</button> ') : '') +
            (next ? '<button class="btn g" id="calnext" data-uid="' + esc(next.uid) + '">Done: next bin (' + esc(binLabel(next)) + ')</button> ' : '') +
            '<button class="btn r" id="calstop">' + (next ? 'Stop' : 'Done: stop') + '</button> <span id="calmsg" class="muted"></span></div>'
          : on
          ? '<div class="notice info"><b>Calibrate mode is ON</b> (' + (m.mode === 'short' ? 'SHORT DISTANCE step' : 'general step') + ', run ' + m.session + ', ' +
            (m.uids ? m.uids.length + ' bins' : 'every bin') + ', <span id="calleft"></span> left). Bins show CALIBRATE on their screens within a minute.<br>' +
            (m.mode === 'base'
              ? 'Now: empty bins, lids on. Temperature probes in the ice water, moisture probes dry in air and then in water, if those are ticked. ' +
                'When every bin shows its empty distance below, put the short target in each bin and press: <button class="btn o" id="calshort">Short target is in: take the short distance</button>'
              : 'Now: the short target is in each bin, lid on. Each bin takes it once it reads steady. <button class="btn ghost" id="calbase">Back to the general step</button>') +
            ' <button class="btn r" id="calstop">Stop</button> <span id="calmsg" class="muted"></span></div>'
          : '<div class="notice"><b>Calibrate mode is off.</b> Tick the bins below, tick what to calibrate, then start. ' +
            'Only ticked bins take part: a bin in use would take its bedding for the empty distance.<br>' +
            CAL_PARTS.map(function (p) { return '<label style="margin-right:14px"><input type="checkbox" class="caldo" value="' + p[0] + '"' + (cfg.do.indexOf(p[0]) >= 0 ? ' checked' : '') + '> ' + p[1] + '</label>'; }).join('') +
            '<br><button class="btn g" id="calstart">Start calibrate mode for the ticked bins</button> <span id="calmsg" class="muted"></span>' +
            '<div class="calonepick"><b>Or one bin at a time:</b> <label class="sr-only" for="calone">bin</label><select id="calone"><option value="">choose a bin…</option>' +
            j.bins.map(function (b) { return '<option value="' + esc(b.uid) + '"' + (want === b.uid ? ' selected' : '') + '>' + esc(binLabel(b)) + (b.last_seen ? '' : ' (never heard)') + '</option>'; }).join('') +
            '</select> <button class="btn g" id="calonego">Calibrate this bin</button> <span class="muted">Its steps show here as the bin takes them; then on to the next bin.</span></div></div>';
        if ($('#calshort', body)) $('#calshort', body).onclick = function () { act({ action: 'short' }); };
        if ($('#calbase', body)) $('#calbase', body).onclick = function () { act({ action: 'base' }); };
        if ($('#calstop', body)) $('#calstop', body).onclick = function () { act({ action: 'stop' }); };
        function partsTicked() { return Array.prototype.filter.call(body.querySelectorAll('.caldo'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }
        if ($('#calonego', body)) $('#calonego', body).onclick = function () {
          var uid = $('#calone', body).value, parts = partsTicked();
          if (!uid) { $('#calmsg', body).textContent = 'Choose a bin.'; return; }
          if (!parts.length) { $('#calmsg', body).textContent = 'Tick what to calibrate.'; return; }
          want = null; act({ action: 'start', uids: [uid], do: parts });
        };
        if ($('#calnext', body)) $('#calnext', body).onclick = function () { act({ action: 'start', uids: [this.dataset.uid], do: cfg.do }); };
        if ($('#calstart', body)) $('#calstart', body).onclick = function () {
          var uids = Object.keys(chosen).filter(function (u) { return chosen[u]; });
          var parts = Array.prototype.filter.call(body.querySelectorAll('.caldo'), function (c) { return c.checked; }).map(function (c) { return c.value; });
          if (!uids.length) { $('#calmsg', body).textContent = 'Tick at least one bin below.'; return; }
          if (!parts.length) { $('#calmsg', body).textContent = 'Tick what to calibrate.'; return; }
          act({ action: 'start', uids: uids, do: parts });
        };
        /* the numbers */
        $('#calset', body).innerHTML = '<details' + (on ? '' : ' open') + '><summary><b>The numbers every bin uses</b></summary><form id="calf" style="max-width:420px">' +
          CAL_FIELDS.map(function (f) { return '<div class="field"><label for="cal_' + f[0] + '">' + f[1] + '</label><input id="cal_' + f[0] + '" type="number" step="any" value="' + esc(cfg[f[0]]) + '"' + (on ? ' disabled' : '') + '></div>'; }).join('') +
          (on ? '<p class="muted">Stop calibrate mode to change these.</p>' : '<button class="btn" type="submit">Save the numbers</button> <span id="calsaved" class="muted"></span>') + '</form></details>';
        if (!on) $('#calf', body).onsubmit = function (e) {
          e.preventDefault();
          var c = {}; CAL_FIELDS.forEach(function (f) { c[f[0]] = Number($('#cal_' + f[0], body).value); });
          act({ action: 'config', cfg: c });
        };
      }
      if ($('#calleft', body)) $('#calleft', body).textContent = Math.floor(left / 60) + ' min ' + (left % 60) + ' s';
      if ($('#calonesteps', body)) $('#calonesteps', body).innerHTML = oneSteps(j, j.bins.filter(function (b) { return b.uid === m.uids[0]; })[0]);
      /* the bins */
      var facts = j.bins.map(function (b) { return calFacts(b.cal, cfg); });
      function med(get) { var v = []; facts.forEach(function (f) { var x = get(f); if (isNum(x)) v.push(x); }); return v.length >= 3 ? calMedian(v) : null; }
      var mEmpty = med(function (f) { return f.empty; }), mShort = med(function (f) { return f.short; });
      var allProbes = []; facts.forEach(function (f) { allProbes = allProbes.concat(f.probes); });
      var mProbe = allProbes.length >= 3 ? calMedian(allProbes) : null;
      var mDry = med(function (f) { return f.moist1 && f.moist1.dry; }), mWet = med(function (f) { return f.moist1 && f.moist1.wet; });
      function cell(v, mid, tol, text) { return isNum(v) ? '<span' + (mid !== null && Math.abs(v - mid) > tol ? ' class="calodd" title="far from the other bins (their middle is ' + mid.toFixed(1) + ')"' : '') + '>' + text + '</span>' : '<span class="muted">–</span>'; }
      var periods = {}; j.bins.forEach(function (b) { if (isNum(b.period)) periods[b.period] = true; });
      var html = '<h3>Bins</h3><p class="muted">How far off each raw sensor reads. <span class="calodd">Marked</span> = far from the other bins: check that sensor. ' +
        (on ? '' : 'Tick: <button class="btn ghost sm" data-pick="all">all</button> <button class="btn ghost sm" data-pick="none">none</button> ' +
          Object.keys(periods).sort().map(function (p) { return '<button class="btn ghost sm" data-pick="p' + p + '">period ' + p + '</button>'; }).join(' ')) + '</p>' +
        '<div class="tablewrap"><table><thead><tr><th></th><th>bin</th><th>team</th><th>period</th><th>room</th><th>heard</th><th>in this run</th>' +
        '<th>distance: empty</th><th>distance: short</th><th>soil probes</th><th>moisture 1</th><th>moisture 2</th><th>refused</th></tr></thead><tbody>' +
        j.bins.map(function (b, i) {
          var f = facts[i], c = b.cal, inRun = on && c && c.session === m.session;
          var pts = (inRun && c.pts) || {}, notes = (inRun && c.notes) || {};
          var done = [];
          if (inRun) { if ('dist_long' in pts) done.push('empty'); if ('dist_short' in pts) done.push('short'); Object.keys(pts).forEach(function (k) { if (k.indexOf('t:') === 0) done.push('ice'); else if (/_dry$/.test(k)) done.push('dry'); else if (/_wet$/.test(k)) done.push('wet'); }); }
          function moist(x, md, mw) { return x ? cell(x.dry, md, 0.25, 'dry ' + x.dry.toFixed(2) + ' V') + ' ' + cell(x.wet, mw, 0.25, 'wet ' + x.wet.toFixed(2) + ' V') : '<span class="muted">–</span>'; }
          return '<tr><td><input type="checkbox" class="calpick" data-uid="' + esc(b.uid) + '"' + (chosen[b.uid] ? ' checked' : '') + (on ? ' disabled' : '') + '></td>' +
            '<td>' + esc(b.bin == null ? '' : b.bin) + '</td><td>' + esc(b.team || b.name || b.uid) + '</td><td>' + esc(b.period == null ? '' : b.period) + '</td><td>' + esc(b.room == null ? '' : b.room) + '</td>' +
            '<td>' + (b.last_seen ? ago(b.last_seen) : 'never') + '</td>' +
            '<td>' + (on ? (inRun ? (done.length ? esc(done.join(', ')) : 'waiting') : (!m.uids || m.uids.indexOf(b.uid) >= 0 ? '<span class="muted">not yet heard</span>' : '<span class="muted">not ticked</span>')) : '') + '</td>' +
            '<td>' + cell(f.empty, mEmpty, 15, isNum(f.empty) ? sgn(f.empty, 0) + ' mm' : '') + '</td>' +
            '<td>' + cell(f.short, mShort, 15, isNum(f.short) ? sgn(f.short, 0) + ' mm' : '') + '</td>' +
            '<td>' + (f.probes.length ? f.probes.map(function (o) { return cell(-o, mProbe === null ? null : -mProbe, 0.5, sgn(-o, 2) + ' °C'); }).join(' ') : '<span class="muted">–</span>') + '</td>' +
            '<td>' + moist(f.moist1, mDry, mWet) + '</td><td>' + moist(f.moist2, mDry, mWet) + '</td>' +
            '<td>' + esc(Object.keys(notes).map(function (k) { return notes[k]; }).join('; ')) + '</td></tr>';
        }).join('') + '</tbody></table></div>' + (j.bins.length ? '' : '<div class="empty">No bins have reported yet.</div>');
      $('#calbins', body).innerHTML = html;
      Array.prototype.forEach.call(body.querySelectorAll('.calpick'), function (c) { c.onchange = function () { chosen[c.dataset.uid] = c.checked; }; });
      Array.prototype.forEach.call(body.querySelectorAll('[data-pick]'), function (bt) {
        bt.onclick = function () {
          var k = bt.dataset.pick;
          j.bins.forEach(function (b) { chosen[b.uid] = k === 'all' ? true : k === 'none' ? false : String(b.period) === k.slice(1); });
          draw(j);
        };
      });
    }
    every(5000, function () {
      if (busy || (last && last.indexOf('off') === 0 && tickN++ % 4)) return;      // every 5 s while the mode is on, 20 s otherwise
      api('/api/admin/cal').then(function (j) { draw(j); }).catch(function (e) { $('#calbins', body).innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; });
    });
  }

  /* ---- Classes: which team has which Pico. Pick a teacher and a period; each row is one group of
     that class: its number, the number the teacher gave its bin, the team's name, and the number
     on the Pico's lid. Saving a row is all it takes: the wall uses it at once, and the Pico takes
     its new card with its next check-in (the last column says when it has). */
  function csvRows(text) {          // a small CSV reader: commas, "quoted, fields", "" for a quote
    var rows = [], row = [], f = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(function (x) { return x.trim(); })) rows.push(row); row = []; }
      else f += ch;
    }
    row.push(f); if (row.some(function (x) { return x.trim(); })) rows.push(row);
    return rows;
  }
  function classesTab(body, every) {
    var GROUPS = 6;     /* a class has six groups: each class shows 1-6 (and any higher one it has), the missing ones as empty rows */
    var J = null, busy = false, sel = { teacher: '', period: '' };
    try { sel = JSON.parse(localStorage.getItem('dash.class') || '') || sel; } catch (x) { }
    body.innerHTML = '<h3>Classes: which team has which Pico</h3><div class="toolbar" id="clsbar"></div>' +
      '<div class="clssearch"><label for="clsq">find a team</label><input id="clsq" type="search" autocomplete="off" spellcheck="false" placeholder="a team name (close is fine), /a regex/, or a group number">' +
      '<div id="clshits"></div></div><div id="clsmsg"></div><div id="clsrows"></div><div id="clscare" class="clscare"></div><div id="clsfree"></div>';
    /* feeding and weighing, per group: the latest of each (/api/care), and a quick form under the table */
    var careLatest = {}, careOpen = null;
    function loadCareLatest() { api('/api/care').then(function (j) { careLatest = j.latest || {}; drawCareCells(); }).catch(function () { }); }
    function careCell(r) {
      if (r.bin == null) return '<span class="muted">needs a Pico</span>';
      var c = careLatest[r.bin] || {}, f = c.feed, w = c.weigh, tc = c.teacher, kc = c.kids, ld = c.lid;
      var who = function (x) { return x.by_name ? ', ' + x.by_name : ''; };
      // the whole cell's hover card: everything logged for this group, the latest of each
      var tip = ['Fed: ' + (f ? dayShort(f.day) + ' · ' + (f.food || '') + ' · ' + grams(f.grams) + (f.note ? ' (' + f.note + ')' : '') + who(f) : 'not logged yet'),
        'Bin weight: ' + (w ? grams(w.grams) + ' (' + dayShort(w.day) + ')' + who(w) : 'not weighed yet'),
        'Lid last opened: ' + (ld ? dayShort(ld.day) + ' ' + clock(ld.at) + (ld.secs != null ? ' for ' + lidFor(ld.secs) : '') : 'not seen yet'),
        'Your stars: ' + (tc ? starsText(tc.stars) + ' (' + dayShort(tc.day) + ')' + (tc.note ? ': ' + tc.note : '') : 'not rated yet'),
        'The kids\' stars: ' + (kc ? starsText(kc.stars) + ' (' + dayShort(kc.day) + ')' + (kc.note ? ': ' + kc.note : '') + who(kc) : 'not rated yet')].join('\n');
      // three cells (worm condition, last fed, bin weight), each with the same hover card
      var card = function (html) { return '<div class="clscare" data-tip-title="Worm care: ' + esc(r.team || 'Pico ' + r.bin) + '" data-tip="' + esc(tip) + '" data-tip-foot="Click a star to rate (the kids never see yours); log for a feeding, a weight or a note.">' + html + '</div>'; };
      return { cond: card('<span class="clscond">' + starsHTML(tc ? tc.stars : 0, true, 'your rating, group ' + r.grp) + '</span>'),
        fed: card(f ? esc(dayShort(f.day)) + '<br>' + esc(f.food || '') + ' · <span class="nw">' + grams(f.grams) + '</span>' : '<span class="muted">not fed yet</span>'),
        wt: card(w ? grams(w.grams) + '<br><span class="muted">' + esc(dayShort(w.day)) + '</span>' : '<span class="muted">not weighed yet</span>') };
    }
    /* a group's three worm-care cells, filled in (or "needs a Pico" across them) */
    function careTds(r) {
      if (r.empty) return '<td class="cls-cond-td"></td><td class="cls-fed-td"></td><td class="cls-wt-td"></td>';
      if (r.bin == null) return '<td class="cls-cond-td" colspan="3"><span class="muted">needs a Pico</span></td>';
      var c = careCell(r);
      return '<td class="cls-cond-td">' + c.cond + '</td><td class="cls-fed-td">' + c.fed + '</td><td class="cls-wt-td">' + c.wt + '</td>';
    }
    function drawCareCells() {
      var by = {}; shown().forEach(function (r) { by[r.grp] = r; });
      Array.prototype.forEach.call(body.querySelectorAll('#clsf tbody tr'), function (tr) {
        var r = by[tr.dataset.grp];
        if (!r || r.bin == null || !$('.cls-fed-td', tr)) return;
        var c = careCell(r);
        $('.cls-cond-td', tr).innerHTML = c.cond; $('.cls-fed-td', tr).innerHTML = c.fed; $('.cls-wt-td', tr).innerHTML = c.wt;
      });
      Array.prototype.forEach.call(body.querySelectorAll('.cls-care'), function (b) { b.onclick = function () { careOpen = Number(b.dataset.bin); drawCarePanel(); }; });
      Array.prototype.forEach.call(body.querySelectorAll('.clscond .star'), function (b) {
        b.onclick = function () {
          var bin = Number(b.closest('tr').querySelector('.cls-care').dataset.bin);
          rateStars(bin, Number(b.dataset.stars), '').then(function () { loadCareLatest(); }).catch(function (e) { say((e.body && e.body.error) || e.message, true); });
        };
      });
      drawCarePanel();
    }
    function drawCarePanel() {
      var box = $('#clscare', body), r = careOpen != null && shown().filter(function (x) { return x.bin === careOpen; })[0];
      if (!r) { box.innerHTML = ''; return; }
      var last = (careLatest[r.bin] || {}).feed;
      box.innerHTML = '<div class="card"><b>Log for group ' + r.grp + (r.team ? ' · ' + esc(r.team) : '') + ' (Pico ' + r.bin + ')</b> ' +
        '<a href="#" id="clscareclose" class="muted">close</a>' + careForm('clscareform', last) +
        '<h4 class="clscarelog-h">Everything logged for ' + esc(r.team || 'Pico ' + r.bin) + '</h4><div id="clscarelog" class="muted">loading…</div></div>';
      var showLog = function (log) {
        var el2 = $('#clscarelog', body); if (!el2) return;
        el2.className = ''; el2.innerHTML = careHistory(log, { me: S.me });
        wireCare(el2, r.bin, function (l) { showLog(l); loadCareLatest(); });     // delete: the list and the row's cells
      };
      api('/api/care?bin=' + encodeURIComponent(r.bin)).then(function (j) { showLog(j.log || []); }).catch(function (e) { var el2 = $('#clscarelog', body); if (el2) el2.textContent = e.message; });
      $('#clscareclose', body).onclick = function (ev) { ev.preventDefault(); careOpen = null; drawCarePanel(); };
      wireForm($('#clscareform', body), r.bin, function (log) {
        showLog(log);                           // the new entry at the top of the list
        loadCareLatest();                       // the row's cell and its hover card, from the website (every kind, both ratings)
        say('Logged for ' + (r.team || 'Pico ' + r.bin) + '.');
      });
    }
    function say(text, bad) { $('#clsmsg', body).innerHTML = text ? '<div class="notice' + (bad ? ' err' : ' info') + '">' + esc(text) + '</div>' : ''; }
    function post(payload, done) {
      if (busy) return; busy = true;
      api('/api/admin/classes', { method: 'POST', body: payload }).then(function (j) { busy = false; J = j; say(''); draw(true); drawSearch(); if (done) done(j); })
        .catch(function (e) { busy = false; say(e.message, true); });
    }
    function teachers() { var t = {}; J.rows.forEach(function (r) { t[r.teacher] = 1; }); return Object.keys(t).sort(); }
    function periods(teacher) { var p = {}; J.rows.forEach(function (r) { if (r.teacher === teacher) p[r.period] = 1; }); return Object.keys(p).map(Number).sort(function (a, b) { return a - b; }); }
    function shown() { return J.rows.filter(function (r) { return r.teacher === sel.teacher && String(r.period) === String(sel.period); }); }
    /* the saved groups of this class, with groups 1-6 it does not have yet as empty rows (saved once something is typed in them) */
    function withEmpty(rows) {
      var by = {}, n = GROUPS, out = [];
      rows.forEach(function (r) { by[r.grp] = r; if (r.grp > n) n = r.grp; });
      for (var g = 1; g <= n; g++) if (by[g]) out.push(by[g]); else if (g <= GROUPS) out.push({ grp: g, tbin: null, team: '', bin: null, empty: true });
      return out;
    }
    /* what the Pico itself says, against the row */
    /* search every class at once: a team name (forgiving: case, spaces and punctuation ignored, letters may be
       missing or swapped), /a regex/flags, or a number (that group in every class; also a Pico or teacher's bin number) */
    function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
    function editDist(a, b, cap) {            /* Levenshtein with adjacent swaps, given up past cap */
      if (Math.abs(a.length - b.length) > cap) return cap + 1;
      var prev2 = null, prev = [], cur, i, j;
      for (j = 0; j <= b.length; j++) prev.push(j);
      for (i = 1; i <= a.length; i++) {
        cur = [i]; var low = i;
        for (j = 1; j <= b.length; j++) {
          var c = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
          if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c = Math.min(c, prev2[j - 2] + 1);
          cur.push(c); if (c < low) low = c;
        }
        if (low > cap) return cap + 1;
        prev2 = prev; prev = cur;
      }
      return prev[b.length];
    }
    /* how well q fits a team name: 0 best, -1 no match */
    function fuzzy(q, name) {
      var n = norm(name), k = norm(q);
      if (!k || !n) return -1;
      if (n === k) return 0;
      if (n.indexOf(k) === 0) return 1;
      if (n.indexOf(k) > 0) return 2;
      var words = String(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      if (words.some(function (w) { return w.indexOf(k) === 0; })) return 2;
      var cap = k.length < 4 ? 0 : k.length < 7 ? 1 : 2, best = cap + 1;
      words.concat([n]).forEach(function (w) { best = Math.min(best, editDist(k, w, cap)); });
      for (var st = 0; st + k.length - cap <= n.length && best > 0; st++)        /* a typo inside a longer name: any stretch of it */
        for (var len = k.length - cap; len <= k.length + cap; len++) if (len > 0 && st + len <= n.length) best = Math.min(best, editDist(k, n.slice(st, st + len), cap));
      if (best <= cap) return 3 + best;
      var i = 0; for (var c = 0; c < n.length && i < k.length; c++) if (n[c] === k[i]) i++;   /* the letters in order: "wrmwz" finds Worm Wizards */
      return i === k.length && k.length >= 3 ? 6 : -1;
    }
    function search(q) {
      q = String(q || '').trim();
      if (!q) return { hits: [] };
      var m = /^\/(.+)\/([a-z]*)$/.exec(q), re = null;
      if (m) { try { re = new RegExp(m[1], m[2] ? m[2].replace(/[gy]/g, '') : 'i');   /* no flags: case ignored; any flags: as given */ } catch (e) { return { hits: [], bad: 'That regular expression does not work: ' + e.message }; } }
      var num = /^\d+$/.test(q) ? Number(q) : null, hits = [];
      J.rows.forEach(function (r) {
        var why = null, score = 9;
        if (re) { if (re.test(r.team || '')) { why = 'name'; score = 0; } }
        else if (num !== null) {
          if (r.grp === num) { why = 'group ' + num; score = 0; }
          else if (r.bin === num) { why = 'Pico ' + num; score = 1; }
          else if (r.tbin === num) { why = 'teacher\'s bin ' + num; score = 2; }
        }
        if (!why && !re) { var f = fuzzy(q, r.team); if (f >= 0) { why = f <= 2 ? 'name' : 'name, near'; score = f; } }
        if (why) hits.push({ r: r, why: why, score: score });
      });
      hits.sort(function (a, b) { return a.score - b.score || (a.r.teacher < b.r.teacher ? -1 : a.r.teacher > b.r.teacher ? 1 : 0) || a.r.period - b.r.period || a.r.grp - b.r.grp; });
      return { hits: hits };
    }
    function drawSearch() {
      var inp = $('#clsq', body); if (!inp) return;
      var res = search(inp.value), box = $('#clshits', body);
      if (!inp.value.trim()) { box.innerHTML = ''; return; }
      if (res.bad) { box.innerHTML = '<div class="notice err">' + esc(res.bad) + '</div>'; return; }
      box.innerHTML = !res.hits.length ? '<p class="muted">Nothing matches “' + esc(inp.value.trim()) + '”.</p>'
        : '<p class="muted">' + res.hits.length + ' match' + (res.hits.length === 1 ? '' : 'es') + ': click one to go to its class.</p><ul class="clshits">' +
          res.hits.slice(0, 60).map(function (h, i) {
            var r = h.r;
            return '<li><button type="button" class="clshit" data-i="' + i + '"><b>' + esc(r.team || '(no team name)') + '</b> · ' + esc(r.teacher) + ' · period ' + r.period + ' · group ' + r.grp +
              ' · ' + (r.bin == null ? '<span class="clswait">no Pico</span>' : 'Pico ' + esc(r.bin)) + (h.why !== 'name' ? ' <span class="muted">(' + esc(h.why) + ')</span>' : '') + '</button></li>';
          }).join('') + '</ul>';
      Array.prototype.forEach.call(box.querySelectorAll('.clshit'), function (b) {
        b.onclick = function () {
          var r = res.hits[Number(b.dataset.i)].r;
          sel = { teacher: r.teacher, period: r.period }; say(''); draw(true);
          var tr = body.querySelector('#clsf tr[data-grp="' + r.grp + '"]');
          if (tr) { tr.classList.add('clsfound'); tr.scrollIntoView({ block: 'center' }); $('.cls-bin', tr).focus(); }
        };
      });
    }
    function status(r) {
      if (r.empty) return '<span class="muted">not saved yet</span>';
      if (r.bin == null) return '<span class="muted">no Pico yet</span>';
      var p = J.picos[r.bin];
      if (!p) return '<span class="clswait">Pico ' + esc(r.bin) + ' has not been heard: is that the number on its lid?</span>';
      var same = p.team === (r.team || 'Bin ' + r.bin) && p.period === r.period && p.teacher === r.teacher && p.group === r.grp && (r.tbin == null || p.tbin === r.tbin);
      return (same ? '<span class="clsok">✓ on the Pico</span>' : '<span class="clswait">the Pico still says “' + esc(p.team || p.name || '?') + '”: it takes the new card with its next check-in</span>') +
        ' <span class="muted">(heard ' + ago(p.ts) + ')</span>';
    }
    function draw(full) {
      var ts = teachers();
      if (ts.indexOf(sel.teacher) < 0) sel.teacher = ts[0] || '';
      var ps = periods(sel.teacher);
      if (ps.map(String).indexOf(String(sel.period)) < 0) sel.period = ps.length ? ps[0] : '';
      try { localStorage.setItem('dash.class', JSON.stringify(sel)); } catch (x) { }
      if (full) {
        var withPico = J.rows.filter(function (r) { return r.bin != null; }).length;
        $('#clsbar', body).innerHTML = (ts.length
          ? '<label for="clsteacher">teacher</label><select id="clsteacher">' + ts.map(function (t) { return '<option' + (t === sel.teacher ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
            '<label for="clsperiod">period</label><select id="clsperiod">' + ps.map(function (p) { return '<option' + (String(p) === String(sel.period) ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select>' +
            '<button class="btn ghost sm" id="clsrename" type="button">rename this teacher</button>' : '') +
          '<button class="btn ghost sm" id="clsadd" type="button">add a class</button>' +
          '<button class="btn g sm" id="clsshows" type="button">send each team its two shows</button>' +
          '<label class="btn ghost sm" for="clsfile" title="A CSV file with the columns teacher, period, group, teacher_bin, team, pico. Rows already here are updated, new ones added.">import a list (CSV)</label><input type="file" id="clsfile" accept=".csv,text/csv" hidden>' +
          '<span class="hint">' + (J.rows.length ? withPico + ' of ' + J.rows.length + ' groups have a Pico' : '') + '</span>';
        if ($('#clsteacher', body)) $('#clsteacher', body).onchange = function () { sel.teacher = this.value; sel.period = ''; say(''); draw(true); };
        if ($('#clsperiod', body)) $('#clsperiod', body).onchange = function () { sel.period = this.value; say(''); draw(true); };
        if ($('#clsrename', body)) $('#clsrename', body).onclick = function () {
          askText('The new name for ' + sel.teacher + ':', sel.teacher, { title: 'Rename the teacher', ok: 'Rename' }).then(function (to) {
            if (to && to.trim() && to.trim() !== sel.teacher) { var name = to.trim(); post({ action: 'rename_teacher', from: sel.teacher, to: name }, function () { sel.teacher = name; draw(true); }); }
          });
        };
        $('#clsshows', body).onclick = function () { teamShows(J, say); };
        $('#clsadd', body).onclick = function () {
          askText('Which teacher?', sel.teacher || '', { title: 'A new class', ok: 'Next' }).then(function (t) {
            if (!t || !t.trim()) return;
            askText('Which period? (a number)', '', { title: 'A new class for ' + t.trim(), ok: 'Add the class' }).then(function (p) {
              if (p == null) return;
              if (!/^\d+$/.test(p.trim())) { tell('The period is a number, like 3.', { title: 'That is not a period' }); return; }
              sel = { teacher: t.trim(), period: Number(p) };
              var six = []; for (var g = 1; g <= GROUPS; g++) six.push({ teacher: sel.teacher, period: sel.period, grp: g, team: '', bin: null });
              post({ action: 'save', rows: six });
            });
          });
        };
        $('#clsfile', body).onchange = function () {
          var file = this.files[0]; if (!file) return;
          var rd = new FileReader();
          rd.onload = function () {
            var rows = csvRows(String(rd.result)), head = rows.shift().map(function (h) { return h.trim().toLowerCase().replace(/[^a-z]+/g, '_'); });
            var col = function (names) { for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; } return -1; };
            var c = { teacher: col(['teacher']), period: col(['period']), grp: col(['group', 'grp']), tbin: col(['teacher_bin', 'teachers_bin', 'tbin']), team: col(['team', 'team_name', 'group_name']), bin: col(['pico', 'pico_number', 'bin']) };
            if (c.teacher < 0 || c.period < 0 || c.grp < 0) { say('The file needs the columns teacher, period and group (then teacher_bin, team, pico).', true); return; }
            var out = rows.map(function (r) { var o = {}; Object.keys(c).forEach(function (k) { o[k] = c[k] >= 0 ? (r[c[k]] || '').trim() : ''; }); o.period = Number(o.period); o.grp = Number(o.grp); return o; });
            if (out.length) ask(out.length + ' groups from ' + file.name + '.\n\nGroups already here are updated; nothing is removed.', { title: 'Import these groups?', ok: 'Import' }).then(function (yes) {
              if (yes) post({ action: 'save', rows: out }, function () { say(out.length + ' groups imported.'); });
            });
          };
          rd.readAsText(file); this.value = '';
        };
        var rows = withEmpty(shown());
        $('#clsrows', body).innerHTML = !J.rows.length
          ? '<div class="empty">No classes yet. Import a list (CSV), or add a class.</div>'
          : '<form id="clsf"><div class="tablewrap"><table class="clstable"><thead><tr><th>group</th><th>team name</th><th>Pico number <small>(on its lid)</small></th><th>on the Pico now</th><th>worm condition <small>(yours)</small></th><th>last fed</th><th>bin weight</th><th></th></tr></thead><tbody>' +
            rows.map(function (r) {
              var pu = r.bin != null && J.picos[r.bin] && J.picos[r.bin].uid;
              return '<tr data-grp="' + r.grp + '"' + (r.empty ? ' data-empty="1"' : '') + '><td>' + (pu ? '<a class="clsgrp" href="/bin/' + encodeURIComponent(pu) + '" data-tip-title="Group ' + r.grp + (r.team ? ': ' + esc(r.team) : '') + '" data-tip="Its bin\'s page: readings, shows, feeding, weight and stars." data-tip-foot="Click to open it.">' + r.grp + '</a>' : r.grp) + '</td>' +
                '<td><input class="cls-team" type="text" maxlength="32" value="' + esc(r.team || '') + '" aria-label="team name, group ' + r.grp + '"></td>' +
                '<td><input class="cls-bin" type="number" min="2" max="99" list="clsfreelist" value="' + esc(r.bin == null ? '' : r.bin) + '" aria-label="Pico number, group ' + r.grp + '"></td>' +
                '<td class="cls-status">' + status(r) + '</td>' + careTds(r) +
                '<td class="cls-acts">' + (r.empty ? '' : (r.bin != null ? '<button type="button" class="btn sm cls-care" data-bin="' + r.bin + '">log</button> ' : '') +
                  '<button class="btn ghost sm cls-del" type="button" title="remove this group">remove</button>') + '</td></tr>';
            }).join('') + '</tbody></table></div><datalist id="clsfreelist"></datalist>' +
            '<p><button class="btn g" type="submit">Save this class</button> <button class="btn ghost" type="button" id="clsgrp">add a group</button> ' +
            '<span class="muted">Saving sends each team\'s name to its Pico; the Pico keeps its number, its hotspot name and its PIN.</span></p></form>';
        drawCareCells(); loadCareLatest();             // the feeding column: wired now, the latest numbers when they come
        if ($('#clsf', body)) {
          $('#clsf', body).onsubmit = function (ev) {
            ev.preventDefault();
            var out = Array.prototype.map.call(body.querySelectorAll('#clsf tbody tr'), function (tr) {
              return { teacher: sel.teacher, period: Number(sel.period), grp: Number(tr.dataset.grp), team: $('.cls-team', tr).value, bin: $('.cls-bin', tr).value.trim(), empty: !!tr.dataset.empty };
            }).filter(function (o) { return !o.empty || o.team.trim() || o.bin; })   /* an empty row left empty stays unsaved */
              .map(function (o) { delete o.empty; o.tbin = o.grp; return o; });      /* the teacher's bin number is the group number */
            if (out.length) post({ action: 'save', rows: out }, function () { say('Saved ' + sel.teacher + ', period ' + sel.period + '.'); });
          };
          $('#clsgrp', body).onclick = function () {
            var n = rows.reduce(function (m, r) { return Math.max(m, r.grp); }, 0) + 1;
            post({ action: 'save', rows: [{ teacher: sel.teacher, period: Number(sel.period), grp: n, team: '', bin: null }] });
          };
          Array.prototype.forEach.call(body.querySelectorAll('.cls-del'), function (b) {
            b.onclick = function () {
              var g = Number(b.closest('tr').dataset.grp);
              ask('Group ' + g + ' leaves ' + sel.teacher + ', period ' + sel.period + '. Its Pico is free for another group.', { title: 'Remove group ' + g + '?', ok: 'Remove it' }).then(function (yes) {
                if (yes) post({ action: 'delete', teacher: sel.teacher, period: Number(sel.period), grp: g });
              });
            };
          });
        }
      } else {            // the 10 s refresh: only what the Picos say, never the boxes someone is typing in
        var by = {}; shown().forEach(function (r) { by[r.grp] = r; });
        Array.prototype.forEach.call(body.querySelectorAll('#clsf tbody tr'), function (tr) { var r = by[tr.dataset.grp]; if (r) $('.cls-status', tr).innerHTML = status(r); });
      }
      /* Picos that are on the air and in no class: the numbers left to hand out */
      var used = {}; J.rows.forEach(function (r) { if (r.bin != null) used[r.bin] = 1; });
      var free = Object.keys(J.picos).map(Number).filter(function (n) { return !used[n]; }).sort(function (a, b) { return a - b; });
      if ($('#clsfreelist', body)) $('#clsfreelist', body).innerHTML = free.map(function (n) { return '<option value="' + n + '">'; }).join('');
      $('#clsfree', body).innerHTML = J.rows.length && free.length ? '<h3>Picos heard that are in no class yet</h3><p class="clsfree">' +
        free.map(function (n) { var p = J.picos[n]; return '<span title="' + esc((p.team || p.name || '') + ' · heard ' + ago(p.ts)) + '">' + n + '</span>'; }).join(' ') + '</p>' : '';
    }
    every(10000, function () {
      if (busy) return;
      api('/api/admin/classes').then(function (j) {
        var first = !J, was = J && JSON.stringify(J.rows); J = j; draw(first);
        if (first) $('#clsq', body).oninput = drawSearch;
        if (first || was !== JSON.stringify(j.rows)) drawSearch();
      }).catch(function (e) { say(e.message, true); });
    });
  }

  /* Every team's two shows (its name animated, and its picture show: docs/shows/teams/ in the lab guide,
     made by tools/gen-team-shows.py) go to its bin, for every group on the Classes page with a team and a
     Pico that has been heard. Each bin gets them as team-name and team-picture (sending again replaces
     them; a team's own shows stay) and its playlist starts with them: team name, team picture, then what
     it played before (no playlist: the worm shows, then its own files). The bin puts its readings between
     shows, so it runs: readings, team name, readings, team picture, readings, the worm shows... */
  var TEAM_SHOWS = 'https://makerlabkids.github.io/whs-wormhole/shows/teams/';
  function showKey(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  function teamShowFor(index, team) {          // the index entries {name, art} of a team ("#Builtlikeaworm" is "#Builtlikeaworm-DT")
    var k = showKey(team), by = {};
    index.forEach(function (e) { var ek = showKey(e.team); (by[ek] = by[ek] || {})[e.kind] = e; });
    if (by[k]) return by[k];
    var near = Object.keys(by).filter(function (ek) { return ek.length >= 6 && k.length >= 6 && (k.indexOf(ek) === 0 || ek.indexOf(k) === 0); });
    return near.length === 1 ? by[near[0]] : null;
  }
  function teamShows(J, say) {
    var groups = J.rows.filter(function (r) { return r.bin != null && r.team && r.team.trim(); });
    if (!groups.length) { tell('No group has both a team name and a Pico number yet.', { title: 'Nothing to send' }); return; }
    fetch(TEAM_SHOWS + 'index.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('the team shows list: HTTP ' + r.status); return r.json(); }).then(function (index) {
      var plan = groups.map(function (r) { return { r: r, p: J.picos[r.bin], s: teamShowFor(index, r.team) }; });
      var ready = plan.filter(function (x) { return x.p && x.s && x.s.name && x.s.art; });
      var not = plan.filter(function (x) { return ready.indexOf(x) < 0; });
      var text = ready.length + ' bin' + (ready.length === 1 ? '' : 's') + ' get their team\'s name show and picture show, first in their playlist:\n' +
        ready.map(function (x) { return '  Pico ' + x.r.bin + ': ' + x.r.team; }).join('\n') +
        (not.length ? '\n\nLeft out:\n' + not.map(function (x) { return '  ' + (x.r.team) + ' (Pico ' + x.r.bin + '): ' + (!x.p ? 'that Pico has not been heard' : 'no team show by that name'); }).join('\n') : '') +
        '\n\nEach bin then plays: readings, team name, readings, team picture, readings, the worm shows, and round again. A team\'s own shows stay.';
      if (!ready.length) { tell(text, { title: 'Nothing to send' }); return; }
      ask(text, { title: 'Send the team shows?', ok: 'Send them' }).then(function (yes) {
        if (!yes) return;
        var done = [], i = 0;
        function next() {
          if (i >= ready.length) {
            say(done.join(' · ') + '. Each bin fetches them with its next check-ins (a few minutes).', done.some(function (d) { return /failed/.test(d); }));
            return;
          }
          var x = ready[i++], uid = x.p.uid;
          say('Sending to Pico ' + x.r.bin + ' (' + x.r.team + '), ' + i + ' of ' + ready.length + '...');
          var get = function (f) { return fetch(TEAM_SHOWS + f, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(f + ': HTTP ' + r.status); return r.arrayBuffer(); }).then(function (b) { return b64(new Uint8Array(b)); }); };
          Promise.all([get(x.s.name.file), get(x.s.art.file), api('/api/shows?uid=' + encodeURIComponent(uid))]).then(function (got) {
            return api('/api/shows', { method: 'POST', body: { uid: uid, name: 'team-name', pbm: got[0] } })
              .then(function () { return api('/api/shows', { method: 'POST', body: { uid: uid, name: 'team-picture', pbm: got[1] } }); })
              .then(function (cur) {
                var mine = ['team-name', 'team-picture'];
                var before = Array.isArray(got[2].list) ? got[2].list
                  : (got[2].builtins || []).concat((cur.files || []).map(function (f) { return f.name; }));
                var list = mine.concat(before.filter(function (n) { return showKey(n) !== 'teamname' && showKey(n) !== 'teampicture'; }));
                return api('/api/shows', { method: 'POST', body: { uid: uid, list: list } });
              });
          }).then(function () { done.push('Pico ' + x.r.bin + ' ✓'); }, function (e) { done.push('Pico ' + x.r.bin + ' failed: ' + e.message); }).then(next);
        }
        next();
      });
    }).catch(function (e) { say('Could not get the team shows: ' + e.message, true); });
  }

  /* change your own password: the current one, then the new one twice (no pasting into the second) */
  function passwordTab(body) {
    body.innerHTML = '<h3>Change my password</h3><p class="muted">For your teacher or admin login. Your other devices are signed out; this one stays signed in.</p>' +
      '<form id="pwf" style="max-width:360px">' +
      '<div class="field"><label for="pwold">current password</label><input id="pwold" type="password" autocomplete="current-password" required></div>' +
      '<div class="field"><label for="pwnew">new password</label><input id="pwnew" type="password" autocomplete="new-password" minlength="4" required></div>' +
      '<div class="field"><label for="pwnew2">new password again <small class="muted">(type it, no pasting)</small></label><input id="pwnew2" type="password" autocomplete="new-password" required></div>' +
      '<button class="btn g" type="submit">Change password</button> <span id="pwout" class="muted"></span></form>';
    var again = $('#pwnew2', body), out = $('#pwout', body);
    ['paste', 'drop'].forEach(function (ev) {
      again.addEventListener(ev, function (e) { e.preventDefault(); out.textContent = 'Type the new password again; pasting is off here.'; });
    });
    $('#pwf', body).onsubmit = function (e) {
      e.preventDefault();
      var o = $('#pwold', body).value, n = $('#pwnew', body).value, n2 = again.value;
      if (n.length < 4) { out.textContent = 'The new password needs at least 4 characters.'; return; }
      if (n !== n2) { out.textContent = 'The two new passwords are different.'; again.value = ''; again.focus(); return; }
      if (n === o) { out.textContent = 'That is the same as the current password.'; return; }
      out.textContent = 'Saving…';
      api('/api/me/password', { method: 'POST', body: { old: o, new: n } }).then(function () {
        body.innerHTML = '<div class="notice info"><b>Password changed.</b> Use the new one next time you sign in. Your other devices were signed out.</div>';
      }).catch(function (er) { out.textContent = er.message; });
    };
  }

  function teamsTab(body) {
    var passBlock = '';
    function render() {
      api('/api/admin/teams').then(function (j) {
        var rows = Array.isArray(j) ? j : (j && (j.teams || j.rows)) || [];
        rows.sort(function (a, b) { return cmpNum(a.period, b.period) || cmpNum(a.bin, b.bin); });
        body.innerHTML = '<h3>Teams <small class="muted">(' + rows.length + ')</small></h3>' +
          table(rows, { hide: ['passphrase_hash', 'hash'], actions: function (t) {
            var staff = t.role === 'teacher' || t.role === 'admin';
            return (staff ? '<button class="btn sm" data-act="setpw" data-id="' + esc(t.id) + '" data-name="' + esc(t.name) + '" data-role="' + esc(t.role) + '" type="button" ' +
                'data-tip-title="Set a new password" data-tip="For a teacher or admin who forgot theirs. You type the new one (8 or more characters), or leave it empty for a made-up one.\n• they are signed out everywhere at once\n• they can change it afterwards under My password" data-tip-foot="Click to type the new password.">set password…</button> '
              : '<button class="btn sm ghost" data-act="reset" data-id="' + esc(t.id) + '" data-name="' + esc(t.name) + '" type="button">reset passphrase</button> ') +
              (t.disabled ? '' : '<button class="btn sm r" data-act="disable" data-id="' + esc(t.id) + '" data-name="' + esc(t.name) + '" type="button">disable</button>');
          } }) +
          '<div id="passout">' + passBlock + '</div>' +
          '<h3 style="margin-top:20px">Add a team</h3><form id="newteam" class="row2">' +
          '<div><label for="tn">name</label><input id="tn" type="text" required></div><div><label for="tp">period</label><input id="tp" type="number" min="1" max="9" required style="width:70px"></div>' +
          '<div><label for="tb">bin</label><input id="tb" type="number" min="1" required style="width:70px"></div><div><label for="tr">room</label><input id="tr" type="number" min="1" max="3" required style="width:70px"></div>' +
          '<button class="btn g" type="submit">Create</button></form>' +
          '<h3 style="margin-top:20px">Add a teacher or admin</h3><p class="muted">Teachers see the admin pages and can message any bin; admins can also add people and update devices. They sign in with "Teacher or admin? Sign in by name".</p>' +
          '<form id="newstaff" class="row2"><div><label for="sn2">name</label><input id="sn2" type="text" required placeholder="Mrs. Thomas" maxlength="40"></div>' +
          '<div><label for="srole">role</label><select id="srole"><option value="teacher">teacher</option><option value="admin">admin</option></select></div>' +
          '<button class="btn g" type="submit">Create</button></form>' +
          '<h3 style="margin-top:20px">Add a class from a list</h3><p class="muted">A CSV with one student per line: <code>student,bin</code> (optional extra columns: <code>period,room,team</code>; a header row is fine). ' +
          'Every bin gets one team login, and you get a sheet of slips to cut out, one per student. <b>Student names stay in this browser</b>: they are only printed, never sent to the server.</p>' +
          '<input id="classfile" type="file" accept=".csv,text/csv,text/plain"> <span class="muted">or paste:</span>' +
          '<textarea id="classcsv" placeholder="Ada Lovelace,38&#10;Grace Hopper,38&#10;Alan Turing,45"></textarea>' +
          '<div style="margin-top:6px"><label><input id="classreset" type="checkbox"> give bins that already have a team a new passphrase (signs that team out everywhere)</label></div>' +
          '<div style="margin-top:8px"><button class="btn" id="classgo" type="button">Preview</button></div><div id="classout"></div>' +
          '<h3 style="margin-top:20px">Import teams (CSV)</h3><p class="muted">One team per line: <code>team,period,bin,room</code>. Every imported team gets a fresh passphrase; they are shown once, below.</p>' +
          '<textarea id="csv" placeholder="Dirt Vader,3,7,1&#10;Compost Malone,3,8,1"></textarea><div style="margin-top:8px"><button class="btn" id="imp" type="button">Import</button></div>';
        Array.prototype.forEach.call(body.querySelectorAll('button[data-act]'), function (b) {
          b.onclick = function () {
            var id = b.dataset.id;
            if (b.dataset.act === 'setpw') {
              var who = b.dataset.name, me = S.me && S.me.team && String(S.me.team.id) === String(id);
              askText('A new password for ' + who + ': 8 or more characters. Leave it empty for a made-up one.\n\n' + who + ' is signed out everywhere at once' +
                (me ? ' (that is you: you will have to sign in again)' : '') + ', and can change it afterwards under My password.', '', { title: 'Set ' + who + '\'s password', ok: 'Set the password' }).then(function (pw) {
                if (pw === null) return;
                pw = pw.trim();
                if (pw && pw.length < 8) { tell('The password needs 8 or more characters. Nothing was changed.', { title: 'Too short' }); return; }
                api('/api/admin/teams/' + encodeURIComponent(id) + '/reset', { method: 'POST', body: pw ? { password: pw } : {} }).then(function (j) {
                  if (j && j.passphrase) { showPass([j], 'New password for ' + who); return; }
                  tell(who + ' signs in with the new password from now on. Tell them in person; it is not shown or kept anywhere.', { title: 'Password set' }).then(function () { if (me) location.reload(); });
                }).catch(alertErr);
              });
            } else if (b.dataset.act === 'reset') {
              ask('A new passphrase is made up for "' + b.dataset.name + '"; the old one stops working and the team is signed out everywhere.', { title: 'Reset the passphrase?', ok: 'Reset it' }).then(function (yes) {
                if (yes) api('/api/admin/teams/' + encodeURIComponent(id) + '/reset', { method: 'POST', body: {} }).then(function (j) { showPass([j], 'New passphrase'); }).catch(alertErr);
              });
            } else ask('Their passphrase stops working at once.', { title: 'Disable "' + b.dataset.name + '"?', ok: 'Disable', warn: true }).then(function (yes) {
              if (yes) api('/api/admin/teams/' + encodeURIComponent(id), { method: 'DELETE' }).then(render).catch(alertErr);
            });
          };
        });
        $('#newteam', body).onsubmit = function (ev) {
          ev.preventDefault();
          api('/api/admin/teams', { method: 'POST', body: { name: $('#tn', body).value.trim(), period: +$('#tp', body).value, bin: +$('#tb', body).value, room: +$('#tr', body).value } })
            .then(function (j) { showPass([j], 'New team'); }).catch(alertErr);
        };
        $('#imp', body).onclick = function () {
          var csv = $('#csv', body).value.trim(); if (!csv) return;
          api('/api/admin/teams/import', { method: 'POST', body: csv, ctype: 'text/csv' }).then(function (j) {
            var list = Array.isArray(j) ? j : (j && (j.teams || j.created || j.passphrases)) || [];
            if (!Array.isArray(list) && typeof list === 'object') list = Object.keys(list).map(function (k) { return { name: k, passphrase: list[k] }; });
            showPass(list, 'Imported ' + list.length + ' teams');
          }).catch(alertErr);
        };
        $('#newstaff', body).onsubmit = function (ev) {
          ev.preventDefault();
          api('/api/admin/teams', { method: 'POST', body: { name: $('#sn2', body).value.trim(), role: $('#srole', body).value } })
            .then(function (j) { showPass([j], 'New ' + $('#srole', body).value); }).catch(alertErr);
        };
        wireClass(rows);
        wirePrint();
      }).catch(function (e) { body.innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; });
    }
    function alertErr(e) { if (e.message !== 'not signed in') tell(e.message, { title: 'That did not work', warn: true }); }
    var lastCards = [];
    /* passphrases come back exactly once, so they go in a copyable block and on printable cards */
    function showPass(list, title) {
      lastCards = list.map(function (t) { var tt = t.team || t; return { name: tt.name, role: tt.role, period: tt.period, bin: tt.bin, room: tt.room, passphrase: t.passphrase || tt.passphrase }; });
      var text = lastCards.map(function (t) { return [t.name, 'P' + t.period, 'bin ' + t.bin, t.passphrase].join('\t'); }).join('\n');
      passBlock = '<div class="notice info" id="passnote"><b>' + esc(title) + '</b> — write these down now; they are not shown again.<br>' +
        '<pre class="pass" id="passtext">' + esc(text) + '</pre>' +
        '<button class="btn sm" id="copypass" type="button">Copy</button> <button class="btn sm ghost" id="printcards" type="button">Print cards</button></div>';
      render();
    }
    function wirePrint() {
      var cp = $('#copypass', body), pr = $('#printcards', body);
      if (cp) cp.onclick = function () {
        var t = $('#passtext', body).textContent;
        var done = function () { cp.textContent = 'Copied'; setTimeout(function () { cp.textContent = 'Copy'; }, 1500); };
        if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { selectText($('#passtext', body)); });
        else selectText($('#passtext', body));
      };
      if (pr) pr.onclick = function () {
        var old = $('#cards-print'); if (old) old.remove();
        var sec = el('section', '', ''); sec.id = 'cards-print';
        sec.innerHTML = '<h2>Team cards <button class="btn sm ghost" id="closecards" type="button">close</button></h2><div class="cards">' + lastCards.map(function (t) {
          var staff = t.role && t.role !== 'team';
          return '<div class="tcard"><div class="n">' + esc(t.name) + '</div><div class="m">' + (staff ? esc(t.role) : 'Period ' + esc(t.period) + ' · Bin ' + esc(t.bin) + ' · Room ' + esc(t.room)) + '</div>' +
            '<div class="p">' + esc(t.passphrase) + '</div><div class="u">' + esc(location.origin) + '/login · ' +
            (staff ? '"Teacher or admin? Sign in by name", then your name and this passphrase' : 'pick your team, type the passphrase and your first name') + '</div></div>';
        }).join('') + '</div>';
        $('#view').appendChild(sec);
        document.body.classList.add('print-cards');
        $('#closecards').onclick = function () { document.body.classList.remove('print-cards'); sec.remove(); };
        setTimeout(function () { window.print(); }, 50);
      };
    }
    /* ---- a class from a list: student,bin[,period,room,team] -> one team per bin + a slip per student ---- */
    function parseCSV(text) {
      return text.split(/\r?\n/).map(function (line) {
        var out = [], cur = '', q = false;
        for (var i = 0; i < line.length; i++) {
          var c = line[i];
          if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
          else if (c === '"') q = true; else if (c === ',' || c === '\t' || c === ';') { out.push(cur.trim()); cur = ''; } else cur += c;
        }
        out.push(cur.trim());
        return out;
      }).filter(function (r) { return r.some(function (x) { return x; }); });
    }
    function classRows(text) {
      var rows = parseCSV(text), bad = [];
      if (rows.length && !/^\d+$/.test(rows[0][1] || '')) rows.shift();          // a header row
      var students = [];
      rows.forEach(function (r, i) {
        var bin = parseInt(r[1], 10);
        if (!r[0] || !(bin > 0)) { bad.push(i + 1); return; }
        students.push({ name: r[0], bin: bin, period: parseInt(r[2], 10) || null, room: parseInt(r[3], 10) || null, team: (r[4] || '').slice(0, 40) });
      });
      return { students: students, bad: bad };
    }
    function wireClass(teams) {
      var file = $('#classfile', body), ta = $('#classcsv', body), out = $('#classout', body);
      file.onchange = function () {
        var f = file.files && file.files[0]; if (!f) return;
        var r = new FileReader(); r.onload = function () { ta.value = String(r.result || ''); }; r.readAsText(f);
      };
      $('#classgo', body).onclick = function () {
        var c = classRows(ta.value), byBin = {};
        if (!c.students.length) { out.innerHTML = '<div class="notice err">No students found. Each line needs a name and a bin number.</div>'; return; }
        c.students.forEach(function (st) { (byBin[st.bin] = byBin[st.bin] || []).push(st); });
        var reset = $('#classreset', body).checked;
        var plan = Object.keys(byBin).map(Number).sort(function (a, b) { return a - b; }).map(function (bin) {
          var list = byBin[bin], first = list[0];
          var have = teams.filter(function (t) { return t.role === 'team' && !t.disabled && Number(t.bin) === bin; })[0];
          var named = list.map(function (x) { return x.team; }).filter(Boolean)[0];
          return { bin: bin, students: list, team: have || null, name: have ? have.name : (named || ('Bin ' + bin)),
            period: first.period || (have && have.period) || null, room: first.room || (have && have.room) || null,
            action: have ? (reset ? 'new passphrase' : 'keeps its passphrase') : 'new team' };
        });
        out.innerHTML = (c.bad.length ? '<div class="notice err">Skipped line(s) ' + c.bad.join(', ') + ': each needs a name and a bin number.</div>' : '') +
          '<div class="tablewrap"><table><thead><tr><th>bin</th><th>team</th><th>students</th><th>what happens</th></tr></thead><tbody>' + plan.map(function (p) {
            return '<tr><td>' + p.bin + '</td><td>' + esc(p.name) + '</td><td>' + p.students.length + '</td><td>' + esc(p.action) + '</td></tr>';
          }).join('') + '</tbody></table></div><div style="margin-top:8px"><button class="btn g" id="classmake" type="button">Create logins and print slips</button></div>';
        $('#classmake', body).onclick = function () {
          var btn = this; btn.disabled = true; btn.textContent = 'Working…';
          var chain = Promise.resolve();
          plan.forEach(function (p) {
            chain = chain.then(function () {
              if (!p.team) return api('/api/admin/teams', { method: 'POST', body: { name: p.name, period: p.period, bin: p.bin, room: p.room } })
                .then(function (j) { p.pass = j.passphrase; p.made = (j.team || {}).name || p.name; });
              if (reset) return api('/api/admin/teams/' + encodeURIComponent(p.team.id) + '/reset', { method: 'POST', body: {} })
                .then(function (j) { p.pass = j.passphrase; p.made = p.team.name; });
              p.made = p.team.name; p.pass = null;
            }).catch(function (e) { p.error = e.message; });
          });
          chain.then(function () {
            var errs = plan.filter(function (p) { return p.error; });
            out.innerHTML = errs.length ? '<div class="notice err">' + errs.map(function (p) { return 'Bin ' + p.bin + ': ' + esc(p.error); }).join('<br>') + '</div>' : '';
            out.innerHTML += '<div class="notice info"><b>Done.</b> ' + plan.filter(function (p) { return !p.error; }).length + ' bins, ' +
              c.students.length + ' slips. New passphrases are on the slips only; they are not shown again. ' +
              '<button class="btn sm" id="classprint" type="button">Print slips again</button></div>';
            $('#classprint', body).onclick = function () { printSlips(plan); };
            printSlips(plan);
          });
        };
      };
    }
    function printSlips(plan) {
      var old = $('#cards-print'); if (old) old.remove();
      var sec = el('section', '', ''); sec.id = 'cards-print';
      var slips = [];
      plan.forEach(function (p) {
        if (p.error) return;
        p.students.forEach(function (st) {
          slips.push('<div class="slip"><div class="who">' + esc(st.name) + '</div><div class="m">' + ((p.made || p.name) === 'Bin ' + p.bin ? '' : 'Team <b>' + esc(p.made || p.name) + '</b> · ') + 'Bin ' + p.bin +
            (p.period ? ' · Period ' + esc(p.period) : '') + '</div>' +
            (p.pass ? '<div class="p">' + esc(p.pass) + '</div>' : '<div class="p cur">your team\'s current passphrase (ask your teacher)</div>') +
            '<div class="u">' + esc(location.host) + ' → sign in → pick your team, type your first name, then the passphrase</div></div>');
        });
      });
      sec.innerHTML = '<h2>Student slips <button class="btn sm ghost" id="closecards" type="button">close</button></h2><div class="slips">' + slips.join('') + '</div>';
      $('#view').appendChild(sec);
      document.body.classList.add('print-cards');
      $('#closecards').onclick = function () { document.body.classList.remove('print-cards'); sec.remove(); };
      setTimeout(function () { window.print(); }, 50);
    }
    function selectText(node) { var r = document.createRange(); r.selectNodeContents(node); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    render();
  }

  /* ---- view: about ----------------------------------------------------- */
  function viewAbout(main) {
    var box = el('div', 'card');
    box.innerHTML = '<h1>About Mission Control</h1>' +
      '<p>Every worm bin has a small computer (a <b>Bin</b>) that reads its sensors once a minute and posts them to the classroom <b>Burrow</b> (a Raspberry Pi). ' +
      'The Burrow keeps every reading on its own memory card in sealed 15-minute blocks called <b>castings</b>, copies them to the other classrooms\' Burrows, and uploads them to the cloud (<b>the Surface</b>) whenever the school has internet.</p>' +
      '<h2>What the colors mean</h2><div class="swatches">' +
      '<div class="swatch" style="border-color:var(--ok)"><b>NOMINAL</b> (green): air temp 15–27 °C, soil moisture 25 % or more, every part reporting.</div>' +
      '<div class="swatch" style="border-color:var(--warn)"><b>WARN</b> (orange): air temp above 27 °C or below 15 °C, soil moisture under 25 %, or a sensor part not responding.</div>' +
      '<div class="swatch" style="border-color:var(--alarm)"><b>ALARM</b> (red): air temp above 30 °C or below 10 °C, or soil moisture under 15 %. Worms are in trouble; go look.</div>' +
      '<div class="swatch" style="border-color:var(--stale)"><b>STALE</b> (grey, striped): no reading for 3 minutes. The Bin may be off, or off the Wi-Fi.</div></div>' +
      '<h2>Pages</h2><ul><li><a href="/">Wall</a>: one tile per bin, grouped by room and period. Click a tile for its history. The projector button makes everything bigger.</li>' +
      '<li><a href="/feed">Live</a>: every reading as it arrives, with a sparkline per bin.</li>' +
      '<li>Bin pages show 6 hours to 30 days of history. Each point is a 5-minute (or hourly) bucket: the line is the average and the shaded band is the min–max inside that bucket. Gaps in the line are gaps in the data.</li></ul>' +
      '<h2>Where the data goes</h2><p>Bin → Burrow (this classroom, kept 7 days as castings, longer as 5-minute summaries) → the other Burrows (mirrors) → the Surface at <a href="https://whs.makerlabkids.com">whs.makerlabkids.com</a> (raw castings in storage, summaries in a database). ' +
      'Nothing is deleted from a Burrow until the cloud has confirmed it holds an identical copy.</p>' +
      '<h2>Source code</h2><p>Everything here is open: the Bin firmware, the Burrow and Surface code, this dashboard, and the student lab guide live in one repository, ' +
      '<a href="https://github.com/MakerLabKids/whs-wormhole" target="_blank" rel="noopener">github.com/MakerLabKids/whs-wormhole</a>. The lab guide is published at <a href="https://makerlabkids.github.io/whs-wormhole/" target="_blank" rel="noopener">makerlabkids.github.io/whs-wormhole</a>.</p>' +
      '<p class="muted">You are looking at ' + (S.local ? 'a classroom Burrow (' + esc(Object.keys(S.edges).join(', ') || 'local') + '): open to anyone in the room, no login.' : 'the Surface: the cloud copy. Anyone can look; signing in (team passphrase, or staff password) lets you send messages and change things.') + '</p>';
    main.appendChild(box);
    return { destroy: function () { } };
  }

  /* ---- boot ----------------------------------------------------------- */
  function projector(on) {
    document.body.classList.toggle('projector', on);
    if (S.view && S.view.onProjector) S.view.onProjector(on);      // the bin page hides a revealed PIN
    $('#proj').classList.toggle('on', on); $('#proj').setAttribute('aria-pressed', on);
    try { localStorage.setItem(LS_PROJECTOR, on ? '1' : ''); } catch (e) { }
  }
  $('#proj').onclick = function () { projector(!document.body.classList.contains('projector')); };
  try { if (localStorage.getItem(LS_PROJECTOR) === '1') projector(true); } catch (e) { }

  function whoami() {
    return fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      if (r.status === 401) return { ok: false };
      return r.json();
    }).catch(function () { return { ok: true, role: 'local', local: true, offline: true }; });   // no API at all: behave like a Burrow and let polling complain
  }
  /* A tab left open keeps running the page it loaded: after a deploy it shows the old page for as
     long as it stays open (2026-12-07: the row colours and their flash "did not work" until a hard
     refresh; the tab was older than the deploy). So the page asks every 2 minutes, and when the tab
     comes back into view, whether its own script has changed (its ETag), and then says so and
     reloads: at once when nobody is typing, else when the Reload button is pressed. */
  var pageTag = null, pageStale = false;
  function scriptTag() {
    return fetch('/app.js', { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.ok ? (r.headers.get('etag') || r.headers.get('last-modified')) : null; }).catch(function () { return null; });
  }
  function typing() {
    var a = document.activeElement, t = a && a.tagName;
    return !!a && (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || a.isContentEditable) && a.type !== 'button' && a.type !== 'submit';
  }
  function checkPage() {
    if (pageStale || document.hidden) return;      // a hidden tab checks when it is shown again
    scriptTag().then(function (tag) {
      if (!tag) return;
      if (pageTag === null) { pageTag = tag; return; }
      if (tag === pageTag) return;
      pageStale = true;
      var bar = el('div', 'newpage');
      bar.setAttribute('role', 'status');
      bar.innerHTML = 'This page has been updated. <button type="button" class="btn sm" id="newpage-go">Reload now</button> <span id="newpage-why"></span>';
      document.body.appendChild(bar);
      function reloadHere() {        // and come back to the same place on the page
        try { sessionStorage.setItem('dash.scroll', JSON.stringify({ path: location.pathname, y: window.scrollY, at: Date.now() })); } catch (x) { }
        location.reload();
      }
      $('#newpage-go', bar).onclick = reloadHere;
      var left = 5;
      (function tick() {
        if (typing()) { $('#newpage-why', bar).textContent = 'It reloads by itself when you are done typing.'; setTimeout(tick, 2000); return; }
        if (left <= 0) { reloadHere(); return; }
        $('#newpage-why', bar).textContent = 'Reloading in ' + left + ' s…'; left--; setTimeout(tick, 1000);
      })();
    });
  }
  /* after such a reload: scroll back down once the page has filled in again (it fills in bit by bit) */
  (function () {
    var w = null;
    try { w = JSON.parse(sessionStorage.getItem('dash.scroll') || 'null'); sessionStorage.removeItem('dash.scroll'); } catch (x) { }
    if (!w || w.path !== location.pathname || !(w.y > 0) || Date.now() - w.at > 60000) return;
    var tries = 0, iv = setInterval(function () {
      var room = document.documentElement.scrollHeight - window.innerHeight;
      if (room >= w.y || ++tries > 40) { window.scrollTo(0, Math.min(w.y, Math.max(0, room))); if (room >= w.y || tries > 40) clearInterval(iv); }
    }, 250);
  })();
  checkPage();
  setInterval(checkPage, 120000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkPage(); });
  whoami().then(function (me) {
    S.me = me; S.local = !!me.local;
    render();
    // a cookie can expire while the tab sits on a projector: re-check every 5 minutes on the Surface
    if (!S.local) setInterval(function () { if (document.hidden) return; whoami().then(function (m) { if (m.offline) return; var was = S.me && S.me.ok; S.me = m; if (was !== !!m.ok) render(); }); }, 300000);
  });
})();
