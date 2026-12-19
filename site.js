(function(){
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('tsv_site_theme'); } catch(e){}
  if (saved === 'light' || saved === 'sepia' || saved === 'dark') {
    root.setAttribute('data-theme', saved);
  }
  function currentTheme() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  function updateThemeBtn() {
    var btn = document.getElementById('site-theme-btn');
    if (!btn) return;
    var t = currentTheme();
    btn.textContent = t === 'sepia' ? 'Sepia' : (t === 'dark' ? 'Dark' : 'Light');
    btn.setAttribute('aria-label', 'Theme: ' + btn.textContent + '. Switch theme');
  }
  document.addEventListener('DOMContentLoaded', function(){
    updateThemeBtn();
    var tb = document.getElementById('site-theme-btn');
    if (tb) tb.addEventListener('click', function(){
      var order = ['light', 'sepia', 'dark'];
      var next = order[(order.indexOf(currentTheme()) + 1) % order.length];
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('tsv_site_theme', next); } catch(e){}
      updateThemeBtn();
    });

    var rail = document.getElementById('site-rail');
    var rt = document.getElementById('btn-rail-toggle');
    if (rail && rt) {
      var collapsed = false;
      try { collapsed = localStorage.getItem('tsv_rail_collapsed') === '1'; } catch(e){}
      if (collapsed) {
        rail.classList.add('collapsed');
        rt.setAttribute('aria-expanded', 'false');
      }
      rt.addEventListener('click', function(){
        var isCol = rail.classList.toggle('collapsed');
        rt.setAttribute('aria-expanded', String(!isCol));
        try { localStorage.setItem('tsv_rail_collapsed', isCol ? '1' : '0'); } catch(e){}
      });
    }

    var studyBtn = document.getElementById('mobile-study-btn');
    var studySheet = document.getElementById('mobile-study-sheet');
    if (studyBtn && studySheet) {
      studyBtn.addEventListener('click', function(){
        var open = studySheet.classList.toggle('open');
        studyBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', function(e){
        if (!studySheet.classList.contains('open')) return;
        if (!studySheet.contains(e.target) && !studyBtn.contains(e.target)) {
          studySheet.classList.remove('open');
          studyBtn.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('keydown', function(e){
        if (e.key === 'Escape' && studySheet.classList.contains('open')) {
          studySheet.classList.remove('open');
          studyBtn.setAttribute('aria-expanded', 'false');
          studyBtn.focus();
        }
      });
    }

    var bf = document.getElementById('front-book-filter');
    if (bf) {
      bf.addEventListener('input', function(){
        var q = bf.value.trim().toLowerCase();
        document.querySelectorAll('.book-link[data-bname]').forEach(function(el){
          el.classList.toggle('hidden', !!q && el.dataset.bname.indexOf(q) === -1);
        });
      });
    }

  var scratchBox = document.getElementById('ch-scratch-ta');
  if (scratchBox) {
    var sk = 'silas_bible_study_v1';
    var ck = scratchBox.dataset.chkey;
    var statEl = document.getElementById('ch-scratch-stat');
    function loadScratch() {
      try {
        var raw = JSON.parse(localStorage.getItem(sk) || '{}');
        if (raw && raw.chapterNotes && raw.chapterNotes[ck]) {
          scratchBox.value = raw.chapterNotes[ck].text || '';
          if (statEl) statEl.textContent = 'Saved locally (synced with Interactive Reader Notebook)';
        }
      } catch (e) {}
    }
    loadScratch();
    var saveBtn = document.getElementById('ch-scratch-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', function() {
        try {
          var raw = JSON.parse(localStorage.getItem(sk) || '{}') || {};
          if (!raw.chapterNotes) raw.chapterNotes = {};
          var val = scratchBox.value.trim();
          if (!val) delete raw.chapterNotes[ck];
          else raw.chapterNotes[ck] = { text: val, updated: new Date().toISOString() };
          localStorage.setItem(sk, JSON.stringify(raw));
          if (statEl) statEl.textContent = val ? 'Saved locally ✓ (visible in Interactive Reader Notebook)' : 'Cleared';
        } catch (e) {}
      });
    }
  }
  // Highlight #v-N verse target on static chapter pages
  function markTargetVerse() {
    var h = location.hash || '';
    if (!/^#v-[0-9]+$/.test(h)) return;
    document.querySelectorAll('.verse.v-targeted').forEach(function(el){ el.classList.remove('v-targeted'); });
    var t = document.getElementById(h.slice(1));
    if (t) {
      t.classList.add('v-targeted');
      try { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e) {}
    }
  }
  markTargetVerse();
  window.addEventListener('hashchange', markTargetVerse);

  // Show clickable verse note indicator on static chapter pages for verses with local notes
  if (scratchBox && scratchBox.dataset.chkey) {
    try {
      var rawNotes = JSON.parse(localStorage.getItem(sk) || '{}');
      var vnotes = (rawNotes && rawNotes.notes) || {};
      var ckPrefix = scratchBox.dataset.chkey + ':';
      var parts = scratchBox.dataset.chkey.split(':');
      var bcode = parts[0], cnum = parts[1];
      Object.keys(vnotes).forEach(function(k) {
        if (k.indexOf(ckPrefix) !== 0) return;
        if (!vnotes[k] || !vnotes[k].text) return;
        var vn = k.slice(ckPrefix.length);
        var vEl = document.getElementById('v-' + vn);
        if (!vEl || vEl.querySelector('.static-vnote-ind')) return;
        var a = document.createElement('a');
        a.className = 'static-vnote-ind';
        a.href = '/app/#tsv2026.1/' + bcode + '.' + cnum + '.' + vn;
        a.title = 'Personal note saved — click to view or edit in the Interactive Reader';
        a.innerHTML = '&#9998; Note';
        vEl.appendChild(a);
      });
    } catch (e) {}
  }

  // NB-15: Rotating Featured Verses with Real Desk Receipts
  var fvDataEl = document.getElementById('featured-verses-data');
  if (fvDataEl) {
    try {
      var fvItems = JSON.parse(fvDataEl.textContent || '[]');
      if (fvItems.length) {
        var fvIdx = Math.floor(Date.now() / 86400000) % fvItems.length;
        var fvRef = document.getElementById('fv-ref');
        var fvBadge = document.getElementById('fv-badge');
        var fvText = document.getElementById('fv-text');
        var fvTag = document.getElementById('fv-tag');
        var fvBody = document.getElementById('fv-receipt-body');
        var fvSrc = document.getElementById('fv-receipt-src');
        var fvCtx = document.getElementById('fv-link-ctx');
        var fvReader = document.getElementById('fv-link-reader');
        var fvConn = document.getElementById('fv-link-conn');
        var fvCounter = document.getElementById('fv-counter');
        var fvPills = document.querySelectorAll('.fv-pill[data-fv-idx]');

        function renderFV(idx) {
          fvIdx = (idx + fvItems.length) % fvItems.length;
          var it = fvItems[fvIdx];
          if (fvRef) fvRef.textContent = it.ref;
          if (fvBadge) {
            fvBadge.textContent = it.state;
            fvBadge.className = 'badge badge-' + it.state.replace(/\s+/g, '-');
          }
          if (fvText) fvText.innerHTML = '<span class="vnum">' + it.v + '</span>' + it.text_html;
          if (fvTag) fvTag.textContent = it.tag;
          if (fvBody) fvBody.innerHTML = it.receipt_html;
          if (fvSrc) fvSrc.textContent = 'Source: ' + it.source;
          if (fvCtx) fvCtx.href = it.ctx_url;
          if (fvReader) fvReader.href = it.reader_url;
          if (fvConn) fvConn.href = it.conn_url;
          if (fvCounter) fvCounter.textContent = (fvIdx + 1) + ' / ' + fvItems.length;
          fvPills.forEach(function(p) {
            var act = parseInt(p.dataset.fvIdx, 10) === fvIdx;
            p.classList.toggle('active', act);
            p.setAttribute('aria-pressed', act ? 'true' : 'false');
          });
        }
        renderFV(fvIdx);
        var prevBtn = document.getElementById('fv-prev');
        var nextBtn = document.getElementById('fv-next');
        if (prevBtn) prevBtn.addEventListener('click', function() { renderFV(fvIdx - 1); });
        if (nextBtn) nextBtn.addEventListener('click', function() { renderFV(fvIdx + 1); });
        fvPills.forEach(function(p) {
          p.addEventListener('click', function() { renderFV(parseInt(p.dataset.fvIdx, 10) || 0); });
        });
      }
    } catch (e) {}
  }

  // NB-15: Live Interactive Homepage Connection Arc Graph
  var arcDataEl = document.getElementById('home-arcs-data');
  var arcSvg = document.getElementById('home-arc-svg');
  if (arcDataEl && arcSvg) {
    try {
      var arcMeta = JSON.parse(arcDataEl.textContent || '[]');
      var arcPaths = Array.prototype.slice.call(arcSvg.querySelectorAll('.harc'));
      var cTitle = document.getElementById('arc-callout-title');
      var cNote = document.getElementById('arc-callout-note');
      var cL1 = document.getElementById('arc-callout-l1');
      var cL2 = document.getElementById('arc-callout-l2');
      var cTrace = document.getElementById('arc-callout-trace');

      function selectArc(idx) {
        var m = arcMeta[idx];
        if (!m) return;
        arcPaths.forEach(function(el) { el.classList.remove('selected'); });
        var target = arcPaths[idx];
        if (target) target.classList.add('selected');
        if (cTitle) cTitle.textContent = m.r1 + ' → ' + m.r2 + ' · Verified ' + (m.otnt ? 'OT↔NT ' : '') + m.cl;
        if (cNote) cNote.textContent = m.note;
        if (cL1) { cL1.href = m.u1; cL1.textContent = 'Read ' + m.r1; }
        if (cL2) { cL2.href = m.u2; cL2.textContent = 'Read ' + m.r2; }
        if (cTrace) cTrace.href = m.trace;
      }

      arcPaths.forEach(function(el) {
        var idx = parseInt(el.dataset.idx, 10);
        el.addEventListener('click', function() { selectArc(idx); });
        el.addEventListener('mouseenter', function() { selectArc(idx); });
        el.addEventListener('focus', function() { selectArc(idx); });
        el.addEventListener('keydown', function(e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectArc(idx); }
        });
      });

      var fBtns = document.querySelectorAll('.arc-fpill[data-af]');
      fBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
          var f = btn.dataset.af;
          fBtns.forEach(function(b) {
            var act = (b === btn);
            b.classList.toggle('active', act);
            b.setAttribute('aria-pressed', act ? 'true' : 'false');
          });
          var firstMatch = -1;
          arcPaths.forEach(function(el, idx) {
            var show = (f === 'all') || el.classList.contains('harc-' + f);
            el.classList.toggle('dim', !show);
            el.classList.toggle('hi', f !== 'all' && show);
            if (show && firstMatch === -1) firstMatch = idx;
          });
          if (firstMatch >= 0) selectArc(firstMatch);
        });
      });

      if (arcMeta.length) selectArc(0);
    } catch (e) {}
  }
  });
})();
