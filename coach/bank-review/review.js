/* review.js : Thomas's one-question-at-a-time review of the private banks (/coach/bank-review/).
   Talks to /.netlify/functions/ace-bank-review only. Credentials: the Ace Labs session the portal
   sign-in leaves in this browser (role master), or the review key kept for this tab only. */
(function () {
  'use strict';
  var FN = '/.netlify/functions/' + 'ace-bank-review';
  var L = 'ABCDE';
  var SECS = { bio: 'Biology', gc: 'Gen Chem', ochem: 'OChem', 'ochem-depth': 'OChem depth', qr: 'QR', rc: 'Reading', fl: 'Full lengths' };
  var STATUS = { open: 'Not reviewed', approve: 'Approved', fix: 'Fix requested', reject: 'Rejected', changed: 'Changed since approval' };
  var $ = function (id) { return document.getElementById(id); };
  var state = { sec: 'bio', sub: '', list: [], pos: 0, item: null, cache: {}, busy: false };

  function session() { try { var s = JSON.parse(localStorage.getItem('ace.v1.session') || 'null'); return s && s.token && s.exp * 1000 > Date.now() ? s : null; } catch (e) { return null; } }
  function key() { try { return sessionStorage.getItem('ace.bankReviewKey') || ''; } catch (e) { return ''; } }
  function headers() {
    var h = { 'Content-Type': 'application/json' }, s = session(), k = key();
    if (s) h['X-Ace-Session'] = s.token;
    if (k) h['X-Ace-Review-Key'] = k;
    return h;
  }
  function call(q, body) {
    return fetch(FN + (q || ''), { method: body ? 'POST' : 'GET', headers: headers(), credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.http = r.status; return j; }); });
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function gate(msg, showKey) {
    $('board').hidden = true; $('gate').hidden = false;
    if (msg) $('gateMsg').textContent = msg;
    $('keyForm').hidden = !showKey;
  }

  function load(sec, sub) {
    state.sec = sec; state.sub = sec === 'fl' ? (sub || state.sub || '') : '';
    Array.prototype.forEach.call($('tabs').children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sec') === sec)); });
    $('item').innerHTML = '<p class="br-msg">Loading the queue.</p>';
    return call('?section=' + sec + (state.sub ? '&sub=' + state.sub : '')).then(function (j) {
      if (j.http === 401) return gate('Sign in as the master coach (open Ace Labs from the portal), or paste the review key.', true);
      if (j.http === 403) return gate('This page is for the master coach only.', false);
      if (j.http === 503) return gate('The review is not switched on yet: it needs the Ace Labs sign-in on, or the reviewer key set in Netlify.', false);
      if (!j.ok) return gate('The queue did not load (' + (j.error || j.http) + '). Refresh to try again.', false);
      $('gate').hidden = true; $('board').hidden = false;
      state.list = j.items; state.counts = j.counts; state.seedSize = j.seedSize; state.seedDone = j.seedDone;
      state.depth = !!j.depth; $('depthNote').hidden = !state.depth; $('formsBox').hidden = state.depth;
      state.fl = !!j.fl; $('flNote').hidden = !state.fl;
      if (state.fl) {
        // open on the first subject that still has questions to review
        if (!state.sub) { var first = (j.subjects || []).filter(function (x) { return x.open > 0; })[0]; if (first) return load('fl', first.key); }
        flSubs(j.subjects || []);
      }
      stats(); forms(j.forms);
      state.pos = firstOpen(0);
      show();
    }, function () { gate('The queue did not load. Check the connection and refresh.', false); });
  }
  function flSubs(list) {
    var h = $('flSubs'); h.textContent = '';
    list.forEach(function (x) {
      var b = el('button', null, x.name + ' (' + x.open + ' open of ' + x.items + ', about ' + x.minutes + ' min)');
      b.type = 'button'; b.setAttribute('data-sub', x.key); b.setAttribute('aria-pressed', String(x.key === state.sub));
      h.appendChild(b);
    });
  }
  function visible() { return $('onlyOpen').checked ? state.list.filter(function (r) { return r.status === 'open' || r.status === 'changed'; }) : state.list; }
  function firstOpen() { return 0; }
  function stats() {
    var c = state.counts || {}, h = $('stats'); h.textContent = '';
    [['of the seeded ' + state.seedSize + ' decided', state.seedDone], ['Approved', c.approve || 0], ['Fix', c.fix || 0], ['Rejected', c.reject || 0], ['Not reviewed', (c.open || 0) + (c.changed || 0)]].forEach(function (x) {
      var s = el('span', 'br-stat'); s.appendChild(el('b', null, String(x[1]))); s.appendChild(document.createTextNode(' ' + x[0])); h.appendChild(s);
    });
  }
  function forms(list) {
    var h = $('forms'); h.textContent = '';
    if (!list || !list.length) { h.appendChild(el('p', 'br-msg', 'No forms found.')); return; }
    var t = el('table'), head = el('tr');
    ['Form', 'Status', 'Approved', 'Fix / Reject'].forEach(function (x) { head.appendChild(el('th', null, x)); });
    t.appendChild(head);
    list.forEach(function (f) {
      var tr = el('tr');
      tr.appendChild(el('td', null, f.name + (f.rcFallback ? ' (Reading: an existing Ace Labs section)' : '')));
      tr.appendChild(el('td', null, f.status === 'ready' ? 'Ready: students can take it' : 'Awaiting review: hidden from students'));
      tr.appendChild(el('td', null, f.approved + ' of ' + f.needed));
      tr.appendChild(el('td', null, f.fix + ' / ' + f.reject));
      t.appendChild(tr);
    });
    h.appendChild(t);
    h.appendChild(el('p', 'br-msg', 'A form unlocks for students when every one of its questions is approved. A Fix or Reject keeps it locked until the question is fixed and approved, or swapped.'));
  }

  function fetchItem(id) {
    if (state.cache[id]) return Promise.resolve(state.cache[id]);
    return call('?id=' + encodeURIComponent(id)).then(function (j) { if (j.ok) state.cache[id] = j; return j; });
  }
  function show() {
    var v = visible();
    $('pos').textContent = v.length ? (state.pos + 1) + ' of ' + v.length + (($('onlyOpen').checked) ? ' open' : '') : '';
    $('bPrev').disabled = state.pos <= 0; $('bNext').disabled = state.pos >= v.length - 1;
    $('noteForm').hidden = true;
    if (!v.length) { $('item').innerHTML = ''; $('item').appendChild(el('p', 'br-msg', 'Nothing open in ' + SECS[state.sec] + '. Untick "Open items only" to see what you decided.')); setActions(false); return; }
    var row = v[state.pos];
    $('item').innerHTML = '<p class="br-msg">Loading the question.</p>'; setActions(false);
    fetchItem(row.id).then(function (j) {
      if (!j.ok) { $('item').textContent = 'This question did not load (' + (j.error || j.http) + ').'; return; }
      state.item = j; render(j, row); setActions(true);
      var next = v[state.pos + 1]; if (next) fetchItem(next.id);
    });
  }
  function setActions(on) { ['bApprove', 'bFix', 'bReject'].forEach(function (k) { $(k).disabled = !on || state.busy; }); }

  function render(j, row) {
    var it = j.item, box = $('item'); box.textContent = '';
    var meta = el('div', 'br-meta');
    meta.appendChild(el('span', 'br-chip st-' + (j.status || 'open'), STATUS[j.status] || j.status));
    meta.appendChild(el('span', 'br-chip', state.fl ? 'Full-Length ' + it.test + ' · question ' + it.n + ', hidden from students until approved' : SECS[state.sec] + (state.depth ? ', hidden from students until approved' : row.part === 'seed' ? ' · seeded 50' : row.part === 'forms' ? ' · on a new form' : ' · bank')));
    meta.appendChild(el('span', 'br-chip' + (it.conf === 'low' ? ' low' : ''), 'Skill: ' + (it.canonName || it.skillName || it.topic) + (it.conf === 'low' ? ' (low confidence: parent topic only)' : it.conf === 'table' ? ' (keyword table)' : ' (from the item’s own tag)')));
    meta.appendChild(el('span', 'br-chip', 'Difficulty ' + it.difficulty + (state.depth ? ' of 4' : ' of 3')));
    if (it.verify) meta.appendChild(el('span', 'br-chip', it.verify === 'calc' ? 'Numbers checked in code' : it.verify === 'generator' ? 'Generated, numbers checked in code' : it.verify === 'pat-audit' ? 'Every figure checked by the independent verifiers' : 'Concept item'));
    meta.appendChild(el('span', 'br-chip', it.bankId + ' · ' + it.bank));
    if (it.figureMissing) meta.appendChild(el('span', 'br-chip low', 'The stem points to a drawing, but none is attached (kept off the new forms)'));
    box.appendChild(meta);
    if (j.passage) {
      var d = el('details', 'br-passage'); d.open = row.part === 'seed' && state.pos === 0;
      d.appendChild(el('summary', null, 'Passage: ' + j.passage.title));
      j.passage.paragraphs.forEach(function (p, i) { var x = el('p'); x.appendChild(el('span', 'pn', String(i + 1))); x.appendChild(document.createTextNode(p)); d.appendChild(x); });
      box.appendChild(d);
    }
    if (it.fixed) box.appendChild(el('p', 'br-msg', 'Reworded by the audit (before and after: docs/audits/ochem-depth-2026-12-07.md). The key did not move.'));
    if (it.section === 'pat') { renderPat(it, j, box); return; }
    box.appendChild(el('p', 'br-stem', it.stem));
    if (it.img) { var im = el('img', 'br-img'); im.src = it.img; im.alt = it.imgAlt || ''; box.appendChild(im); }
    var ul = el('ol', 'br-choices');
    it.choices.forEach(function (c, i) {
      var li = el('li', i === it.answer ? 'key' : '');
      li.appendChild(el('span', 'let', L[i] + '.'));
      li.appendChild(document.createTextNode(c));
      if (i === it.answer) li.appendChild(el('span', 'tag', 'Key'));
      var why = i === it.answer ? null : (it.traps || [])[i];
      if (i !== it.answer) li.appendChild(el('span', 'exp' + (why ? '' : ' missing'), why || 'No explanation for this choice.'));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    var w = el('div', 'br-why'); w.appendChild(el('b', null, 'Why ' + L[it.answer] + ' is right: ')); w.appendChild(document.createTextNode(it.why || '')); box.appendChild(w);
    if (it.walk) {
      var wk = el('div', 'br-why'); wk.appendChild(el('b', null, 'Walk-through: ')); wk.appendChild(document.createTextNode(it.walk.answer || ''));
      var ol = el('ol'); (it.walk.steps || []).forEach(function (st) { ol.appendChild(el('li', null, String(st.text || st).replace(/\*\*/g, ''))); }); wk.appendChild(ol);
      if (it.walk.check) wk.appendChild(el('p', null, 'Check yourself: ' + it.walk.check.q + ' (' + it.walk.check.a + ')'));
      box.appendChild(wk);
    }
    if (it.proof && it.proof.quote) box.appendChild(el('p', 'br-msg', 'Proof, paragraph ' + it.proof.para + ': "' + it.proof.quote + '"'));
    if (it.trick) { var t = el('div', 'br-why'); t.appendChild(el('b', null, 'Trick: ')); t.appendChild(document.createTextNode(it.trick)); box.appendChild(t); }
    if (it.trapTags && it.trapTags.length) box.appendChild(el('p', 'br-msg', 'Trap tags: ' + it.trapTags.join(', ')));
    if (j.decision) box.appendChild(el('p', 'br-msg', 'Your last decision: ' + (STATUS[j.decision.d] || j.decision.d) + (j.decision.note ? ' ("' + j.decision.note + '")' : '') + ', ' + new Date(j.decision.at).toLocaleString()));
  }

  // one card per PAT form: the seed and the audit; the figures themselves are previewed in the test runner
  function renderPat(it, j, box) {
    box.appendChild(el('p', 'br-stem', it.stem));
    var a = it.audit, p = el('div', 'br-why');
    p.appendChild(el('b', null, 'Audit: '));
    p.appendChild(document.createTextNode(a ? a.items + ' items, ' + a.problems + ' problems found by the independent verifiers.' : 'Not audited yet.'));
    if (a && a.byType) { var ul = el('ul'); Object.keys(a.byType).forEach(function (k) { var b = a.byType[k]; ul.appendChild(el('li', null, k + ': ' + b.items + ' items, ' + b.problems + ' problems, keys by letter ' + (b.keys || []).join(' / '))); }); p.appendChild(ul); }
    box.appendChild(p);
    box.appendChild(el('p', 'br-msg', 'Seed ' + it.seed + ', engine v' + it.version + ' (fingerprint ' + it.engine + '). To see all 90 figures as a student will: open the full-length runner (/tools/mock/full.html) signed in as the master coach, pick Ace Labs Full-Length ' + it.test + ' (preview), and go to Perceptual Ability. Approve here when the form looks right.'));
    if (j.decision) box.appendChild(el('p', 'br-msg', 'Your last decision: ' + (STATUS[j.decision.d] || j.decision.d) + (j.decision.note ? ' ("' + j.decision.note + '")' : '') + ', ' + new Date(j.decision.at).toLocaleString()));
  }

  function decide(d, note) {
    var row = visible()[state.pos]; if (!row || state.busy) return;
    state.busy = true; setActions(false);
    call('', { id: row.id, decision: d, note: note || '' }).then(function (j) {
      state.busy = false;
      if (!j.ok) { $('item').appendChild(el('p', 'br-err', 'Not saved (' + (j.error || j.http) + '). Try again.')); setActions(true); return; }
      var prev = row.status; row.status = d; delete state.cache[row.id];
      state.counts[prev] = Math.max(0, (state.counts[prev] || 0) - 1); state.counts[d] = (state.counts[d] || 0) + 1;
      if (row.part === 'seed' && (prev === 'open' || prev === 'changed')) state.seedDone += 1;
      stats();
      if (!$('onlyOpen').checked) state.pos = Math.min(state.pos + 1, visible().length - 1);
      else state.pos = Math.min(state.pos, Math.max(0, visible().length - 1));
      show();
    }, function () { state.busy = false; setActions(true); $('item').appendChild(el('p', 'br-err', 'Not saved: no connection.')); });
  }

  // the depth batch: his decisions as a file, for scripts/bank/apply-depth-review.mjs
  $('bExport').addEventListener('click', function () {
    call('?section=' + state.sec + '&export=1').then(function (j) {
      if (!j.ok) { $('item').appendChild(el('p', 'br-err', 'The file did not load (' + (j.error || j.http) + ').')); return; }
      delete j.http; delete j.ok;
      var a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1) + '\n'], { type: 'application/json' }));
      a.download = 'depth-review-' + state.sec + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  });
  $('tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-sec]'); if (b) load(b.getAttribute('data-sec')); });
  $('flSubs').addEventListener('click', function (e) { var b = e.target.closest('button[data-sub]'); if (b) load('fl', b.getAttribute('data-sub')); });
  // the full-length decisions, for scripts/bank/apply-full-length-review.mjs
  $('bExportFl').addEventListener('click', function () {
    call('?section=fl&export=1').then(function (j) {
      if (!j.ok) { $('item').appendChild(el('p', 'br-err', 'The file did not load (' + (j.error || j.http) + ').')); return; }
      delete j.http; delete j.ok;
      var a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1) + '\n'], { type: 'application/json' }));
      a.download = 'fl-review.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  });
  $('bApprove').addEventListener('click', function () { decide('approve'); });
  $('bReject').addEventListener('click', function () { decide('reject'); });
  $('bFix').addEventListener('click', function () { $('noteForm').hidden = false; $('note').focus(); });
  $('noteCancel').addEventListener('click', function () { $('noteForm').hidden = true; });
  $('noteForm').addEventListener('submit', function (e) { e.preventDefault(); var n = $('note').value.trim(); if (!n) { $('note').focus(); return; } $('note').value = ''; decide('fix', n); });
  $('bPrev').addEventListener('click', function () { if (state.pos > 0) { state.pos--; show(); } });
  $('bNext').addEventListener('click', function () { if (state.pos < visible().length - 1) { state.pos++; show(); } });
  $('onlyOpen').addEventListener('change', function () { state.pos = 0; show(); });
  $('keyForm').addEventListener('submit', function (e) { e.preventDefault(); try { sessionStorage.setItem('ace.bankReviewKey', $('keyIn').value.trim()); } catch (x) { /* private mode */ } load(state.sec); });
  // /coach/bank-review/?section=ochem-depth opens that tab
  var want = (/[?&]section=([a-z-]+)/.exec(location.search) || [])[1];
  var wantSub = (/[?&]sub=([a-z]+)/.exec(location.search) || [])[1];
  load(SECS[want] ? want : 'bio', wantSub);
})();
