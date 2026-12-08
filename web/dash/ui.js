/* Wormhole: the site's own hover card and question box, on every page (the dashboard, the
   Bluetooth page, the wall skins). The site's rule: hovering tells more, a click takes you there.

   Hover card: anything with data-tip (and data-tip-title, data-tip-foot) shows the site's card in
   place of the browser's small grey tooltip: a title, a sentence or two, "• " lines as a list.
   An element with a plain title="" gets the same card: its title moves into data-tip the first
   time it is hovered or focused (before the browser would show its own), so no page needs to be
   written for it. Shown on hover and on keyboard focus; gone on leaving, scrolling or Esc.

   Question box: WormUI.ask(text, opts) -> Promise<true|false>, WormUI.tell(text, opts) -> Promise,
   WormUI.askText(text, value, opts) -> Promise<string|null>. opts: title, ok, cancel, warn. Text is
   plain; a blank line starts a paragraph. Esc, or a click outside the box, is "no".
   window.Worm = the same three (msg.js and shows.js use them when they are there). */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function $(sel, root) { return (root || document).querySelector(sel); }

  var tipEl = null, tipFor = null;
  function tipHide() { if (tipEl) tipEl.hidden = true; tipFor = null; }
  function tipShow(a) {
    if (!tipEl) { tipEl = el('div', 'tipcard'); tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true; document.body.appendChild(tipEl); }
    var lines = String(a.getAttribute('data-tip') || '').split('\n'), items = lines.filter(function (l) { return /^• /.test(l); }), text = lines.filter(function (l) { return !/^• /.test(l) && l.trim(); });
    var foot = a.getAttribute('data-tip-foot');
    tipEl.innerHTML = (a.getAttribute('data-tip-title') ? '<h4>' + esc(a.getAttribute('data-tip-title')) + '</h4>' : '') +
      text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      (items.length ? '<ul>' + items.map(function (t) { return '<li>' + esc(t.slice(2)) + '</li>'; }).join('') + '</ul>' : '') +
      (foot ? '<p class="tipfoot">' + esc(foot) + '</p>' : '');
    tipEl.hidden = false; tipFor = a;
    var r = a.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.bottom + 8 + h > window.innerHeight && r.top - 8 - h > 0 ? r.top - 8 - h : r.bottom + 8;
    tipEl.style.left = Math.round(x + window.scrollX) + 'px'; tipEl.style.top = Math.round(y + window.scrollY) + 'px';
  }
  /* a plain title="" becomes a card: the text moves to data-tip (the first line, when it is short,
     is the title); an element whose only name was its title keeps it as aria-label */
  function adopt(a) {
    var t = a.getAttribute('title');
    if (!t || a.tagName === 'IFRAME' || a.hasAttribute('data-tip')) return;
    a.removeAttribute('title');
    if (!a.getAttribute('aria-label') && !(a.textContent || '').trim()) a.setAttribute('aria-label', t);
    a.setAttribute('data-tip', t);
  }
  function target(ev) {
    var t = ev.target; if (!t || !t.closest) return null;
    var titled = t.closest('[title]'); if (titled && !(titled.closest('[data-tip]') && titled.closest('[data-tip]') !== titled && titled.contains(titled.closest('[data-tip]')))) adopt(titled);
    return t.closest('[data-tip]');
  }
  document.addEventListener('mouseover', function (ev) { var a = target(ev); if (a) { if (a !== tipFor) tipShow(a); } else if (tipFor) tipHide(); });
  document.addEventListener('focusin', function (ev) { var a = target(ev); if (a) tipShow(a); });
  document.addEventListener('focusout', tipHide);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') tipHide(); });
  window.addEventListener('scroll', tipHide, true);
  document.addEventListener('click', function () { setTimeout(function () { if (tipFor && !document.contains(tipFor)) tipHide(); }, 0); });

  var WORM_ART = '<svg class="wormart" viewBox="0 0 140 44" aria-hidden="true"><path class="soil" d="M2 38 H138"/>' +
    '<g class="wworm"><path class="wbody" d="M14 31 q11 -20 22 0 t22 0 t22 0 t22 -2"/><circle class="whead" cx="104" cy="27" r="8"/>' +
    '<circle class="weye" cx="102" cy="25" r="1.7"/><circle class="weye" cx="108" cy="25" r="1.7"/><path class="wsmile" d="M101 29.5 q4 3.5 8 0"/></g></svg>';
  function wormBox(o) {
    return new Promise(function (resolve) {
      var d = el('dialog', 'wormbox' + (o.warn ? ' warn' : ''));
      var paras = String(o.text || '').split(/\n\s*\n/).map(function (t) { return '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>'; }).join('');
      d.innerHTML = '<form method="dialog">' + WORM_ART + '<h3>' + esc(o.title || '') + '</h3><div class="wb-text">' + paras + '</div>' +
        (o.input !== undefined ? '<input type="' + (o.secret ? 'password' : 'text') + '" id="wb-in" autocomplete="off" value="' + esc(o.input || '') + '">' : '') +
        '<div class="wb-actions"><button value="yes" class="btn" id="wb-yes">' + esc(o.ok || 'OK') + '</button>' +
        (o.cancel ? '<button value="no" class="btn ghost" id="wb-no">' + esc(o.cancel) + '</button>' : '') + '</div></form>';
      document.body.appendChild(d);
      d.addEventListener('click', function (ev) { if (ev.target === d) d.close('no'); });
      d.addEventListener('close', function () {
        var yes = d.returnValue === 'yes', inp = $('#wb-in', d), v = o.input !== undefined ? (yes ? inp.value : null) : yes;
        d.remove(); resolve(v);
      });
      tipHide();
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      var first = $('#wb-in', d) || $('#wb-yes', d); if (first) { first.focus(); if (first.select) first.select(); }
    });
  }
  function ask(text, o) { o = o || {}; return wormBox({ text: text, title: o.title || (o.warn ? 'Hold on a moment' : 'Shall we?'), ok: o.ok || 'Yes, go ahead', cancel: o.cancel || 'Not now', warn: o.warn }); }
  function tell(text, o) { o = o || {}; return wormBox({ text: text, title: o.title || 'Just so you know', ok: o.ok || 'Got it', warn: o.warn }); }
  function askText(text, value, o) { o = o || {}; return wormBox({ text: text, title: o.title || 'One thing first', ok: o.ok || 'OK', cancel: o.cancel || 'Never mind', input: value || '', secret: o.secret }); }

  window.WormUI = { tipHide: tipHide, tipFor: function () { return tipFor; }, ask: ask, tell: tell, askText: askText };
  window.Worm = { ask: ask, tell: tell, askText: askText };
})();
