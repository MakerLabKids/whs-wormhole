/* The newspaper page: /news (a class's paper or the World Worm) and /news/bin/<uid> (one bin's
   whole story, with its week). Draws what news/engine.js decides, with news/art.js pictures.

   Which paper opens (the human's rule):
     a signed-in team: its own class's paper; a signed-in teacher: their first period's;
     anyone else: the paper they last read on this browser, else the World Worm.
   The choice is in the address (/news/c/<class>, /news/world) so a paper can be linked and printed.
   Each paper opened is counted (POST /api/hit: by page and paper, never by person). */
(function (root) {
  'use strict';
  var News = root.News;
  var LAST = 'news.last', DIGEST_TTL = 10 * 60 * 1000;
  var cache = { th: null, digest: null, at: 0, pending: null };
  var UNCLAIMED = 'unclaimed';

  var REPORTERS = ['Wendy Wriggle, Chief Soil Correspondent', 'Gary Gizzard, Weather Desk', 'Cassie Castings, Investigations', 'Sid Setae, Science Editor',
    'Clementine Cocoon, Society Pages', 'Herb Humus, Senior Reporter', 'Polly Peel, Food Critic', 'Dr. Lumbricus, Our Man Underground', 'Tess Tunnel, Field Reporter',
    'Morris Mucus, Sports Desk', 'Bea Burrow, Night Editor', 'Vera Vermis, Foreign Desk (the Other Bins)'];

  function hash(s) { return News.hash(s); }
  function pick(list, salt) { return list[hash(salt) % list.length]; }

  function load(env) {
    if (cache.pending) return cache.pending;
    var fresh = cache.digest && Date.now() - cache.at < DIGEST_TTL;
    if (fresh && cache.th) return Promise.resolve();
    var th = cache.th ? Promise.resolve(cache.th) : fetch('/news/thresholds.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return { metrics: {} }; });
    if (!cache.features) cache.features = fetch('/news/art/features.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { features: [] }; })
      .then(function (j) { cache.featureList = (j && Array.isArray(j.features) ? j.features : []).filter(function (f) { return f && f.file && Array.isArray(f.moods); }); }).catch(function () { cache.featureList = []; });
    var dg = env.api('/api/news').catch(function () { return null; });
    cache.pending = Promise.all([th, dg, cache.features]).then(function (r) { cache.th = r[0]; if (r[1] && r[1].bins) cache.digest = r[1]; cache.at = Date.now(); cache.pending = null; });
    return cache.pending;
  }

  /* the bins as the engine wants them, from the wall's live data and the day summaries */
  function bins(env) {
    var S = env.S, dg = cache.digest;
    return Object.keys(S.bins).map(function (uid) {
      var e = S.bins[uid], d = e.d || {}, n = e.bin != null ? e.bin : (d.bin || {}).bin, c = n != null ? (S.classes || {})[n] : null;
      return { uid: uid, bin: n, team: (c && c.team) || e.team || (d.bin || {}).team || e.name || d.name || 'Bin ' + (n != null ? n : '?'),
        cls: c ? c.cls : null, period: c ? c.period : null, group: c ? c.group : null, edge: e.edge, ts: e.ts, d: d,
        parts: Array.isArray(d.parts) ? d.parts : [], partsHad: S.partsHad ? (S.partsHad[uid] || []) : null,
        days: dg && dg.bins ? dg.bins[uid] || {} : {}, ago: isFinite(e.ts) ? env.ago(e.ts).replace(/ ago$/, '') : 'a long time' };
    });
  }
  function groupsOf(list) {
    var by = {};
    list.forEach(function (b) { var k = b.cls ? b.cls + '|' + b.period : UNCLAIMED; (by[k] = by[k] || []).push(b); });
    var keys = Object.keys(by).filter(function (k) { return k !== UNCLAIMED; }).sort(function (a, b) {
      var pa = a.split('|'), pb = b.split('|'); return pa[0].localeCompare(pb[0]) || (Number(pa[1]) - Number(pb[1]));
    });
    return { by: by, keys: keys };
  }
  function label(key) { if (key === 'world') return 'every class'; if (key === UNCLAIMED) return 'bins in no class yet'; var p = key.split('|'); return p[0] + ', period ' + p[1]; }
  function paperOf(key, keys) { return key === 'world' ? News.copy.world.paper : key === UNCLAIMED ? News.copy.unclaimed : News.paperFor(key, keys); }

  /* the paper to open: the address, else the human's rule */
  function chooseKey(env, r, g, list) {
    if (r.key) return r.key;
    var me = env.S.me || {};
    if (me.ok && me.role === 'team' && me.team && me.team.bin != null) {
      var mine = list.filter(function (b) { return b.bin === me.team.bin; })[0];
      if (mine) return mine.cls ? mine.cls + '|' + mine.period : UNCLAIMED;
    }
    if (me.ok && me.role === 'teacher') {
      var name = (me.team && me.team.name) || me.first_name || '';
      var k = g.keys.filter(function (x) { return x.split('|')[0] === name; })[0];
      if (k) return k;
    }
    var last = null; try { last = localStorage.getItem(LAST); } catch (e) { }
    if (last && (last === 'world' || g.by[last])) return last;
    return 'world';
  }

  function ctxNow(env) {
    var dg = cache.digest;
    return News.context({ now: env.nowS(), today: dg ? dg.today : null, yday: dg && dg.days ? dg.days[1] : null, thresholds: cache.th || { metrics: {} }, tz: dg ? dg.tz : undefined });
  }

  /* ---------------------------------------------------------------- drawing */
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dateLine(ctx) {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: ctx.tz, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(ctx.now * 1000)); } catch (e) { return ''; }
  }
  /* a top story's picture: a feature picture that fits its mood (news/art/features.json), else layered art */
  function picture(st, ctx, feature) {
    var mood = st.mood || 'happy', fits = feature ? (cache.featureList || []).filter(function (f) { return f.moods.indexOf(mood) >= 0; }) : [];
    // one in the paper's own style first (news/art/PROMPTS-STYLES.md), else one in any style
    var own = fits.filter(function (f) { return f.style === curStyle[0]; });
    if (own.length) fits = own;
    if (fits.length) {
      var f = fits[hash(st.uid + ctx.today) % fits.length];
      return '<img class="np-feature" src="/news/art/features/' + encodeURIComponent(f.file) + '" alt="' + E(f.alt || st.headline) + '" loading="lazy">';
    }
    return News.art(mood, st.uid + ctx.today, { label: st.headline, style: curStyle[0], text: st.headline + ' ' + st.lede, used: pageArt });
  }
  /* the paper being drawn: its picture styles (its stories, its comics and corners), and what its
     pictures have used so far (no background, worm or object twice while there is another) */
  var curStyle = ['cartoon', 'stick'], pageArt = News.art.page ? News.art.page() : null;
  function storyHTML(st, ctx, opts) {
    opts = opts || {};
    var art = opts.art ? '<div class="np-art">' + picture(st, ctx, opts.feature) + '</div>' : '';
    var byline = opts.byline ? '<div class="np-byline">By ' + E(pick(REPORTERS, st.uid + ctx.today)) + '</div>' : '';
    var sup = st.super ? '<div class="np-super">★ ' + E(st.super.text) + '</div>' : '';
    var more = st.more && st.more.length ? ' ' + st.more.map(E).join(' ') : '';
    return '<article class="np-story' + (opts.cls ? ' ' + opts.cls : '') + '" data-uid="' + E(st.uid) + '" tabindex="0" role="link" aria-label="' + E(st.headline) + ': read more">' +
      (opts.kicker ? '<div class="np-kicker">' + E(opts.kicker) + '</div>' : '') +
      '<h' + (opts.h || 3) + ' class="np-head">' + E(st.headline) + '</h' + (opts.h || 3) + '>' + byline + art +
      '<p class="np-lede">' + E(st.lede) + more + (st.quiet ? ' ' + E(st.quiet) : '') + '</p>' + sup +
      '<div class="np-more">Read the whole story ›</div></article>';
  }
  function weatherBox(list, ctx) {
    var ps = list.map(function (b) { return News.valueNow('air_p', b.d); }).filter(isFinite), ts = list.map(function (b) { return News.valueNow('air_t', b.d); }).filter(isFinite);
    var med = function (xs) { xs = xs.slice().sort(function (a, b) { return a - b; }); return xs.length ? xs[Math.floor(xs.length / 2)] : null; };
    var p = med(ps), t = med(ts), w = (News.copy.fillers.weather || []);
    return '<div class="np-ear"><b>WEATHER</b>' + (t != null ? E(t.toFixed(1)) + ' °C in the bins' : 'Dark and damp below ground') +
      (p != null ? '<br>Barometer ' + Math.round(p) + ' hPa' + (p < 1005 ? ': stormy' : p > 1022 ? ': fair' : ': steady') : '') +
      (w.length ? '<br><i>' + E(w[(ctx.dayOfYear + 3) % w.length]) + '</i>' : '') + '</div>';
  }
  // the building's own weather, from every bin's day (engine.js building): real, so it goes first
  function deskHTML(lines) {
    return lines && lines.length ? '<section class="np-box np-desk"><h4>Weather Desk</h4>' + lines.map(function (x) { return '<p>' + E(x) + '</p>'; }).join('') + '</section>' : '';
  }
  function fillersHTML(f, list, key) {
    var box = function (title, items, cls) { return items && items.length ? '<section class="np-box ' + (cls || '') + '"><h4>' + title + '</h4>' + items.map(function (x) { return '<p>' + E(x) + '</p>'; }).join('') + '</section>' : ''; };
    var signs = (News.copy.fillers.signs || []), hs = '';
    if (signs.length) {
      var shown = {}; list.slice(0, 12).forEach(function (b) { var i = (Number(b.bin) || hash(b.uid)) % signs.length; if (!shown[i]) shown[i] = b.team; else shown[i] += ', ' + b.team; });
      var h = f.horoscope || [];
      hs = '<section class="np-box np-horo"><h4>Wormoscopes</h4>' + Object.keys(shown).slice(0, 6).map(function (i) {
        return '<p><b>' + E(signs[i]) + '</b> <span class="np-small">(' + E(shown[i]) + ')</span>: ' + E((h[i] || {}).text || '') + '</p>'; }).join('') + '<p class="np-small">Your sign comes from your bin\'s number.</p></section>';
    }
    return box('Did You Know?', (f.fact || []).slice(0, 2), 'np-fact') + box('Ask Wormy', (f.help || []).slice(0, 1)) + hs +
      box('Classifieds', (f.classified || []).slice(0, 3), 'np-class') + box('Letters to the Editor', (f.letter || []).slice(0, 2)) +
      box('Corrections', (f.correction || []).slice(0, 1), 'np-corr') + box('Today\'s Menu', (f.recipe || []).slice(0, 1)) + box('Sports', (f.sport || []).slice(0, 2)) +
      box('Worm Wisdom', (f.quote || []).slice(0, 1), 'np-quote') + box('Reader Poll', (f.poll || []).slice(0, 1)) + box('Top Tip', (f.tip || []).slice(0, 1)) +
      box('Lost &amp; Found', (f.lost || []).slice(0, 1)) + box('Joke Corner', (f.joke || []).slice(0, 2)) + gossip(f, list) +
      box('This Day in Worm History', (f.history || []).slice(0, 1)) + box('Haiku Corner', (f.haiku || []).slice(0, 1), 'np-haiku') + box('Ask the Scientist', (f.science || []).slice(0, 1)) +
      box('Experiment of the Week', (f.experiment || []).slice(0, 1)) + puzzle(f) +
      ((f.ad || [])[0] ? '<section class="np-box np-ad"><p>' + E(f.ad[0]) + '</p></section>' : '');
  }
  /* gossip names two of the paper's own teams */
  function gossip(f, list) {
    var g = (f.gossip || [])[0]; if (!g || list.length < 2) return '';
    var i = hash(g) % list.length, j = (i + 1 + hash(g + 'b') % (list.length - 1)) % list.length;
    return '<section class="np-box np-gossip"><h4>Overheard in the Bin</h4><p>' + E(g.replace(/\{a\}/g, list[i].team).replace(/\{b\}/g, list[j].team)) + '</p></section>';
  }
  /* the comics page: a single-panel cartoon (a picture in the paper's second style), the Wormy &
     Gizzard strip (each panel with its own little picture), and worm and biology jokes */
  function funnies(f, ctx, key) {
    var strip = (f.comic || [])[0], cart = (f.cartoon || [])[0], jokes = (f.biojoke || []).slice(0, 3), st2 = curStyle[1] || 'stick';
    if (!strip && !cart && !jokes.length) return '';
    var moods = ['curious', 'confused', 'happy'];
    // the strip's panels share one scene on purpose (frames of one comic); each panel shows what its words mention
    var strScene = strip ? News.art.scene('curious', 'strip' + key + ctx.today, { text: strip.join(' '), used: pageArt }) : null;
    return '<section class="np-funnies"><h2 class="np-section">The Funnies</h2><div class="np-funrow">' +
      (cart ? '<figure class="np-cartoon"><div class="np-art">' + News.art(cart.mood, 'cartoon' + key + ctx.today, { style: st2, label: cart.text, text: cart.text, used: pageArt }) + '</div><figcaption>' + E(cart.text) + '</figcaption></figure>' : '') +
      (jokes.length ? '<div class="np-jokes"><h4>Biology Jokes</h4>' + jokes.map(function (j) { return '<p>' + E(j) + '</p>'; }).join('') + '</div>' : '') + '</div>' +
      (strip ? '<div class="np-strip"><h4>Wormy &amp; Gizzard</h4><div class="np-panels">' + strip.map(function (p, i) {
        return '<div class="np-panel"><div class="np-panelart">' + News.art(moods[i % 3], 'strip' + key + ctx.today + i, { style: st2, scene: strScene, text: p, used: pageArt }) + '</div><p>' + E(p) + '</p></div>'; }).join('') + '</div></div>' : '') +
      '</section>';
  }
  function puzzle(f) {
    var p = (f.puzzle || [])[0]; if (!p) return '';
    return '<section class="np-box"><h4>Word Wriggle</h4><p>Unscramble: <b class="np-scramble">' + E(p[0]) + '</b></p><details><summary class="np-small">answer</summary><p>' + E(p[1]) + '</p></details></section>';
  }
  /* Friday (and the weekend): the week in review, from the day summaries */
  function weekHTML(list, ctx) {
    var dg = cache.digest; if (!dg || !dg.days) return '';
    var days = dg.days.slice(0, 7), rows = [];
    function weekAvg(b, m) { var s = 0, n = 0; days.forEach(function (d) { var x = b.days[d] && b.days[d][m]; if (x && x.n) { s += x.avg * x.n; n += x.n; } }); return n ? s / n : null; }
    function weekReadings(b) { var n = 0; days.forEach(function (d) { var x = b.days[d]; if (x) n = n + Math.max.apply(null, [0].concat(Object.keys(x).map(function (k) { return x[k].n || 0; }))); }); return n; }
    function best(f, dir, fmt, line) {
      var xs = list.map(function (b) { return [f(b), b]; }).filter(function (x) { return x[0] != null && isFinite(x[0]) && x[0] > 0; }).sort(function (a, b) { return (a[0] - b[0]) * dir; });
      if (xs.length >= 2) rows.push(line.replace('{team}', E(xs[0][1].team)).replace('{v}', fmt(xs[0][0])));
    }
    best(function (b) { return weekAvg(b, 'soil_t'); }, -1, function (v) { return v.toFixed(1) + ' °C'; }, '<b>Warmest week:</b> {team}, averaging {v} in the bedding.');
    best(function (b) { return weekAvg(b, 'soil_t'); }, 1, function (v) { return v.toFixed(1) + ' °C'; }, '<b>Coolest week:</b> {team} at {v}. Steady and sensible.');
    best(function (b) { return weekAvg(b, 'moist'); }, -1, function (v) { return Math.round(v) + ' %'; }, '<b>Dampest week:</b> {team} ({v} moisture on average).');
    best(function (b) { return weekAvg(b, 'moist'); }, 1, function (v) { return Math.round(v) + ' %'; }, '<b>Driest week:</b> {team} ({v}). Spray bottle, anyone?');
    best(function (b) { return weekReadings(b); }, -1, function (v) { return String(v); }, '<b>Most reliable reporter:</b> {team}, with {v} readings this week.');
    if (!rows.length) rows.push('A full week of records appears here once the bins have a week of history.');
    return '<section class="np-week"><h2>The Week in Review</h2><p class="np-small">Friday edition: the records from the last seven days.</p><ul>' + rows.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul></section>';
  }

  function pickerHTML(g, key, keys) {
    var opt = function (k, txt) { return '<option value="' + E(k) + '"' + (k === key ? ' selected' : '') + '>' + E(txt) + '</option>'; };
    return '<label class="sr-only" for="np-pick">which paper</label><select id="np-pick">' + opt('world', 'The World Worm · every class') +
      g.keys.map(function (k) { return opt(k, paperOf(k, keys).name + ' · ' + label(k)); }).join('') + (g.by[UNCLAIMED] ? opt(UNCLAIMED, News.copy.unclaimed.name + ' · ' + label(UNCLAIMED)) : '') + '</select>';
  }

  function paperHTML(env, key, list, g, ctx) {
    var keys = g.keys, sup = News.superlatives(list, ctx), mine = key === 'world' ? list : (g.by[key] || []);
    var P, body;
    pageArt = News.art.page();          // a fresh memory for each paper drawn
    if (key === 'world') {
      P = News.world({ ctx: ctx, all: list, supers: sup });
      curStyle = P.paper.art || ['cartoon', 'stick'];
      var W = News.copy.world, intro = W.intro[(ctx.dayOfYear) % W.intro.length];
      var round = keys.map(function (k) {
        var pp = News.paper({ ctx: ctx, all: list, bins: g.by[k], key: k, keys: keys, supers: sup });
        return pp.cover ? '<li><a href="/news/c/' + encodeURIComponent(k) + '"><b>' + E(paperOf(k, keys).name) + '</b></a> (' + E(label(k)) + '): ' + E(pp.cover.headline) + '</li>' : '';
      }).join('');
      body = (P.cover ? storyHTML(P.cover, ctx, { cls: 'np-cover', h: 2, art: true, byline: true, feature: true }) : '') +
        '<p class="np-intro">' + E(intro) + '</p>' +
        (P.good.length ? '<h2 class="np-section">' + E(W.good[ctx.dayOfYear % W.good.length]) + '</h2><div class="np-grid">' + P.good.filter(function (s) { return s !== P.cover; }).map(function (s, i) { return storyHTML(s, ctx, { art: i < 2 }); }).join('') + '</div>' : '') +
        (P.hand.length ? '<h2 class="np-section np-hand">' + E(W.hand[ctx.dayOfYear % W.hand.length]) + '</h2><div class="np-grid">' + P.hand.filter(function (s) { return s !== P.cover; }).map(function (s, i) { return storyHTML(s, ctx, { art: i < 2 }); }).join('') + '</div>' : '') +
        (round ? '<h2 class="np-section">Around the Classes</h2><ul class="np-round">' + round + '</ul>' : '');
    } else {
      P = News.paper({ ctx: ctx, all: list, bins: mine, key: key, keys: keys, supers: sup });
      if (key === UNCLAIMED) P.paper = News.copy.unclaimed;
      curStyle = P.paper.art || ['cartoon', 'stick'];
      body = (P.cover ? storyHTML(P.cover, ctx, { cls: 'np-cover', h: 2, art: true, byline: true, feature: true, kicker: P.cover.score >= 65 ? 'Top story' : 'Today' }) : '<p>No bins in this paper yet.</p>') +
        '<div class="np-grid">' + P.stories.map(function (s, i) { return storyHTML(s, ctx, { art: i < 3 || s.score >= 65 }); }).join('') + '</div>';
    }
    var paper = P.paper, fri = ctx.weekday === 5 || ctx.weekday === 6 || ctx.weekday === 0;
    var breaking = P.breaking && P.breaking.length ? '<div class="np-breaking" role="note"><b>⚡</b> ' + P.breaking.map(E).join(' <span>•</span> ') + '</div>' : '';
    return '<div class="np theme-' + E(paper.theme) + (fri ? ' np-friday' : '') + '">' +
      '<div class="np-tools">' + pickerHTML(g, key, keys) + ' <button type="button" class="btn sm" id="np-print" data-tip-title="Print this paper" data-tip="A printed page to pin on the classroom wall. Pick a different paper first if you like.">🖨 print</button></div>' +
      '<header class="np-mast">' + weatherBox(mine, ctx) + '<div class="np-title"><div class="np-motto">' + E(paper.motto) + '</div><h1>' + E(paper.name) + '</h1><div class="np-tag">' + E(paper.tag) + '</div></div>' +
      '<div class="np-ear np-right"><b>' + (fri ? 'FRIDAY EDITION' : 'DAILY EDITION') + '</b>' + E(label(key)) + '<br>Price: ' + E(pick(['one banana peel', 'two coffee grounds', 'a handful of cardboard', 'one apple core', 'a crushed eggshell', 'free (but please feed the worms)'], key + ctx.today)) + '</div></header>' +
      '<div class="np-dateline"><span>' + E(dateLine(ctx)) + '</span><span>' + mine.length + ' bin' + (mine.length === 1 ? '' : 's') + ' reporting</span></div>' + breaking +
      '<div class="np-body"><div class="np-main">' + body + funnies(P.fillers || {}, ctx, key) + (fri ? weekHTML(mine, ctx) : '') + '</div><aside class="np-side">' + deskHTML(P.desk) + fillersHTML(P.fillers || {}, mine, key) + '</aside></div>' +
      '<footer class="np-foot">' + E(paper.name) + ' is written by the bins themselves, from their sensors, fresh every day. Click any story for the whole thing.</footer></div>';
  }

  /* one bin's whole story, with its week */
  var STATE_WORDS = { xlo: 'very low', lo: 'low', ok: 'just right', hi: 'high', xhi: 'very high', stopped: 'stopped answering', glitch: 'reading nonsense', off: 'not fitted' };
  function spark(vals, w, h) {
    var xs = vals.filter(function (v) { return v != null; }); if (xs.length < 2) return '';
    var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs), span = hi - lo || 1, step = w / (vals.length - 1), pts = [];
    vals.forEach(function (v, i) { if (v != null) pts.push((i * step).toFixed(1) + ',' + (h - 3 - (v - lo) / span * (h - 6)).toFixed(1)); });
    return '<svg class="np-spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  }
  function binHTML(env, uid, list, g, ctx) {
    var b = list.filter(function (x) { return x.uid === uid; })[0];
    if (!b) return '<div class="np theme-classic"><p>No bin with that name is reporting. <a href="/news">Back to the paper</a></p></div>';
    var key = b.cls ? b.cls + '|' + b.period : UNCLAIMED, keys = g.keys, sup = News.superlatives(list, ctx);
    News.paper({ ctx: ctx, all: list, bins: g.by[key] || [b], key: key, keys: keys, supers: sup });          // (works out b's states in its own class)
    var st = News.binStory(b, ctx); st.super = sup[uid] || null;
    var paper = paperOf(key, keys), days = (cache.digest && cache.digest.days) || [];
    var saidPart = {};
    var secs = News.METRICS.filter(function (M) {
      if (M.hidden || !b.s[M.k] || b.s[M.k].state === 'off') return false;
      // one part's readings (the air sensor's three) that all stopped or glitch: one section
      var st0 = b.s[M.k].state;
      if (st0 === 'stopped' || st0 === 'glitch') { var pk = M.part.source + st0; if (saidPart[pk]) return false; saidPart[pk] = true; }
      return true;
    }).map(function (M) {
      var s = b.s[M.k], L = News.copy.sensors[M.k] || {}, lines = (L.story || {})[s.state] || [];
      var shared = (s.state === 'stopped' || s.state === 'glitch') && News.METRICS.filter(function (X) { return X.part === M.part && !X.hidden; }).length > 1;
      var title = shared ? 'the air sensor (temperature, humidity, pressure)' : M.label;
      var line = lines.length ? News.fill(lines[(ctx.weekday + 3 + hash(uid + M.k)) % lines.length], { team: b.team, bin: b.bin, v: isFinite(s.v) ? News.fmt(M.k, s.v) : '', min: s.today && isFinite(s.today.min) ? News.fmt(M.k, s.today.min) : '', max: s.today && isFinite(s.today.max) ? News.fmt(M.k, s.today.max) : '' }) : '';
      var hist = days.slice().reverse().map(function (d) { var x = b.days[d] && b.days[d][M.k]; return x && x.n ? x.avg : null; });
      var today = s.today && s.today.n ? 'Today: low ' + News.fmt(M.k, s.today.min) + ', high ' + News.fmt(M.k, s.today.max) + ', average ' + News.fmt(M.k, s.today.avg) + '.' : '';
      var weekTxt = hist.filter(function (v) { return v != null; }).length >= 2 ? '<div class="np-hist">' + spark(hist, 140, 34) + '<span class="np-small">the last ' + hist.length + ' days, average each day</span></div>' : '';
      return '<section class="np-sensor np-' + s.state + '"><h3><span class="np-cap">' + E(title) + '</span>: ' + E(STATE_WORDS[s.state] || s.state) + (isFinite(s.v) && s.state !== 'stopped' ? ' <span class="np-small">(' + E(News.fmt(M.k, s.v)) + ')</span>' : '') + '</h3>' +
        '<p>' + E(line) + '</p>' + (today ? '<p class="np-small">' + E(today) + '</p>' : '') + weekTxt + '</section>';
    }).join('');
    var shows = '<section class="np-box np-shows" id="np-shows" hidden><h4>Art From the Bin</h4><div class="np-showgrid"></div><p class="np-small">What this team drew for their bin\'s screen.</p></section>';
    return '<div class="np theme-' + E(paper.theme) + ' np-detail"><div class="np-tools"><a class="btn sm ghost" href="/news/c/' + encodeURIComponent(key) + '">‹ ' + E(paper.name) + '</a> ' +
      '<a class="btn sm ghost" href="/bin/' + encodeURIComponent(uid) + '">this bin\'s readings and graphs ›</a> <button type="button" class="btn sm" id="np-print">🖨 print</button></div>' +
      '<header class="np-mast np-mast-small"><div class="np-title"><h1>' + E(paper.name) + '</h1><div class="np-tag">Special report · ' + E(dateLine(ctx)) + '</div></div></header>' +
      '<div class="np-body"><div class="np-main"><article class="np-story np-cover"><div class="np-kicker">' + E(b.team) + (b.bin != null ? ' · bin ' + E(b.bin) : '') + (b.cls ? ' · ' + E(label(key)) : '') + '</div>' +
      '<h2 class="np-head">' + E(st.headline) + '</h2><div class="np-byline">By ' + E(pick(REPORTERS, uid + ctx.today + 'd')) + '</div>' +
      '<div class="np-art">' + News.art(st.mood || 'happy', uid + ctx.today, { label: st.headline, style: (paper.art || ['cartoon'])[0], text: st.headline + ' ' + st.lede }) + '</div>' +
      '<p class="np-lede">' + E(st.lede) + '</p>' + (st.super ? '<div class="np-super">★ ' + E(st.super.text) + '</div>' : '') + '</article>' +
      '<h2 class="np-section">Sensor by Sensor</h2>' + (secs || '<p>This bin has no sensors reporting.</p>') + '</div>' +
      '<aside class="np-side">' + shows + weekBox(b) + '<section class="np-box"><h4>What To Investigate</h4><p>' + E(investigate(b)) + '</p></section></aside></div></div>';
  }
  /* a bin's week, from the day summaries: its record days */
  function weekBox(b) {
    var days = (cache.digest && cache.digest.days) || [], rows = [];
    function dayName(d) { var p = d.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }); }
    function rec(m, stat, dir, label, unit, dp) {
      var xs = days.map(function (d) { var x = b.days[d] && b.days[d][m]; return x && x.n && isFinite(x[stat]) ? [x[stat], d] : null; }).filter(Boolean);
      if (xs.length < 2) return;
      xs.sort(function (a, c) { return (a[0] - c[0]) * dir; });
      if (Math.abs(xs[0][0] - xs[xs.length - 1][0]) < (dp ? 0.15 : 1)) return;      // every day the same: no record to tell
      rows.push('<b>' + label + ':</b> ' + dayName(xs[0][1]) + ' (' + (dp ? xs[0][0].toFixed(dp) : Math.round(xs[0][0])) + unit + ')');
    }
    rec('soil_t', 'max', -1, 'Warmest moment', ' °C', 1); rec('soil_t', 'min', 1, 'Coolest moment', ' °C', 1);
    rec('moist', 'avg', -1, 'Wettest day', ' %', 0); rec('moist', 'avg', 1, 'Driest day', ' %', 0);
    rec('surface', 'avg', 1, 'Fullest day', ' mm to the surface', 0);
    if (!rows.length) return '';
    return '<section class="np-box"><h4>The Week at ' + E(b.team) + '</h4>' + rows.map(function (r) { return '<p>' + r + '</p>'; }).join('') + '</section>';
  }
  function investigate(b) {
    var worst = News.METRICS.filter(function (M) { return !M.hidden && b.s[M.k]; }).map(function (M) { return b.s[M.k]; }).sort(function (x, y) { return rank(y) - rank(x); })[0];
    function rank(s) { return { stopped: 5, glitch: 4, xhi: 3, xlo: 3, hi: 1, lo: 1 }[s.state] || 0; }
    if (b.silent) return 'Go and look at the bin: is its screen on? Is it plugged in?';
    if (!worst || rank(worst) === 0) return 'Nothing is wrong. Check the bin anyway: feel the bedding, look for cocoons, and see how much food has gone.';
    var M = News.BY[worst.m], air = /^air_/.test(worst.m);
    if (worst.state === 'stopped' && air) return 'The air sensor (temperature, humidity and pressure, all on one chip) stopped. Follow its four wires from the sensor to the board and check every connection.';
    if (worst.state === 'stopped') return 'The ' + M.label + ' sensor stopped. Follow its wire from the sensor to the board and check every connection.';
    if (worst.state === 'glitch') return 'The ' + M.label + ' reading is impossible. Check the sensor is where it should be and its wire is firmly plugged in.';
    return 'The ' + M.label + ' is ' + STATE_WORDS[worst.state] + '. Can you find out why, and what you could change?';
  }

  /* the team's own screen drawings, as pictures */
  function showArt(env, uid, host) {
    env.api('/api/news/art?uid=' + encodeURIComponent(uid)).then(function (j) {
      var files = (j && j.files) || []; if (!files.length || !host) return;
      var grid = host.querySelector('.np-showgrid'); host.hidden = false;
      files.slice(0, 6).forEach(function (f) {
        var c = pbmCanvas(f.data); if (!c) return;
        var fig = document.createElement('figure'); fig.appendChild(c); var cap = document.createElement('figcaption'); cap.textContent = f.name; fig.appendChild(cap); grid.appendChild(fig);
      });
    }).catch(function () { });
  }
  /* a PBM (P4, as the bins' shows are), first frame, as a canvas */
  function pbmCanvas(b64) {
    try {
      var bin = atob(b64), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var p = 0, tok = [];
      function word() { while (p < bytes.length) { var ch = bytes[p]; if (ch === 35) { while (p < bytes.length && bytes[p] !== 10) p++; } else if (ch <= 32) p++; else break; } var s = ''; while (p < bytes.length && bytes[p] > 32) s += String.fromCharCode(bytes[p++]); return s; }
      if (word() !== 'P4') return null;
      var w = Number(word()), h = Number(word()); p++;
      if (!(w > 0 && h > 0 && w <= 256 && h <= 256)) return null;
      var c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'np-pbm';
      var ctx = c.getContext('2d'), img = ctx.createImageData(w, h), row = Math.ceil(w / 8);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var on = (bytes[p + y * row + (x >> 3)] >> (7 - (x & 7))) & 1, o = (y * w + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = on ? 255 : 20; img.data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0); return c;
    } catch (e) { return null; }
  }

  /* ---------------------------------------------------------------- the view */
  News.mountPage = function (main, r, env) {
    var box = document.createElement('div'); box.className = 'np-wrap'; main.appendChild(box);
    var key = null, sig = null, counted = null, dead = false;
    box.innerHTML = '<div class="np theme-classic"><p class="np-loading">Hot off the press…</p></div>';
    function draw(force) {
      if (dead) return;
      var list = bins(env), g = groupsOf(list), ctx = ctxNow(env);
      News.statesFor(list, ctx);
      if (!key) key = chooseKey(env, r, g, list);
      if (key !== 'world' && !r.uid && !g.by[key]) key = 'world';
      var html = r.uid ? binHTML(env, r.uid, list, g, ctx) : paperHTML(env, key, list, g, ctx);
      if (!force && html === sig) return;
      var y = window.scrollY; sig = html; box.innerHTML = html; if (!force) window.scrollTo(0, y);
      if (!r.uid) { try { localStorage.setItem(LAST, key); } catch (e) { } }
      var here = r.uid ? 'bin:' + r.uid : key;
      if (counted !== here) { counted = here; env.hit(r.uid ? '/news/bin/' + r.uid : '/news', r.uid ? '' : key); }
      var pk = box.querySelector('#np-pick'); if (pk) pk.onchange = function () { env.navigate(this.value === 'world' ? '/news/world' : '/news/c/' + encodeURIComponent(this.value)); };
      var pr = box.querySelector('#np-print'); if (pr) pr.onclick = function () { window.print(); };
      if (r.uid) showArt(env, r.uid, box.querySelector('#np-shows'));
    }
    box.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('a,button,select')) return;
      var a = ev.target.closest ? ev.target.closest('.np-story[data-uid]') : null;
      if (a && !r.uid) env.navigate('/news/bin/' + encodeURIComponent(a.getAttribute('data-uid')));
    });
    box.addEventListener('keydown', function (ev) { var a = ev.target.closest ? ev.target.closest('.np-story[data-uid]') : null; if (a && ev.key === 'Enter' && !r.uid) env.navigate('/news/bin/' + encodeURIComponent(a.getAttribute('data-uid'))); });
    load(env).then(function () { draw(true); });
    var timer = setInterval(function () { load(env).then(function () { draw(false); }); }, 60000);
    return { onNow: function () { if (cache.th) draw(false); }, destroy: function () { dead = true; clearInterval(timer); } };
  };
  News.page = { chooseKey: chooseKey, groupsOf: groupsOf, paperOf: paperOf, pbmCanvas: pbmCanvas, _cache: cache };
})(typeof window !== 'undefined' ? window : globalThis);
