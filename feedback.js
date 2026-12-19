/* The Silas Version (TSV) — alpha "Report an error" / "Send feedback" dialog.
   Shared by the static site pages and the public offline app (/app/).
   Network: nothing is sent until the reader presses Send. No scripts are loaded from
   other sites, no cookies are set, nothing is stored. Delivery uses the FormSubmit
   form relay; the destination address is not written in plain text anywhere. */
(function () {
  'use strict';
  if (window.TSVFeedback) return;

  var EDITION = 'TSV 2026.1';
  // FormSubmit relay target. Prefer the random alias FormSubmit issues after activation.
  // FB_ALIAS is filled in once the alias is known; until then the address is kept only
  // in encoded form (reversed, base64) so it is not plainly in the page source.
  var FB_ALIAS = '';
  var FB_ENC = 'bW9jLmxpYW1nQHJldHJhYy50c2lzc2E=';
  var RELAY = 'https://formsubmit.co/ajax/';
  var TIMEOUT_MS = 25000;

  function target() {
    if (FB_ALIAS) return FB_ALIAS;
    try { return atob(FB_ENC).split('').reverse().join(''); } catch (e) { return ''; }
  }

  var CATS = [
    ['Typo / text error', 'Typo / text error'],
    ['Translation question', 'Translation question'],
    ['Broken feature', 'Broken feature'],
    ['Other', 'Other']
  ];

  var dlg = null, lastFocus = null, triggerEl = null, ctx = null, sending = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pageUrl() {
    try { return location.href; } catch (e) { return ''; }
  }

  function refText(c) {
    if (!c.book) return '';
    var r = c.book + (c.chapter ? ' ' + c.chapter : '');
    if (c.verse) r += ':' + c.verse;
    return r;
  }

  function build() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'tsv-fb-dialog';
    dlg.className = 'tsv-fb-dialog';
    dlg.setAttribute('aria-labelledby', 'tsv-fb-title');
    var opts = CATS.map(function (c) { return '<option value="' + esc(c[0]) + '">' + esc(c[1]) + '</option>'; }).join('');
    dlg.innerHTML =
      '<form class="tsv-fb-form" id="tsv-fb-form" novalidate>'
      + '<div class="tsv-fb-head"><h2 id="tsv-fb-title">Report an error</h2>'
      + '<button type="button" class="tsv-fb-x" id="tsv-fb-close" aria-label="Close">&times;</button></div>'
      + '<div id="tsv-fb-body">'
      + '<dl class="tsv-fb-ctx" id="tsv-fb-ctx"></dl>'
      + '<div class="tsv-fb-row"><label for="tsv-fb-cat">Category</label>'
      + '<select id="tsv-fb-cat" name="category">' + opts + '</select></div>'
      + '<div class="tsv-fb-row"><label for="tsv-fb-msg">Message <span class="tsv-fb-req">(required)</span></label>'
      + '<textarea id="tsv-fb-msg" name="message" required aria-required="true" maxlength="4000" placeholder="Describe the error or share your feedback."></textarea></div>'
      + '<div class="tsv-fb-row"><label for="tsv-fb-email">Your email <span class="tsv-fb-opt">(optional, only if you want a reply)</span></label>'
      + '<input id="tsv-fb-email" name="reply_email" type="email" autocomplete="email" inputmode="email" maxlength="200"></div>'
      + '<div class="tsv-fb-hp" aria-hidden="true"><label for="tsv-fb-hp">Leave this field empty</label>'
      + '<input id="tsv-fb-hp" name="_honey" type="text" tabindex="-1" autocomplete="off"></div>'
      + '<p class="tsv-fb-privacy">Reports go to the Silas desk.</p>'
      + '<div class="tsv-fb-actions"><button type="submit" class="tsv-fb-btn tsv-fb-primary" id="tsv-fb-send">Send</button>'
      + '<button type="button" class="tsv-fb-btn" id="tsv-fb-cancel">Cancel</button></div>'
      + '</div>'
      + '<div class="tsv-fb-status" id="tsv-fb-status" role="status" aria-live="polite" tabindex="-1"></div>'
      + '<div class="tsv-fb-actions tsv-fb-after hidden" id="tsv-fb-after">'
      + '<button type="button" class="tsv-fb-btn" id="tsv-fb-copy">Copy report text</button>'
      + '<button type="button" class="tsv-fb-btn" id="tsv-fb-retry">Try again</button>'
      + '<button type="button" class="tsv-fb-btn tsv-fb-primary" id="tsv-fb-done">Close</button></div>'
      + '</form>';
    document.body.appendChild(dlg);

    dlg.querySelector('#tsv-fb-close').onclick = close;
    dlg.querySelector('#tsv-fb-cancel').onclick = close;
    dlg.querySelector('#tsv-fb-done').onclick = close;
    dlg.querySelector('#tsv-fb-retry').onclick = function () { showForm(); };
    dlg.querySelector('#tsv-fb-copy').onclick = copyReport;
    dlg.querySelector('#tsv-fb-form').addEventListener('submit', onSubmit);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    // Keep app keyboard shortcuts from firing while typing in the dialog.
    dlg.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    return dlg;
  }

  function showForm() {
    dlg.querySelector('#tsv-fb-body').classList.remove('hidden');
    var after = dlg.querySelector('#tsv-fb-after');
    after.classList.add('hidden');
    setStatus('', '');
    var m = dlg.querySelector('#tsv-fb-msg');
    setTimeout(function () { m.focus(); }, 0);
  }

  function setStatus(text, kind) {
    var s = dlg.querySelector('#tsv-fb-status');
    s.textContent = text;
    s.className = 'tsv-fb-status' + (kind ? ' ' + kind : '');
  }

  function open(opts) {
    opts = opts || {};
    build();
    lastFocus = (triggerEl && document.contains(triggerEl)) ? triggerEl : document.activeElement;
    triggerEl = null;
    var mode = opts.mode === 'feedback' ? 'feedback' : 'report';
    ctx = {
      mode: mode,
      book: opts.book || '',
      chapter: opts.chapter || '',
      verse: opts.verse || '',
      url: pageUrl(),
      lastReport: ''
    };
    dlg.querySelector('#tsv-fb-title').textContent = mode === 'feedback' ? 'Send feedback' : 'Report an error';
    var ref = refText(ctx);
    var rows = [['Edition', EDITION]];
    rows.push([mode === 'feedback' ? 'Passage' : 'Reference', ref || (mode === 'feedback' ? 'General' : 'This page')]);
    rows.push(['Page', ctx.url]);
    dlg.querySelector('#tsv-fb-ctx').innerHTML = rows.map(function (r) {
      return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
    }).join('');
    var cat = dlg.querySelector('#tsv-fb-cat');
    cat.value = mode === 'feedback' ? 'Other' : 'Typo / text error';
    if (opts && opts.category) {
      var foundOpt = false;
      for (var oi = 0; oi < cat.options.length; oi++) {
        if (cat.options[oi].value === opts.category) { cat.value = opts.category; foundOpt = true; break; }
      }
      if (!foundOpt) {
        var optEl = document.createElement('option');
        optEl.value = opts.category; optEl.textContent = opts.category;
        cat.appendChild(optEl); cat.value = opts.category;
      }
    }
    dlg.querySelector('#tsv-fb-msg').value = (opts && opts.prefill) ? String(opts.prefill) : '';
    dlg.querySelector('#tsv-fb-email').value = '';
    dlg.querySelector('#tsv-fb-hp').value = '';
    dlg.querySelector('#tsv-fb-send').disabled = false;
    dlg.querySelector('#tsv-fb-send').textContent = 'Send';
    dlg.querySelector('#tsv-fb-body').classList.remove('hidden');
    dlg.querySelector('#tsv-fb-after').classList.add('hidden');
    setStatus('', '');
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else { dlg.setAttribute('open', ''); }
    setTimeout(function () { dlg.querySelector('#tsv-fb-msg').focus(); }, 0);
  }

  function close() {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function reportText(p) {
    return 'The Silas Version (' + EDITION + ') ' + (ctx.mode === 'feedback' ? 'feedback' : 'error report') + '\n'
      + 'Category: ' + p.category + '\n'
      + 'Reference: ' + (p.reference || 'General') + '\n'
      + 'Page: ' + p.page + '\n'
      + (p.reply ? 'Reply email: ' + p.reply + '\n' : '')
      + '\n' + p.message + '\n';
  }

  function copyReport() {
    var txt = ctx && ctx.lastReport ? ctx.lastReport : '';
    var btn = dlg.querySelector('#tsv-fb-copy');
    function ok() { btn.textContent = 'Copied'; }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { if (document.execCommand('copy')) ok(); else btn.textContent = 'Copy failed — select the text below'; } catch (e) { btn.textContent = 'Copy failed'; }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, fallback);
    else fallback();
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (sending) return;
    var msgEl = dlg.querySelector('#tsv-fb-msg');
    var message = (msgEl.value || '').trim();
    if (!message) {
      setStatus('Please write a message before sending.', 'err');
      msgEl.setAttribute('aria-invalid', 'true');
      msgEl.focus();
      return;
    }
    msgEl.removeAttribute('aria-invalid');
    var emailEl = dlg.querySelector('#tsv-fb-email');
    var reply = (emailEl.value || '').trim();
    if (reply && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply)) {
      setStatus('That email address does not look right. Correct it, or leave it blank.', 'err');
      emailEl.focus();
      return;
    }
    if (dlg.querySelector('#tsv-fb-hp').value) { // honeypot filled: silently do nothing
      return;
    }
    var category = dlg.querySelector('#tsv-fb-cat').value;
    var ref = refText(ctx);
    var p = { category: category, reference: ref, page: ctx.url, reply: reply, message: message };
    ctx.lastReport = reportText(p);
    var subject = 'TSV alpha ' + (ctx.mode === 'feedback' ? 'feedback' : 'report') + ': ' + (ref || 'general') + ' (' + category + ')';
    var payload = {
      _subject: subject,
      _template: 'table',
      _captcha: 'false',
      _honey: '',
      kind: ctx.mode === 'feedback' ? 'Send feedback' : 'Report an error',
      edition: EDITION,
      reference: ref || 'General',
      book: ctx.book || '',
      chapter: ctx.chapter ? String(ctx.chapter) : '',
      verse: ctx.verse ? String(ctx.verse) : '',
      page: ctx.url,
      category: category,
      message: message
    };
    if (reply) { payload._replyto = reply; payload.reply_email = reply; }

    var sendBtn = dlg.querySelector('#tsv-fb-send');
    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';
    setStatus('Sending…', '');

    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, TIMEOUT_MS);
    var opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    };
    if (ctrl) opts.signal = ctrl.signal;

    fetch(RELAY + target(), opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (res) {
      var success = res.ok && res.j && String(res.j.success) === 'true';
      if (success) finish(true, '');
      else finish(false, (res.j && /activat/i.test(res.j.message || '')) ? 'pending' : '');
    }).catch(function () {
      finish(false, '');
    }).then(function () {
      clearTimeout(timer);
      sending = false;
      sendBtn.disabled = false;
      sendBtn.textContent = 'Send';
    });
  }

  function finish(success, why) {
    dlg.querySelector('#tsv-fb-body').classList.add('hidden');
    var after = dlg.querySelector('#tsv-fb-after');
    after.classList.remove('hidden');
    dlg.querySelector('#tsv-fb-copy').textContent = 'Copy report text';
    if (success) {
      setStatus('Thank you. Your ' + (ctx.mode === 'feedback' ? 'feedback' : 'report') + ' was sent to the Silas desk.', 'ok');
      dlg.querySelector('#tsv-fb-copy').classList.add('hidden');
      dlg.querySelector('#tsv-fb-retry').classList.add('hidden');
    } else {
      setStatus('Sorry, your ' + (ctx.mode === 'feedback' ? 'feedback' : 'report') + ' could not be sent'
        + (why === 'pending' ? ' right now' : '') + '. Nothing was lost: you can copy the report text, or try again.', 'err');
      dlg.querySelector('#tsv-fb-copy').classList.remove('hidden');
      dlg.querySelector('#tsv-fb-retry').classList.remove('hidden');
    }
    var s = dlg.querySelector('#tsv-fb-status');
    setTimeout(function () { s.focus(); }, 0);
  }

  // Delegated triggers: any element with data-tsv-fb opens the dialog.
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-tsv-fb]') : null;
    if (!t) return;
    e.preventDefault();
    triggerEl = t;
    var d = t.dataset;
    var o = { mode: d.tsvFb === 'feedback' ? 'feedback' : 'report', book: d.fbBook || '', chapter: d.fbChapter || '', verse: d.fbVerse || '' };
    if (d.tsvFb === 'verse') {
      // App per-verse button: read the current chapter from the rendered heading.
      var h = document.querySelector('#reader .ch-title');
      var title = h ? h.textContent.trim() : '';
      var m = title.match(/^(.*)\s(\d+)$/);
      o.book = m ? m[1] : title;
      o.chapter = m ? m[2] : '';
      o.verse = d.fbVerse || '';
    } else if (d.tsvFb === 'chapter-app') {
      var h2 = document.querySelector('#reader .ch-title');
      var t2 = h2 ? h2.textContent.trim() : '';
      var m2 = t2.match(/^(.*)\s(\d+)$/);
      o.book = m2 ? m2[1] : t2;
      o.chapter = m2 ? m2[2] : '';
    }
    open(o);
  });

  window.TSVFeedback = { open: open, close: close };
})();
