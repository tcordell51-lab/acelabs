/* walk.js : Thomas's walk-through sign-off sitting (/coach/bank-review/walk/).
   Talks to /.netlify/functions/ace-bank-review?walk=<section> only, with the same credentials as
   the question review: the Ace Labs session the portal sign-in leaves in this browser (role
   master), or the review key kept for this tab only.
   Each card is drawn by the student component (shared/ace-question.js, review mode) from the
   item exactly as it would be served, so what is approved here is what ships.
   The rule: every flagged card, every changed card and 8 at random. All approved: the whole
   batch is approved. Any Hold: the batch goes back. */
(function () {
  'use strict';
  var FN = '/.netlify/functions/' + 'ace-bank-review';
  var SECS = { ochem: 'OChem', gchem: 'Gen Chem' };
  var WHY = { flagged: 'Flagged', changed: 'Changed after its audit', sample: 'Random sample' };
  var $ = function (id) { return document.getElementById(id); };
  var state = { sec: 'ochem', sitting: 1, cards: [], counts: {}, pos: 0, busy: false, ended: false, fresh: {} };

  function session() { try { var s = JSON.parse(localStorage.getItem('ace.v1.session') || 'null'); return s && s.token && s.exp * 1000 > Date.now() ? s : null; } catch (e) { return null; } }
  function key() { try { return sessionStorage.getItem('ace.bankReviewKey') || ''; } catch (e) { return ''; } }
  function headers() {
    var h = { 'Content-Type': 'application/json' }, s = session(), k = key();
    if (s) h['X-Ace-Session'] = s.token;
    if (k) h['X-Ace-Review-Key'] = k;
    return h;
  }
  function call(q, body) {
    return fetch(FN + '?walk=' + state.sec + (q || ''), { method: body ? 'POST' : 'GET', headers: headers(), credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.http = r.status; return j; }); });
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', 'br-btn ' + cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function decided(c) { return c.status === 'approve' || c.status === 'hold'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function gate(msg, showKey) {
    $('board').hidden = true; $('dock').hidden = true; $('gate').hidden = false; document.body.classList.remove('wr-on');
    if (msg) $('gateMsg').textContent = msg;
    $('keyForm').hidden = !showKey;
  }

  function load(sec) {
    state.sec = sec; state.ended = false;
    Array.prototype.forEach.call($('tabs').querySelectorAll('button[data-sec]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sec') === sec)); });
    $('card').textContent = ''; $('card').appendChild(el('p', 'br-msg', 'Loading the sitting.'));
    $('end').hidden = true; noteOpen(false); $('dock').hidden = true; $('progress').hidden = true;
    return call('').then(function (j) {
      if (j.http === 401) return gate('Sign in as the master coach (open Ace Labs from the portal), or paste the review key.', true);
      if (j.http === 403) return gate('This page is for the master coach only.', false);
      if (j.http === 503) return gate(j.error === 'walks_not_bundled' ? 'The walk-throughs are not in this deploy yet. Refresh after the next deploy.' : 'The review is not switched on yet: it needs the Ace Labs sign-in on, or the reviewer key set in Netlify.', false);
      if (!j.ok) return gate('The sitting did not load (' + (j.error || j.http) + '). Refresh to try again.', false);
      $('gate').hidden = true; $('board').hidden = false; document.body.classList.add('wr-on');
      state.sitting = j.sitting; state.cards = j.cards; state.counts = j.counts; state.blocked = j.blocked || []; state.last = j.last; state.approvedNow = j.approvedNow;
      stats();
      if (!state.cards.length) { $('card').textContent = ''; $('card').appendChild(el('p', 'br-msg', 'Nothing to review in ' + SECS[sec] + '.')); return; }
      var untouched = state.cards.every(function (c) { return c.status === 'open'; });
      if (state.last && untouched && !state.fresh[sec]) return showRecorded(state.last, true);
      state.pos = nextOpen(-1);
      if (state.pos < 0) return showEnd();
      show();
    }, function () { gate('The sitting did not load. Check the connection and refresh.', false); });
  }
  function stats() {
    var c = state.counts, h = $('stats'); h.textContent = '';
    h.appendChild(el('b', null, 'Sitting ' + state.sitting + ': ' + plural(c.cards, 'card', 'cards')));
    h.appendChild(document.createTextNode(' (' + c.flagged + ' flagged, ' + c.changedOnly + ' changed, ' + c.sample + ' at random) from a batch of ' + c.batch + '. ' + (state.approvedNow || 0) + ' approved so far.'
      + (state.blocked.length ? ' ' + state.blocked.length + ' left out: the walk-through does not fit its item.' : '')));
  }
  function nextOpen(from) {
    var n = state.cards.length, i;
    for (i = from + 1; i < n; i++) if (!decided(state.cards[i])) return i;
    for (i = 0; i <= from && i < n; i++) if (!decided(state.cards[i])) return i;
    return -1;
  }
  function progress() {
    var n = state.cards.length, done = state.cards.filter(decided).length;
    $('progress').hidden = false;
    $('pos').textContent = (state.pos + 1) + ' of ' + n;
    $('barFill').style.width = Math.round(100 * done / n) + '%';
  }

  function show() {
    var c = state.cards[state.pos], box = $('card');
    state.ended = false; $('end').hidden = true; noteOpen(false); $('dock').hidden = false;
    box.hidden = false; box.textContent = ''; box.removeAttribute('data-swipe'); box.style.transform = '';
    progress();
    var meta = el('div', 'wr-meta');
    c.why.forEach(function (w) { meta.appendChild(el('span', 'br-chip wr-chip-' + w, WHY[w] || w)); });
    meta.appendChild(el('span', 'br-chip', c.id));
    if (c.status === 'approve') meta.appendChild(el('span', 'br-chip st-approve', 'You approved this'));
    if (c.status === 'hold') meta.appendChild(el('span', 'br-chip st-reject', 'You held this' + (c.note ? ': ' + c.note : '')));
    if (c.status === 'changed') meta.appendChild(el('span', 'br-chip st-fix', 'Edited since your tap: decide again'));
    box.appendChild(meta);
    if (c.reason) { var r = el('p', 'wr-reason'); r.appendChild(el('b', null, 'Why it is here: ')); r.appendChild(document.createTextNode(c.reason)); box.appendChild(r); }
    var host = el('div', 'wr-q'); box.appendChild(host);
    if (!c.item) host.appendChild(el('p', 'br-err', 'This walk-through does not fit its item, so it cannot be shown or approved.'));
    else window.AceQuestion.mount(host, c.item, { review: true, seeIt: false });
    $('bPrev').disabled = state.pos <= 0;
    setActions(!!c.item);
    window.scrollTo(0, 0);
  }
  function setActions(on) { ['bApprove', 'bHold'].forEach(function (k) { $(k).disabled = !on || state.busy; }); }

  function decide(d, note) {
    var c = state.cards[state.pos]; if (!c || state.busy || state.ended) return;
    state.busy = true; setActions(false);
    call('', { sitting: state.sitting, id: c.id, decision: d, note: note || '' }).then(function (j) {
      state.busy = false;
      if (j.http === 409) return load(state.sec);
      if (!j.ok) { $('card').appendChild(el('p', 'br-err', 'Not saved (' + (j.error || j.http) + '). Try again.')); setActions(true); return; }
      c.status = d; c.note = d === 'hold' ? (note || '') : '';
      var next = nextOpen(state.pos);
      if (next < 0) return showEnd();
      state.pos = next; show();
    }, function () { state.busy = false; setActions(true); $('card').appendChild(el('p', 'br-err', 'Not saved: no connection.')); });
  }
  function noteOpen(on) { $('noteForm').hidden = !on; $('dockBtns').hidden = on; }
  function askHold() { if ($('bHold').disabled) return; noteOpen(true); $('note').value = ''; $('note').focus(); }

  /* The end screen: the outcome by the rule, before anything is recorded. */
  function showEnd() {
    state.ended = true;
    var held = state.cards.filter(function (c) { return c.status === 'hold'; }), n = state.cards.length, batch = state.counts.batch, name = SECS[state.sec];
    var box = $('end'); box.textContent = ''; box.hidden = false;
    $('card').hidden = true; $('dock').hidden = true; $('noteForm').hidden = true; $('progress').hidden = true;
    if (!held.length) {
      box.appendChild(el('h2', 'wr-ok', 'Sample passed'));
      box.appendChild(el('p', null, 'You approved all ' + plural(n, 'card', 'cards') + ', so the whole batch of ' + batch + ' ' + name + ' walk-throughs is approved.'));
    } else {
      box.appendChild(el('h2', 'wr-back-txt', held.length + ' held, so the batch goes back'));
      box.appendChild(el('p', null, 'None of the ' + batch + ' ' + name + ' walk-throughs are approved. These get fixed first, then a new sitting:'));
      box.appendChild(heldList(held));
    }
    box.appendChild(el('p', 'br-msg', 'Students see nothing new until this sitting is recorded and the result is applied to the bank.'));
    var row = el('div', 'br-row');
    row.appendChild(btn('approve', 'Record this sitting', complete));
    row.appendChild(btn('ghost', 'Look through the cards again', function () { state.pos = 0; $('card').hidden = false; show(); }));
    box.appendChild(row);
    window.scrollTo(0, 0);
  }
  function heldList(held) {
    var ul = el('ul');
    held.forEach(function (c) { var li = el('li'); li.appendChild(el('b', null, c.id)); if (c.note) li.appendChild(document.createTextNode(': ' + c.note)); ul.appendChild(li); });
    return ul;
  }
  function complete() {
    if (state.busy) return; state.busy = true;
    call('', { sitting: state.sitting, action: 'complete' }).then(function (j) {
      state.busy = false;
      if (j.http === 409 && j.error === 'cards_open') return load(state.sec);
      if (!j.ok) { $('end').appendChild(el('p', 'br-err', 'Not recorded (' + (j.error || j.http) + '). Try again.')); return; }
      showRecorded(j.completed, false);
    }, function () { state.busy = false; $('end').appendChild(el('p', 'br-err', 'Not recorded: no connection.')); });
  }
  /* A recorded sitting: what it decided and how it reaches the bank. */
  function showRecorded(last, returning) {
    state.ended = true;
    var box = $('end'), name = SECS[state.sec]; box.textContent = ''; box.hidden = false;
    $('card').hidden = true; $('dock').hidden = true; $('noteForm').hidden = true; $('progress').hidden = true;
    var when = new Date(last.completedAt).toLocaleString();
    if (last.outcome === 'approved') {
      box.appendChild(el('h2', 'wr-ok', 'Sitting ' + last.sitting + ' recorded: batch approved'));
      box.appendChild(el('p', null, 'All ' + plural(last.cards, 'card', 'cards') + ' approved on ' + when + ', so the ' + last.batchSize + ' ' + name + ' walk-throughs are approved.'));
    } else {
      box.appendChild(el('h2', 'wr-back-txt', 'Sitting ' + last.sitting + ' recorded: batch goes back'));
      box.appendChild(el('p', null, plural(last.held.length, 'card', 'cards') + ' held on ' + when + '. None of the ' + last.batchSize + ' ' + name + ' walk-throughs are approved.'));
      box.appendChild(heldList(last.held));
    }
    box.appendChild(el('p', null, 'Next step, in the repo: download the decisions file and apply it. That writes the sign-off onto the walk-through records; the next bank build then serves the approved ones.'));
    var cmd = el('p'); cmd.appendChild(el('code', null, 'node scripts/bank/apply-walk-review.mjs walk-review-' + state.sec + '.json')); box.appendChild(cmd);
    var row = el('div', 'br-row');
    row.appendChild(btn('approve', 'Download the decisions file', download));
    row.appendChild(btn('ghost', returning ? 'Start a new sitting' : 'Start another sitting', function () { state.fresh[state.sec] = true; load(state.sec); }));
    box.appendChild(row);
    window.scrollTo(0, 0);
  }
  function download() {
    call('&export=1').then(function (j) {
      if (!j.ok) { $('end').appendChild(el('p', 'br-err', 'The file did not load (' + (j.error || j.http) + ').')); return; }
      delete j.http; delete j.ok;
      var a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1) + '\n'], { type: 'application/json' }));
      a.download = 'walk-review-' + state.sec + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }

  /* Swipe: right approves, left asks for the hold note. Vertical movement is a scroll. */
  var touch = null;
  $('card').addEventListener('touchstart', function (e) { if (e.touches.length !== 1 || state.ended) { touch = null; return; } touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, dy: 0 }; }, { passive: true });
  $('card').addEventListener('touchmove', function (e) {
    if (!touch) return;
    touch.dx = e.touches[0].clientX - touch.x; touch.dy = e.touches[0].clientY - touch.y;
    var horiz = Math.abs(touch.dx) > 24 && Math.abs(touch.dx) > 2 * Math.abs(touch.dy), box = $('card');
    box.style.transform = horiz ? 'translateX(' + Math.max(-60, Math.min(60, touch.dx / 3)) + 'px)' : '';
    if (horiz && Math.abs(touch.dx) > 90) box.setAttribute('data-swipe', touch.dx > 0 ? 'approve' : 'hold'); else box.removeAttribute('data-swipe');
  }, { passive: true });
  function endTouch() {
    var box = $('card'), t = touch; touch = null;
    box.style.transform = ''; var s = box.getAttribute('data-swipe'); box.removeAttribute('data-swipe');
    if (!t || !s || $('bApprove').disabled) return;
    if (s === 'approve') decide('approve'); else askHold();
  }
  $('card').addEventListener('touchend', endTouch);
  $('card').addEventListener('touchcancel', function () { touch = null; $('card').style.transform = ''; $('card').removeAttribute('data-swipe'); });

  $('tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-sec]'); if (b) load(b.getAttribute('data-sec')); });
  $('bApprove').addEventListener('click', function () { decide('approve'); });
  $('bHold').addEventListener('click', askHold);
  $('noteCancel').addEventListener('click', function () { noteOpen(false); });
  $('noteForm').addEventListener('submit', function (e) { e.preventDefault(); var n = $('note').value.trim(); noteOpen(false); decide('hold', n); });
  $('bPrev').addEventListener('click', function () { if (state.pos > 0) { state.pos--; show(); } });
  $('bNext').addEventListener('click', function () {
    if (state.pos < state.cards.length - 1) { state.pos++; show(); }
    else if (state.cards.every(decided)) showEnd();
    else { state.pos = nextOpen(state.pos); show(); }
  });
  $('keyForm').addEventListener('submit', function (e) { e.preventDefault(); try { sessionStorage.setItem('ace.bankReviewKey', $('keyIn').value.trim()); } catch (x) { /* private mode */ } load(state.sec); });
  var want = (/[?&]section=([a-z]+)/.exec(location.search) || [])[1];
  load(want === 'gchem' || want === 'gc' ? 'gchem' : 'ochem');
})();
