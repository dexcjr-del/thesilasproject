/* The Silas Version (TSV) — public-site usage counting (GoatCounter), PUBLIC BUILD ONLY.
   Loaded by the static pages and the public app /app/ together with the self-hosted
   GoatCounter counter script /gc/count.js (vendored copy of https://gc.zgo.at/count.js,
   sha256 792b7abd26c1fb6ae62906833e09a301251e2641816e69e4f95aba518f3fe3f0).
   Beacons go only to https://thesilasproject.goatcounter.com/count.
   What is sent: page paths, virtual chapter paths in the app, search words typed, and
   names of features used (counts only). Never sent: personal note text, highlight or
   bookmark contents, reply emails, feedback/report message text, or any other
   localStorage data. The private offline app does not load this file. */
(function () {
  'use strict';
  if (window.TSVAnalytics) return;

  var IS_APP = !!document.getElementById('silas-data');
  var gcTag = document.querySelector('script[data-goatcounter]');
  var IS_404 = !IS_APP && !!gcTag && /no_onload/.test(gcTag.getAttribute('data-goatcounter-settings') || '');
  var pending = [];

  function gcReady() { return !!(window.goatcounter && typeof window.goatcounter.count === 'function'); }

  function send(vars) {
    if (gcReady()) { try { window.goatcounter.count(vars); } catch (e) {} return; }
    pending.push(vars);
  }
  function flush() {
    if (!gcReady()) return;
    var q = pending; pending = [];
    q.forEach(function (v) { try { window.goatcounter.count(v); } catch (e) {} });
  }
  var flushTimer = setInterval(function () { flush(); if (gcReady()) clearInterval(flushTimer); }, 200);
  setTimeout(function () { clearInterval(flushTimer); }, 20000);

  function event(path, title) {
    if (!path) return;
    send({ path: path, title: title || path, event: true });
  }
  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }
  window.TSVAnalytics = { event: event, isApp: IS_APP };

  function onReady(f) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f, false);
    else f();
  }

  // ---- Page-level pageviews -------------------------------------------------
  // Static pages: GoatCounter's own on-load pageview (canonical path).
  // 404 page: count the missing path instead.
  if (IS_404) {
    onReady(function () {
      function visible() { return !('visibilityState' in document) || document.visibilityState === 'visible'; }
      function go() { send({ path: '404' + location.pathname, title: '404: ' + location.pathname }); }
      if (visible()) go();
      else {
        var f = function () { if (visible()) { document.removeEventListener('visibilitychange', f); go(); } };
        document.addEventListener('visibilitychange', f);
      }
    });
  }

  // ---- Outbound links (static pages and app) --------------------------------
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (!/^https?:$/.test(u.protocol) || u.host === location.host) return;
    event('out:' + u.host.replace(/^www\./, ''), 'Outbound link: ' + u.host);
  }, true);

  // ---- PWA install -----------------------------------------------------------
  window.addEventListener('beforeinstallprompt', function () { event('pwa-install-prompt', 'PWA install prompt shown'); });
  window.addEventListener('appinstalled', function () { event('pwa-installed', 'PWA installed'); });

  // ---- Feedback / report dialog: category only -------------------------------
  var fbCat = '';
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'tsv-fb-form') {
      var sel = document.getElementById('tsv-fb-cat');
      fbCat = slug(sel ? sel.value : '') || 'unknown';
    }
  }, true);
  function watchFeedback() {
    var st = document.getElementById('tsv-fb-status');
    if (!st) { setTimeout(watchFeedback, 1000); return; }
    var last = '';
    new MutationObserver(function () {
      var cls = st.className || '';
      var key = cls + '|' + st.textContent;
      if (key === last) return;
      last = key;
      if (/\bok\b/.test(cls)) event('feedback-sent:' + (fbCat || 'unknown'), 'Report/feedback sent');
      else if (/\berr\b/.test(cls)) event('feedback-failed', 'Report/feedback failed');
    }).observe(st, { attributes: true, childList: true, characterData: true, subtree: true });
  }
  onReady(watchFeedback);

  if (!IS_APP) return;

  // ---- App: one virtual pageview per chapter opened --------------------------
  var lastKey = null, wasReading = false;
  function chapterNow() {
    var reader = document.getElementById('reader');
    if (!reader || reader.style.display === 'none') return null;
    var h = reader.querySelector('.ch-title');
    if (!h) return null;
    var t = h.textContent.trim();
    var m = t.match(/^(.*\S)\s+(\d+)$/);
    if (!m) return null;
    return { name: m[1], ch: m[2], key: m[1] + '|' + m[2] };
  }
  function checkChapter() {
    var c = chapterNow();
    if (!c) { wasReading = false; return; }
    if (!wasReading || c.key !== lastKey) {
      var s = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      send({ path: '/app/' + s + '/' + c.ch, title: c.name + ' ' + c.ch });
    }
    wasReading = true;
    lastKey = c.key;
  }
  var chTimer = null;
  function scheduleChapter() { clearTimeout(chTimer); chTimer = setTimeout(checkChapter, 60); }
  onReady(function () {
    var reader = document.getElementById('reader');
    if (reader) new MutationObserver(scheduleChapter).observe(reader, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    scheduleChapter();
  });

  // ---- App: searches (debounced 1.5 s idle, or Enter; deduped) ---------------
  function normQ(v) { return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60); }
  var searchTimers = {}, lastSearch = {};
  function recordSearch(kind) {
    if (kind === 'text') {
      var inp = document.getElementById('q-input');
      if (!inp) return;
      var q = normQ(inp.value);
      if (q.length < 2) return;
      var res = document.getElementById('q-results');
      var empty = !!res && !res.querySelector('.hit, .jump-banner');
      var key = (empty ? 'e:' : 's:') + q;
      if (lastSearch.text === key) return;
      lastSearch.text = key;
      event((empty ? 'search-empty:' : 'search:') + q, (empty ? 'Search with no results: ' : 'Search: ') + q);
    } else {
      var ci = document.getElementById('conc-input');
      if (!ci) return;
      var cq = normQ(ci.value);
      if (!cq) return;
      var meta = document.getElementById('conc-meta');
      var cempty = !!meta && /^Found 0 matching/.test(meta.textContent.trim());
      var ckey = (cempty ? 'e:' : 's:') + cq;
      if (lastSearch.conc === ckey) return;
      lastSearch.conc = ckey;
      event((cempty ? 'search-empty:concordance:' : 'search:concordance:') + cq, 'Concordance search: ' + cq);
    }
  }
  function armSearch(kind) {
    clearTimeout(searchTimers[kind]);
    searchTimers[kind] = setTimeout(function () { recordSearch(kind); }, 1500);
  }
  document.addEventListener('input', function (e) {
    if (!e.target) return;
    if (e.target.id === 'q-input') armSearch('text');
    else if (e.target.id === 'conc-input') armSearch('conc');
  }, true);
  document.addEventListener('change', function (e) {
    // Search filters changed: re-evaluate after results settle.
    if (e.target && (e.target.id === 'q-state' || e.target.id === 'q-test')) armSearch('text');
    if (e.target && e.target.matches && e.target.matches('input[data-pday]') && e.target.checked) {
      var act = document.querySelector('.plan-card.active[data-plan-id]');
      var pid = act ? slug(act.dataset.planId) : 'unknown';
      event('plan-day:' + pid + ':' + e.target.dataset.pday, 'Plan day marked read');
    }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target) return;
    if (e.target.id === 'q-input') { clearTimeout(searchTimers.text); setTimeout(function () { recordSearch('text'); }, 0); }
    else if (e.target.id === 'conc-input') { clearTimeout(searchTimers.conc); setTimeout(function () { recordSearch('conc'); }, 0); }
  }, true);

  // ---- App: feature use (delegated clicks, counts only) ----------------------
  function later(f) { setTimeout(f, 80); }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el;
    if (t.closest('#btn-conc, #switch-to-conc, #back-to-conc')) { event('concordance-open', 'Concordance opened'); return; }
    el = t.closest('[data-open-lid]');
    if (el) {
      var lid = el.dataset.openLid;
      later(function () {
        var tag = document.querySelector('#panel-view .conc-head .strongs-tag');
        var txt = tag ? tag.textContent.trim() : '';
        if (/^H\d+[a-z]?$/.test(txt)) event('strongs:' + txt, "Strong's lookup " + txt);
        else event('strongs:greek-lemma-' + lid, 'Greek lemma lookup');
      });
      return;
    }
    if (t.closest('#btn-conns')) { event('connections-open', 'Connections opened'); return; }
    el = t.closest('[data-htab="arcs"]');
    if (el) { event('connection-map', 'Connection arc diagram opened'); return; }
    if (t.closest('[data-vn]')) { event('connections-open', 'Verse connections opened'); return; }
    if (t.closest('#btn-living')) {
      later(function () {
        var b = document.getElementById('btn-living');
        var on = b && (b.getAttribute('aria-pressed') === 'true' || b.classList.contains('active'));
        event(on ? 'evidence-on' : 'evidence-off', 'Evidence layer ' + (on ? 'on' : 'off'));
      });
      return;
    }
    if (t.closest('#p2-tts-play')) { event('read-aloud', 'Read-aloud played'); return; }
    el = t.closest('[data-plan-id]');
    if (el) { event('plan-start:' + slug(el.dataset.planId), 'Reading plan selected'); return; }
    if (t.closest('#p2-copy-link')) { event('share:link', 'Share: copy link'); return; }
    if (t.closest('#p2-copy-vtxt')) { event('share:text', 'Share: copy verse text'); return; }
    if (t.closest('#p2-dl-png')) { event('share:png', 'Share: PNG card'); return; }
    if (t.closest('#p2-dl-md')) { event('export:md', 'Export Markdown'); return; }
    if (t.closest('#p2-dl-txt')) { event('export:txt', 'Export plain text'); return; }
    if (t.closest('#p2-print-ch')) { event('export:print', 'Export print'); return; }
    if (t.closest('#p2-export-json')) { event('export:json', 'Export my data (JSON)'); return; }
    el = t.closest('[data-p2-hl]');
    if (el) { if (el.dataset.p2Hl !== 'none') event('highlight-add', 'Highlight added'); return; }
    if (t.closest('#p2-save-note')) {
      var ta = document.getElementById('p2-note-input');
      if (ta && ta.value.trim()) event('note-add', 'Personal note saved');
      return;
    }
    el = t.closest('[data-bm]');
    if (el) { if (el.textContent.trim() === 'Bookmark') event('bookmark-add', 'Bookmark added'); return; }
    if (t.closest('[data-lv-hist]')) { event('history-open', 'Verse history opened'); return; }
    if (t.closest('[data-hl]')) { event('study-open', 'Verse study opened'); return; }
    if (t.closest('#btn-font-dec')) { event('settings:font-smaller', 'Font smaller'); return; }
    if (t.closest('#btn-font-inc')) { event('settings:font-larger', 'Font larger'); return; }
    if (t.closest('#btn-theme')) { later(function () { event('settings:theme-' + slug(document.documentElement.getAttribute('data-theme') || 'unknown'), 'Theme changed'); }); return; }
    if (t.closest('#btn-spacing')) { event('settings:spacing', 'Spacing toggled'); return; }
    var gEl = t.closest('[data-open-guide]');
    if (gEl) { event('guide-open:' + slug(gEl.dataset.openGuide), 'Study guide opened'); return; }
  }, true);
  document.addEventListener('silas:trace', function (ev) {
    event('trace-run', 'Trace a Connection run');
    if (ev && ev.detail && ev.detail.empty) event('trace-empty', 'Trace a Connection empty');
  });
})();
