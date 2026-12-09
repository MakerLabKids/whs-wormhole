/* The newsroom: turns the bins' readings into newspapers. No page drawing here (news/page.js does
   that) and no words either (news/copy-*.js hold every line): this file decides what each bin's
   news IS, and picks the words for it.

   Runs in the browser (window.News) and under node for the tests (module.exports).

   A sensor on a bin is in one of these states (sensorState):
     off      never fitted: the bin has never had it answering. Not news; never mentioned.
     stopped  it answered once and does not now (a part that stopped, or no value though it had one).
     glitch   it answers, but with a value no sensor gives in a worm bin (a probe off the board
              reads the rail: moisture exactly 100 %; a DS18B20 says 85 C when it powers up wrong).
     xlo lo ok hi xhi   a reading, sorted by the cut points in thresholds.json (care guides blended
              with what the bins have recorded); then, so that a comfortable room still has warm and
              cool bins, an "ok" in the top or bottom 20 % of its class becomes "hi" or "lo".
   And a whole bin can be "silent": nothing heard for SILENT_S.

   Which line: every list is picked by the day of the week plus a number from the bin's id, so a
   bin says the same thing all day (a refresh does not reshuffle it), says something else tomorrow,
   and two bins in the same state today say different things. Lists of 7 give one line per weekday.
*/
(function (root) {
  'use strict';
  var News = root.News = root.News || {};
  News.copy = News.copy || { sensors: {}, combos: [], supers: {}, fillers: {}, papers: [], bin: {}, world: {} };

  var SILENT_S = 30 * 60;            // a bin heard of last over half an hour ago is "silent"
  var STALE_VALUE_S = 30 * 60;       // a reading older than this is not "now": the day's numbers are used instead

  /* the sensors the papers report on; part: the board's part names that give it; hidden ones (no bin
     has them yet) are worked out but not printed */
  var METRICS = [
    { k: 'air_t', label: 'air temperature', short: 'air temp', unit: '°C', dp: 1, part: /^BME280/ },
    { k: 'air_h', label: 'air humidity', short: 'humidity', unit: '%', dp: 0, part: /^BME280/ },
    { k: 'air_p', label: 'air pressure', short: 'pressure', unit: ' hPa', dp: 0, part: /^BME280/ },
    { k: 'soil_t', label: 'soil temperature', short: 'soil temp', unit: '°C', dp: 1, part: /^DS18B20/ },
    { k: 'moist', label: 'soil moisture', short: 'moisture', unit: '%', dp: 0, part: /^moisture probe/ },
    { k: 'surface', label: 'surface level', short: 'surface', unit: ' mm', dp: 0, part: /^VL53/ },
    { k: 'light', label: 'light', short: 'light', unit: '%', dp: 0, part: /^(light|LDR|BH1750)/, hidden: true },
    { k: 'sound', label: 'sound', short: 'sound', unit: '%', dp: 0, part: /^(sound|mic)/, hidden: true }
  ];
  var BY = {}; METRICS.forEach(function (m) { BY[m.k] = m; });
  var GLITCH = {
    moist: function (v) { return v >= 99.95 || v <= 0.5; }, soil_t: function (v) { return v <= -50 || v >= 45 || v === 85; },
    air_t: function (v) { return v <= -30 || v >= 55; }, air_h: function (v) { return v < 0 || v > 100; },
    air_p: function (v) { return v < 850 || v > 1090; }, surface: function (v) { return v <= 0 || v >= 2000; },
    light: function (v) { return v < 0 || v > 100; }, sound: function (v) { return v < 0 || v > 100; }
  };
  var BANDS = ['xlo', 'lo', 'ok', 'hi', 'xhi'];

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  /* a small, steady number from a string: the same uid always gives the same number */
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function fmt(m, v) { var M = BY[m]; return isNum(v) ? (M.dp ? v.toFixed(M.dp) : String(Math.round(v))) + M.unit : '?'; }
  function avg(xs) { xs = xs.filter(isNum); return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null; }

  /* the reading a bin gives now for a metric, from its latest data (d) */
  function valueNow(m, d) {
    if (!d) return null;
    var hasIn = isNum(d.in_temp_c) || isNum(d.in_hum_pct) || isNum(d.in_press_hpa), side = hasIn ? 'in' : 'out';
    switch (m) {
      case 'air_t': return isNum(d[side + '_temp_c']) ? d[side + '_temp_c'] : null;
      case 'air_h': return isNum(d[side + '_hum_pct']) ? d[side + '_hum_pct'] : null;
      case 'air_p': return isNum(d[side + '_press_hpa']) ? d[side + '_press_hpa'] : null;
      case 'soil_t': return avg(Array.isArray(d.probe_temps_c) ? d.probe_temps_c : []);
      case 'moist': return avg([d.moist1_pct, d.moist2_pct]);
      case 'surface': return isNum(d.surface_mm) ? d.surface_mm : null;
      case 'light': return isNum(d.light_pct) ? d.light_pct : null;
      case 'sound': return isNum(d.sound_pct) ? d.sound_pct : null;
    }
    return null;
  }

  function band(m, v, th) {
    var c = th && th.metrics && th.metrics[m] && th.metrics[m].cuts;
    if (!c || !isNum(v)) return 'ok';
    return v < c.xlo ? 'xlo' : v < c.lo ? 'lo' : v > c.xhi ? 'xhi' : v > c.hi ? 'hi' : 'ok';
  }

  /* one sensor on one bin: {state, v, today, yday, rank}. b is a bin as News.prepare makes it. */
  function sensorState(b, m, ctx) {
    var M = BY[m], parts = b.parts || [], mine = parts.filter(function (p) { return M.part.test(p.name || ''); });
    var had = !b.partsHad ? null : b.partsHad.some(function (n) { return M.part.test(n); });
    var today = b.days && b.days[ctx.today] && b.days[ctx.today][m];
    var yday = b.days && ctx.yday && b.days[ctx.yday] && b.days[ctx.yday][m];
    var fresh = isNum(b.ts) && ctx.now - b.ts <= STALE_VALUE_S;
    var v = fresh ? valueNow(m, b.d) : null;
    if (!isNum(v) && today && isNum(today.avg)) v = today.avg;
    var out = { m: m, v: v, today: today || null, yday: yday || null };
    var anyOk = mine.some(function (p) { return p.ok; }), everHad = had === null ? (isNum(v) || !!(today && (today.n || today.g))) : had;
    if (mine.length && !anyOk && !isNum(valueNow(m, b.d))) { out.state = everHad ? 'stopped' : 'off'; return out; }
    if (!isNum(v)) {
      if (today && today.g && !today.n) { out.state = 'glitch'; return out; }        // nothing but glitches today
      out.state = everHad && mine.length ? 'stopped' : 'off'; return out;
    }
    if (GLITCH[m](v)) { out.state = 'glitch'; return out; }
    out.state = band(m, v, ctx.thresholds);
    return out;
  }

  /* fill a line: {team} {bin} {v} {min} {max} {avg} {tmax} {tmin} {yv} {diff} {cls} {name} ...; a token
     with nothing to put in it takes its whole clause in [square brackets] away with it */
  function fill(t, vars) {
    t = String(t).replace(/\[([^\]]*)\]/g, function (all, inner) {
      var ok = true;
      inner.replace(/\{(\w+)\}/g, function (x, k) { if (vars[k] == null || vars[k] === '') ok = false; return x; });
      return ok ? inner : '';
    });
    t = t.replace(/\{(\w+)\}/g, function (x, k) { return vars[k] == null ? '' : String(vars[k]); });
    t = t.replace(/\s+([,.;:!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function pick(list, b, salt, ctx) {
    if (!list || !list.length) return null;
    var i = (ctx.weekday + hash((b && b.uid) + '|' + salt)) % list.length;
    return list[i];
  }
  function clock(t, ctx) {
    if (!isNum(t)) return '';
    try { return new Intl.DateTimeFormat('en-US', { timeZone: ctx.tz || 'America/New_York', hour: 'numeric', minute: '2-digit' }).format(new Date(t * 1000)); } catch (e) { return ''; }
  }
  function varsFor(b, s, ctx) {
    var M = BY[s.m], v = { team: b.team, bin: b.bin != null ? b.bin : '?', cls: b.cls || '', period: b.period != null ? b.period : '',
      what: M ? M.label : '', v: s && isNum(s.v) ? fmt(s.m, s.v) : '' };
    if (s && s.today && isNum(s.today.min)) {
      v.min = fmt(s.m, s.today.min); v.max = fmt(s.m, s.today.max); v.avg = fmt(s.m, s.today.avg);
      v.tmin = clock(s.today.tmin, ctx); v.tmax = clock(s.today.tmax, ctx);
      if (isNum(s.today.max - s.today.min)) v.swing = fmt(s.m, s.today.max - s.today.min);
    }
    if (s && s.yday && isNum(s.yday.avg) && isNum(s.v)) {
      v.yv = fmt(s.m, s.yday.avg);
      var dlt = s.v - s.yday.avg;
      v.diff = Math.abs(dlt) < (M && M.dp ? 0.2 : 1) ? 'just the same as yesterday' : (fmt(s.m, Math.abs(dlt)) + (dlt > 0 ? ' up on' : ' down on') + ' yesterday');
    }
    return v;
  }

  /* how newsworthy a sensor's state is (the cover goes to the most newsworthy bin) */
  var WEIGHT = { silent: 90, stopped: 80, glitch: 70, xhi: 65, xlo: 65, hi: 30, lo: 30, ok: 5, off: 0 };

  /* how far from the middle of the class a reading must be to count as the class's high or low one */
  var MIN_GAP = { air_t: 0.3, soil_t: 0.3, air_h: 3, air_p: 2, moist: 4, surface: 6, light: 5, sound: 5 };
  /* every bin of a group gets its states; then "ok" in the top / bottom 20 % of the group turns hi / lo */
  function statesFor(bins, ctx) {
    bins.forEach(function (b) {
      b.silent = !isNum(b.ts) || ctx.now - b.ts > SILENT_S;
      b.s = {};
      METRICS.forEach(function (M) { b.s[M.k] = sensorState(b, M.k, ctx); });
    });
    METRICS.forEach(function (M) {
      var have = bins.filter(function (b) { return !b.silent && isNum(b.s[M.k].v) && BANDS.indexOf(b.s[M.k].state) >= 0; })
        .sort(function (a, c) { return a.s[M.k].v - c.s[M.k].v; });
      if (have.length < 4) return;
      var cut = Math.max(1, Math.round(have.length * 0.2)), n = have.length;
      var vals = have.map(function (b) { return b.s[M.k].v; }), mid = vals[Math.floor(n / 2)];
      // a bin is the class's warm (or cool) one only if it really stands out: strictly beyond the
      // bins that are not in the top (bottom) 20 %, and clearly away from the middle. Ties stay normal.
      var lowEdge = vals[cut], highEdge = vals[n - cut - 1], gap = MIN_GAP[M.k] || 0;
      have.forEach(function (b, i) {
        var s = b.s[M.k]; s.rank = i; s.of = n;
        if (s.state === 'ok' && i < cut && s.v < lowEdge && mid - s.v >= gap) { s.state = 'lo'; s.relative = true; }
        if (s.state === 'ok' && i >= n - cut && s.v > highEdge && s.v - mid >= gap) { s.state = 'hi'; s.relative = true; }
      });
    });
    return bins;
  }

  /* a combination rule: {when: {metric: [states]}, head: [...], story: [...], weight} */
  function comboFor(b) {
    var best = null;
    (News.copy.combos || []).forEach(function (c) {
      var ok = Object.keys(c.when).every(function (m) { var s = b.s[m]; return s && c.when[m].indexOf(s.state) >= 0; });
      if (ok && (!best || (c.weight || 50) > (best.weight || 50))) best = c;
    });
    return best;
  }

  /* ---- events: what CHANGED, from the day summaries only (min / avg / max / when) ----
     Found in the bins' real week (2026-12-09): a surface that rose 3 cm overnight (fed before first
     bell), the laser seeing the ceiling (a lid lifted), a soil probe at 29 °C for a minute (a warm
     hand), compost running warmer than its own air, moisture soaking in day by day. Each: {id, w,
     vars}; the copy is News.copy.events[id] = {head, story, brief} (news/copy-events.js). */
  function prevDay(b, m, ctx) {
    var days = Object.keys(b.days || {}).filter(function (d) { return d < ctx.today && b.days[d][m] && b.days[d][m].n; }).sort();
    return days.length ? b.days[days[days.length - 1]][m] : null;
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  var EVENTS = [
    { id: 'feast', w: 62, mood: 'happy', m: 'surface', test: function (T, P) {      // the surface came up: food or bedding went in
      if (!P || T.n < 3 || !isNum(T.min) || !isNum(P.avg)) return null;
      var rise = P.avg - T.min; if (rise < 15 || P.avg - T.avg < 8) return null;
      return { rise: Math.round(rise) + ' mm', cm: r1(rise / 10) + ' cm', t: T.tmin };
    } },
    { id: 'peek', w: 48, mood: 'curious', m: 'surface', test: function (T) {          // the laser saw far past the bedding: the lid was up
      if (!isNum(T.max) || !isNum(T.avg) || T.max - T.avg < 80) return null;
      return { far: Math.round(T.max) + ' mm', usual: Math.round(T.avg) + ' mm', t: T.tmax };
    } },
    { id: 'sink', w: 34, mood: 'hungry', m: 'surface', test: function (T, P) {        // the bedding settled or was eaten down
      if (!P || !isNum(T.avg) || !isNum(P.avg)) return null;
      var d = T.avg - P.avg; if (d < 3 || d >= 15) return null;
      return { drop: Math.round(d) + ' mm' };
    } },
    { id: 'warmhand', w: 46, mood: 'warm', m: 'soil_t', test: function (T) {          // a probe far warmer than its day, briefly: held in a hand
      if (!isNum(T.max) || !isNum(T.avg) || T.max - T.avg < 2) return null;
      return { peak: fmt('soil_t', T.max), usual: fmt('soil_t', T.avg), t: T.tmax };
    } },
    { id: 'soak', w: 36, mood: 'damp', m: 'moist', test: function (T, P) {            // wetter than the day before, clearly
      if (!P || !isNum(T.avg) || !isNum(P.avg) || T.avg - P.avg < 6) return null;
      return { was: fmt('moist', P.avg), now: fmt('moist', T.avg), up: Math.round(T.avg - P.avg) + ' points' };
    } },
    { id: 'dryout', w: 44, mood: 'thirsty', m: 'moist', test: function (T, P) {
      if (!P || !isNum(T.avg) || !isNum(P.avg) || P.avg - T.avg < 6) return null;
      return { was: fmt('moist', P.avg), now: fmt('moist', T.avg), down: Math.round(P.avg - T.avg) + ' points' };
    } },
    { id: 'compost', w: 30, mood: 'warm', m: 'soil_t', test: function (T, P, b, ctx) { // the soil warmer than the air right above it
      var A = b.days && b.days[ctx.today] && b.days[ctx.today].air_t;
      if (!A || !isNum(A.avg) || !isNum(T.avg) || T.avg - A.avg < 0.3 || T.avg - A.avg > 4) return null;
      return { soil: fmt('soil_t', T.avg), air: fmt('air_t', A.avg), by: (T.avg - A.avg).toFixed(1) + '°C' };
    } },
    { id: 'pressure', w: 28, mood: 'sunny', m: 'air_p', test: function (T, P) {       // the barometer moved: weather on the way
      if (!P || !isNum(T.avg) || !isNum(P.avg) || Math.abs(T.avg - P.avg) < 3) return null;
      var up = T.avg > P.avg;
      return { dir: up ? 'up' : 'down', by: Math.round(Math.abs(T.avg - P.avg)) + ' hPa', p: fmt('air_p', T.avg), kind: up ? 'fair' : 'stormy' };
    } }
  ];
  function eventsFor(b, ctx) {
    var out = [];
    if (b.silent) return out;
    EVENTS.forEach(function (E) {
      var T = b.days && b.days[ctx.today] && b.days[ctx.today][E.m];
      if (!T || !T.n || !(News.copy.events || {})[E.id]) return;
      var st = b.s && b.s[E.m] && b.s[E.m].state;
      if (st === 'glitch' || st === 'stopped' || st === 'off') return;
      var v = E.test(T, prevDay(b, E.m, ctx), b, ctx);
      if (!v) return;
      v.team = b.team; v.bin = b.bin != null ? b.bin : '?';
      if (isNum(v.t)) v.when = clock(v.t, ctx);
      out.push({ id: E.id, w: E.w, mood: E.mood, m: E.m, vars: v });
    });
    return out.sort(function (x, y) { return y.w - x.w; });
  }

  /* ---- the building's own weather desk, from every bin at once ---- */
  function building(all, ctx) {
    var live = all.filter(function (b) { return !b.silent; }), lines = [], C = (News.copy.desk || {});
    var change = function (m) {
      var ds = [];
      live.forEach(function (b) { var T = b.days && b.days[ctx.today] && b.days[ctx.today][m], P = prevDay(b, m, ctx); if (T && P && isNum(T.avg) && isNum(P.avg) && T.n >= 6) ds.push(T.avg - P.avg); });
      return ds.length >= 3 ? { n: ds.length, avg: avg(ds), same: ds.filter(function (d) { return Math.sign(d) === Math.sign(avg(ds)); }).length } : null;
    };
    var pick1 = function (list, salt) { return list && list.length ? list[(ctx.dayOfYear + hash(salt)) % list.length] : null; };
    var t = change('soil_t');
    if (t && Math.abs(t.avg) >= 0.3 && t.same >= t.n * 0.7) {
      var tl = pick1(t.avg < 0 ? C.cooler : C.warmer, 'desk-t');
      if (tl) lines.push(fill(tl, { by: Math.abs(t.avg).toFixed(1) + '°C', bins: t.same, of: t.n }));
    }
    var mo = change('moist');
    if (mo && Math.abs(mo.avg) >= 2 && mo.same >= mo.n * 0.6) {
      var ml = pick1(mo.avg > 0 ? C.wetter : C.drier, 'desk-m');
      if (ml) lines.push(fill(ml, { by: Math.round(Math.abs(mo.avg)) + ' points', bins: mo.same, of: mo.n }));
    }
    var p = change('air_p');
    if (p && Math.abs(p.avg) >= 3) { var pl = pick1(p.avg > 0 ? C.pressureUp : C.pressureDown, 'desk-p'); if (pl) lines.push(fill(pl, { by: Math.round(Math.abs(p.avg)) + ' hPa' })); }
    // when the building is coldest: the middle of the bins' coldest moments today
    var lows = live.map(function (b) { var T = b.days && b.days[ctx.today] && b.days[ctx.today].soil_t; return T && T.n >= 24 && isNum(T.tmin) ? T.tmin : null; }).filter(isNum).sort();
    if (lows.length >= 3) { var cl = pick1(C.coldest, 'desk-c'); if (cl) lines.push(fill(cl, { when: clock(lows[Math.floor(lows.length / 2)], ctx), bins: lows.length })); }
    return lines;
  }

  /* one bin's story: {uid, headline, lede, more: [...], quiet, topic, score, mood, art} */
  function binStory(b, ctx) {
    var C = News.copy, shown = METRICS.filter(function (M) { return !M.hidden; });
    if (b.silent) {
      var sv = { team: b.team, bin: b.bin, ago: b.ago || 'a while' };
      return { uid: b.uid, b: b, topic: 'silent', score: WEIGHT.silent, mood: 'missing',
        headline: fill(pick(C.bin.silentHead, b, 'sh', ctx) || '{team} Goes Quiet', sv), lede: fill(pick(C.bin.silent, b, 'sl', ctx) || '{team} has not been heard from.', sv), more: [] };
    }
    var notable = shown.map(function (M) { return b.s[M.k]; }).filter(function (s) { return s.state !== 'off'; })
      .sort(function (x, y) { return (WEIGHT[y.state] || 0) - (WEIGHT[x.state] || 0); });
    var top = notable[0], combo = comboFor(b), more = [];
    var useCombo = combo && (!top || (combo.weight || 50) >= (WEIGHT[top.state] || 0));
    var headline, lede, topic, score, mood;
    if (useCombo) {
      var cv = varsFor(b, top || {}, ctx);
      Object.keys(combo.when).forEach(function (m) { var s = b.s[m]; cv[m] = isNum(s.v) ? fmt(m, s.v) : ''; });
      headline = fill(pick(combo.head, b, 'ch' + combo.id, ctx), cv); lede = fill(pick(combo.story, b, 'cs' + combo.id, ctx), cv);
      topic = 'combo:' + combo.id; score = combo.weight || 50; mood = combo.mood || 'curious';
    } else if (top) {
      var L = C.sensors[top.m] || {}, tv = varsFor(b, top, ctx);
      headline = fill(pick((L.head || {})[top.state], b, 'h' + top.m, ctx) || ('{team}: ' + BY[top.m].label), tv);
      lede = fill(pick((L.story || {})[top.state], b, 's' + top.m, ctx) || '', tv);
      topic = top.m + ':' + top.state; score = WEIGHT[top.state] || 0; mood = MOOD[top.m + ':' + top.state] || MOOD[top.state] || 'happy';
    } else {
      headline = fill(pick(C.bin.nothingHead, b, 'nh', ctx) || 'All Quiet at {team}', { team: b.team }); lede = ''; topic = 'none'; score = 0; mood = 'sleepy';
    }
    // what changed today: the biggest change takes the headline when it beats the sensors' news,
    // otherwise it gets a line; a second change gets a line too
    var evs = eventsFor(b, ctx), CE = C.events || {}, evLines = [];
    // (or when it is the reason for the top sensor's news: a fed bin is a full one, and the feeding is the story)
    var sameNews = evs.length && top && !useCombo && top.m === evs[0].m && BANDS.indexOf(top.state) >= 0;
    if (evs.length && (evs[0].w > score || sameNews)) {
      var e0 = evs.shift(), L0 = CE[e0.id];
      if (headline && lede) evLines.push(lede);          // the sensors' own news follows, a line down
      headline = fill(pick(L0.head, b, 'eh' + e0.id, ctx), e0.vars); lede = fill(pick(L0.story, b, 'es' + e0.id, ctx), e0.vars);
      topic = 'event:' + e0.id; score = e0.w; mood = e0.mood;
    }
    evs.slice(0, 2).forEach(function (e) { var L = CE[e.id]; var line = pick(L.brief, b, 'eb' + e.id, ctx) || pick(L.story, b, 'eb2' + e.id, ctx); if (line) evLines.push(fill(line, e.vars)); });
    // a sentence for each other sensor worth a word; the comfortable ones summed up in one
    var quiet = [], partSaid = {};
    // a part that gives several readings (the air sensor: temperature, humidity, pressure) is one
    // story when it stops or glitches, not three
    if (top && (top.state === 'stopped' || top.state === 'glitch')) partSaid[BY[top.m].part.source + top.state] = true;
    notable.forEach(function (s) {
      if (useCombo && combo.when[s.m]) return;
      if (!useCombo && s === top) return;
      if (s.state === 'stopped' || s.state === 'glitch') {
        var pk = BY[s.m].part.source + s.state; if (partSaid[pk]) return; partSaid[pk] = true;
      }
      if (s.state === 'ok') { quiet.push(BY[s.m].short); return; }
      var L2 = C.sensors[s.m] || {};
      var line = pick((L2.brief || {})[s.state], b, 'b' + s.m, ctx) || pick((L2.story || {})[s.state], b, 'b2' + s.m, ctx);
      if (line) more.push(fill(line, varsFor(b, s, ctx)));
    });
    var quietLine = quiet.length ? fill(pick(C.bin.allQuiet, b, 'aq', ctx) || 'Meanwhile {list}: all fine.', { team: b.team, list: listWords(quiet) }) : '';
    return { uid: b.uid, b: b, headline: headline, lede: lede, more: evLines.concat(more), quiet: quietLine, topic: topic, score: score, mood: mood };
  }
  var MOOD = { xhi: 'hot', hi: 'warm', ok: 'happy', lo: 'cool', xlo: 'cold', stopped: 'missing', glitch: 'confused',
    'moist:xhi': 'soggy', 'moist:hi': 'damp', 'moist:lo': 'thirsty', 'moist:xlo': 'parched', 'air_h:xlo': 'parched', 'air_h:xhi': 'soggy',
    'air_p:xlo': 'stormy', 'air_p:lo': 'stormy', 'air_p:hi': 'sunny', 'air_p:xhi': 'sunny', 'surface:xhi': 'hungry', 'surface:hi': 'hungry', 'surface:lo': 'full', 'surface:xlo': 'full' };
  function listWords(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }

  /* ---- superlatives: for each bin, the one thing it is best at, as widely as it is true ---- */
  var SUPERS = [
    { id: 'warmest', m: 'soil_t', of: 'avg', dir: -1 }, { id: 'coolest', m: 'soil_t', of: 'avg', dir: 1 },
    { id: 'wettest', m: 'moist', of: 'avg', dir: -1 }, { id: 'driest', m: 'moist', of: 'avg', dir: 1 },
    { id: 'steadiest', m: 'soil_t', of: 'swing', dir: 1 }, { id: 'wildest', m: 'soil_t', of: 'swing', dir: -1 },
    { id: 'airwarm', m: 'air_t', of: 'avg', dir: -1 }, { id: 'humid', m: 'air_h', of: 'avg', dir: -1 },
    { id: 'fullest', m: 'surface', of: 'avg', dir: 1 }, { id: 'emptiest', m: 'surface', of: 'avg', dir: -1 },
    { id: 'chatty', of: 'readings', dir: -1 }, { id: 'signal', of: 'rssi', dir: -1 }, { id: 'moiststeady', m: 'moist', of: 'swing', dir: 1 }
  ];
  function superValue(b, sp, ctx) {
    if (b.silent) return null;
    if (sp.of === 'readings') { var t = b.days && b.days[ctx.today], n = 0; if (t) Object.keys(t).forEach(function (k) { n = Math.max(n, t[k].n || 0); }); return n || null; }
    if (sp.of === 'rssi') return b.d && isNum(b.d.rssi) ? b.d.rssi : null;
    var s = b.s[sp.m]; if (!s || BANDS.indexOf(s.state) < 0) return null;
    if (sp.of === 'swing') return s.today && isNum(s.today.max) && s.today.n >= 6 ? s.today.max - s.today.min : null;
    return isNum(s.v) ? s.v : null;
  }
  var SCOPES = [['school', function () { return 'all'; }], ['teacher', function (b) { return b.cls ? 'c:' + b.cls : null; }],
    ['period', function (b) { return b.period != null ? 'p:' + b.period : null; }], ['class', function (b) { return b.cls ? b.cls + '|' + b.period : null; }]];
  /* quirks (news/copy-quirks.js): each picks the one bin in a class that is first by it; only: the
     only bin with exactly that value; show: how the value is written */
  function upText(s) { return s >= 86400 ? Math.floor(s / 86400) + ' day' + (s >= 172800 ? 's' : '') : s >= 3600 ? Math.floor(s / 3600) + ' hours' : Math.floor(s / 60) + ' minutes'; }
  var QUIRKS = [
    { id: 'uptime', dir: -1, v: function (b) { return b.d && isNum(b.d.up) ? b.d.up : null; }, show: upText },
    { id: 'probes2', dir: -1, only: 2, v: function (b) { return b.d && Array.isArray(b.d.probe_temps_c) ? b.d.probe_temps_c.filter(isNum).length : null; } },
    { id: 'namelong', dir: -1, v: function (b) { return b.team ? b.team.length : null; } },
    { id: 'nameshort', dir: 1, v: function (b) { return b.team ? b.team.length : null; } },
    { id: 'binhigh', dir: -1, v: function (b) { return isNum(Number(b.bin)) && b.bin != null ? Number(b.bin) : null; } },
    { id: 'binlow', dir: 1, v: function (b) { return isNum(Number(b.bin)) && b.bin != null ? Number(b.bin) : null; } },
    { id: 'signalweak', dir: 1, v: function (b) { return b.d && isNum(b.d.rssi) ? b.d.rssi : null; } }
  ];
  function superlatives(all, ctx) {
    var out = {};
    SUPERS.forEach(function (sp) {
      SCOPES.forEach(function (sc) {
        var groups = {};
        all.forEach(function (b) { var k = sc[1](b), v = superValue(b, sp, ctx); if (k && v !== null) (groups[k] = groups[k] || []).push([v, b]); });
        Object.keys(groups).forEach(function (k) {
          var g = groups[k]; if (g.length < 3) return;
          g.sort(function (x, y) { return (x[0] - y[0]) * sp.dir; });
          if (g.length > 1 && g[0][0] === g[1][0]) return;            // a tie is nobody's
          var b = g[0][1], cur = out[b.uid];
          var rankScope = SCOPES.findIndex ? SCOPES.findIndex(function (x) { return x[0] === sc[0]; }) : 0;
          if (!cur || rankScope < cur.scopeRank) out[b.uid] = { id: sp.id, scope: sc[0], scopeRank: rankScope, v: g[0][0], m: sp.m, of: g.length };
        });
      });
    });
    // a bin with nothing above still gets one true thing unique to it in its class (a quirk)
    var classes = {};
    all.forEach(function (b) { var k = b.cls ? b.cls + '|' + b.period : 'none'; (classes[k] = classes[k] || []).push(b); });
    Object.keys(classes).forEach(function (k) {
      var g = classes[k].filter(function (b) { return !b.silent; });
      if (g.length < 2) return;
      QUIRKS.forEach(function (q) {
        var vals = g.map(function (b) { return [q.v(b), b]; }).filter(function (x) { return x[0] != null; });
        if (vals.length < 2) return;
        vals.sort(function (a, c) { return (a[0] - c[0]) * q.dir; });
        if (q.only ? vals.filter(function (x) { return x[0] === vals[0][0]; }).length !== 1 || vals[0][0] !== q.only : vals[0][0] === vals[1][0]) return;
        var b = vals[0][1];
        if (!out[b.uid]) out[b.uid] = { id: q.id, scope: 'class', scopeRank: 9, v: q.show ? q.show(vals[0][0]) : vals[0][0], m: null, of: g.length, quirk: true };
      });
    });
    Object.keys(out).forEach(function (uid) {
      var x = out[uid], b = all.filter(function (y) { return y.uid === uid; })[0];
      var lines = (News.copy.supers || {})[x.id] || [];
      var where = { school: 'in the whole school', teacher: !b.cls ? 'among its classmates' : /^Class [A-Z]$/.test(b.cls) ? 'across ' + b.cls : 'in all of ' + b.cls + '\'s classes', period: 'in period ' + b.period, class: 'in its class' }[x.scope];
      if (x.quirk && b.cls) where = 'in its class';
      if (x.quirk && !b.cls) where = 'among the unclaimed bins';
      x.text = fill(pick(lines, b, 'sup' + x.id, ctx) || '{team} is the {id} {where}.', { team: b.team, bin: b.bin, where: where, v: x.m ? fmt(x.m, x.v) : String(x.v), of: x.of, id: x.id });
    });
    return out;
  }

  /* ---- the papers ---- */
  /* which paper (name, look) a class gets: a steady choice by its key, no two classes sharing one */
  function paperFor(key, allKeys) {
    var P = News.copy.papers || [];
    if (!P.length) return { name: 'The Daily Worm', theme: 'classic', tag: '' };
    var taken = {}, order = allKeys.slice().sort(function (a, b) { return (hash(a) - hash(b)) || a.localeCompare(b); });
    var mine = null;
    order.forEach(function (k) {
      var i = hash('paper|' + k) % P.length, tries = 0;
      while (taken[i] && tries++ < P.length) i = (i + 1) % P.length;
      taken[i] = true;
      if (k === key) mine = P[i];
    });
    return mine || P[0];
  }

  /* Breaking news: something that just happened and matters (a sensor stopped, an extreme, a bin gone quiet) */
  function breaking(stories, ctx) {
    return stories.filter(function (st) { return st.score >= 65; }).slice(0, 3).map(function (st) {
      return fill(pick(News.copy.bin.breaking, st.b, 'brk', ctx) || 'BREAKING: {headline}', { headline: st.headline, team: st.b.team });
    });
  }

  function pickFiller(name, ctx, salt) { var L = (News.copy.fillers || {})[name]; return L && L.length ? L[(ctx.dayOfYear * 7 + hash(salt || name)) % L.length] : null; }
  function fillers(key, bins, ctx) {
    var F = News.copy.fillers || {}, out = {};
    ['fact', 'classified', 'correction', 'letter', 'joke', 'tip', 'recipe', 'sport', 'poll', 'quote', 'weather', 'lost', 'help', 'ad', 'gossip', 'history', 'haiku', 'science', 'experiment', 'comic', 'puzzle', 'biojoke', 'cartoon'].forEach(function (n, i) {
      var L = F[n]; if (!L || !L.length) return;
      out[n] = [0, 1, 2].map(function (j) { return L[(ctx.dayOfYear * 3 + j + hash(key + n)) % L.length]; })
        .filter(function (x, j, a) { return a.indexOf(x) === j; });
    });
    out.horoscope = (F.signs || []).map(function (sign, i) {
      var L = F.horoscope || []; return { sign: sign, text: L.length ? L[(ctx.dayOfYear + i * 5 + hash(key)) % L.length] : '' };
    });
    return out;
  }

  /* the paper of one class (or of every bin: World Worm) */
  function paper(opts) {
    var ctx = opts.ctx, all = opts.all, bins = opts.bins, key = opts.key;
    var stories = bins.map(function (b) { return binStory(b, ctx); });
    var sup = opts.supers || superlatives(all, ctx);
    stories.forEach(function (st) { st.super = sup[st.uid] || null; if (st.super) st.score += st.super.scope === 'school' ? 20 : st.super.scope === 'class' ? 6 : 12; });
    stories.sort(function (a, b) { return (b.score - a.score) || ((hash(a.uid + ctx.today) % 97) - (hash(b.uid + ctx.today) % 97)); });
    return { key: key, paper: opts.world ? (News.copy.world.paper || { name: 'The World Worm', theme: 'world', tag: '' }) : paperFor(key, opts.keys || [key]),
      date: ctx.today, weekday: ctx.weekday, friday: ctx.weekday === 5, cover: stories[0] || null, stories: stories.slice(1), all: stories,
      breaking: breaking(stories, ctx), fillers: fillers(key, bins, ctx), supers: sup, desk: building(all, ctx) };
  }

  /* World Worm: 5 to 10 bins from every class, the best and those that need a hand */
  function world(opts) {
    var p = paper({ ctx: opts.ctx, all: opts.all, bins: opts.all, key: 'world', world: true, supers: opts.supers });
    var good = p.all.filter(function (s) { return s.super && s.score < 65; }).slice(0, 5);
    var hand = p.all.filter(function (s) { return s.score >= 65; }).slice(0, 5);
    var picked = good.concat(hand);
    if (picked.length < 5) p.all.forEach(function (s) { if (picked.length < 5 && picked.indexOf(s) < 0) picked.push(s); });
    p.good = good; p.hand = hand; p.picked = picked.slice(0, 10);
    p.cover = hand[0] || good[0] || p.cover;
    return p;
  }

  /* the context of a day: now, weekday, which day is today / yesterday, thresholds */
  function context(o) {
    var now = o.now, tz = o.tz || 'America/New_York';
    var wd = 0, doy = 0;
    try {
      var name = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(now * 1000));
      wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(name);
    } catch (e) { wd = new Date(now * 1000).getDay(); }
    if (o.today) { var p = o.today.split('-').map(Number); doy = Math.floor((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(p[0], 0, 0)) / 86400000); }
    return { now: now, tz: tz, weekday: wd, dayOfYear: doy, today: o.today, yday: o.yday, thresholds: o.thresholds };
  }

  News.METRICS = METRICS; News.BY = BY; News.GLITCH = GLITCH;
  News.hash = hash; News.fill = fill; News.pick = pick; News.fmt = fmt; News.valueNow = valueNow; News.band = band;
  News.sensorState = sensorState; News.statesFor = statesFor; News.binStory = binStory; News.superlatives = superlatives;
  News.paperFor = paperFor; News.paper = paper; News.eventsFor = eventsFor; News.building = building; News.EVENTS = EVENTS; News.world = world; News.context = context; News.comboFor = comboFor;
  if (typeof module !== 'undefined' && module.exports) module.exports = News;
})(typeof window !== 'undefined' ? window : globalThis);
