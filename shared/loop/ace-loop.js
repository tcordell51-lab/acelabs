/* ace-loop.js : the mastery loop page (preview). Rules: ace-loop-core.js. Fixes: ace-loop-cards.js.
   Needs ace-record.js, ace-question.js; ace-visuals.js is optional (the See it chip).

   AceLoop.mount(host, { section, topic, items, generate: function (n, seed, kinds) {} | null,
                         now: function () {}, src, homeHref })
   Progress is kept under ace.v1.loop, keyed "section|topic". Every answer also goes through
   AceRecord, so a miss lands in Repair like any other. */
(function () {
  'use strict';
  if (window.AceLoop) return;
  var C = window.AceLoopCore, K = window.AceLoopCards, R = C.RULES;
  var STORE = 'ace.v1.loop';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function readAll() { try { var v = window.localStorage.getItem('ace.v1.loop'); return v ? JSON.parse(v) : {}; } catch (e) { return {}; } }
  function writeAll(all) { try { window.localStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* storage blocked: this visit only */ } }
  function btn(text, quiet, act) { var b = el('button', 'aui-btn' + (quiet ? ' aui-btn--quiet' : ''), text); b.type = 'button'; if (act) b.setAttribute('data-act', act); return b; }
  function link(text, href, quiet) { var a = el('a', 'aui-btn' + (quiet ? ' aui-btn--quiet' : ''), text); a.href = href; return a; }
  function date(t) { try { return new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return C.dayKey(t); } }

  function mount(host, o) {
    var key = o.section + '|' + o.topic, all = readAll(), st = all[key] || C.blank(), T = K.topic(o.section, o.topic) || { name: o.topic };
    var now = o.now || Date.now, lastMissed = [], seed = Math.floor(now() / 1000);
    function save() { all[key] = st; writeAll(all); }
    function pool() {
      if (!o.generate) return o.items;
      // generated topics never run dry: fresh questions each visit, plus the bank's own
      return o.generate(60, seed++).concat(o.items || []);
    }

    function home() {
      host.textContent = '';
      var s = C.status(st, now()), card = el('div', 'aui-card aui-stack'); card.setAttribute('data-loop-status', s);
      card.appendChild(el('p', 'aui-kicker', 'Mastery loop'));
      card.appendChild(el('h1', 'aui-h1', T.name));
      var rounds = st.rounds.filter(function (r) { return r.kind === 'round'; });
      var line = {
        'new': '10 questions. Every miss gets its fix, then a fresh 10. Pass at 8 of 10.',
        working: 'Last round: ' + (rounds.length ? rounds[rounds.length - 1].right + ' of 10' : '') + '. Next round leans on what you missed.',
        passed: 'Passed today. Come back tomorrow to prove it sticks: 3 timed questions, first try.',
        proof: 'Prove it: 3 test-level questions, first pick, under 90 seconds each.',
        mastered: 'Mastered. Retention check on ' + date(st.recheckAt) + '.',
        recheck: 'Retention check: 3 questions to show it stuck.',
        rusty: 'It slipped. A short round of 5 gets it back (4 of 5).'
      }[s];
      card.appendChild(el('p', 'aui-lede', line));
      if (rounds.length) {
        var trail = el('ol', 'lp-trail'); trail.setAttribute('aria-label', 'Your rounds');
        rounds.slice(-6).forEach(function (r) { var li = el('li', r.right >= R.PASS ? 'lp-ok' : '', r.right + '/' + r.total); trail.appendChild(li); });
        card.appendChild(trail);
      }
      var row = el('div', 'aui-row');
      var go = s === 'proof' ? btn('Prove it', false, 'proof') : s === 'recheck' ? btn('Start the check', false, 'recheck')
        : s === 'rusty' ? btn('Short round', false, 'short') : btn(s === 'new' ? 'Start round 1' : s === 'mastered' || s === 'passed' ? 'Practice round' : 'Next round', s === 'mastered' || s === 'passed', 'round');
      go.addEventListener('click', function () { start(go.getAttribute('data-act')); });
      row.appendChild(go);
      if (T.board) row.appendChild(link('Open the board', T.board, true));
      card.appendChild(row);
      host.appendChild(card);
      if (s === 'new' || s === 'working') host.appendChild(doors());
    }

    /* Three doors, so a student at any stage starts in the right place. */
    function doors() {
      var box = el('section', 'aui-stack lp-doors'); box.setAttribute('aria-label', 'Where are you with this topic?');
      box.appendChild(el('h2', 'aui-h2', 'Where are you with this topic?'));
      var grid = el('div', 'lp-door-grid');
      [['start', 'Starting out', 'A one-screen lesson, then 5 easy questions. No timer.'],
        ['build', 'Building', 'The loop: 10 questions, a fix for every miss, a fresh 10 until you hit 8.'],
        ['ready', 'Test-ready', '10 harder questions at test pace. Misses still get their fix.']].forEach(function (d) {
        if (d[0] === 'start' && !(T.lesson)) return;
        if (d[0] === 'ready' && !o.generate && (o.items || []).filter(function (it) { return (it.difficulty || 2) >= 3; }).length < R.EASY) return;  // not enough hard questions yet
        var b = el('button', 'aui-card aui-card--flat lp-door'); b.type = 'button'; b.setAttribute('data-door', d[0]);
        b.appendChild(el('h3', 'aui-h3', d[1])); b.appendChild(el('p', 'aui-small', d[2]));
        if (st.stage === d[0]) b.appendChild(el('p', 'aui-small lp-last', 'Where you were last time'));
        b.addEventListener('click', function () { st.stage = d[0]; save(); if (d[0] === 'start') lesson(); else if (d[0] === 'ready') start('ready'); else start('round'); });
        grid.appendChild(b);
      });
      box.appendChild(grid);
      box.appendChild(el('p', 'aui-small', 'Not sure? Start with Starting out. You can switch any time.'));
      return box;
    }

    /* Starting out: the hook, plain words, the picture, the rule, one worked example. */
    function lesson() {
      host.textContent = '';
      var L = T.lesson, card = el('article', 'aui-card aui-stack lp-lesson'); card.setAttribute('data-loop-lesson', o.topic);
      card.appendChild(el('p', 'aui-kicker', T.name + ': starting out'));
      card.appendChild(el('h1', 'aui-h2', L.hook));
      card.appendChild(el('p', 'aui-lede', L.plain));
      if (L.picture) { var img = el('img', 'lp-pic'); img.src = L.picture.src; img.alt = L.picture.alt; img.loading = 'lazy'; card.appendChild(img); }
      var ul = el('ul', 'lp-lines'); L.rule.forEach(function (r) { ul.appendChild(el('li', null, r)); }); card.appendChild(ul);
      var ex = el('div', 'aui-card aui-card--flat aui-stack');
      ex.appendChild(el('p', 'aui-kicker', 'Watch one'));
      ex.appendChild(el('p', 'aui-p', L.example.ask));
      var steps = el('ol', 'lp-lines'); steps.hidden = true; L.example.steps.forEach(function (x) { steps.appendChild(el('li', null, x)); });
      var show = btn('Show me', true, 'show'); show.addEventListener('click', function () { steps.hidden = false; show.hidden = true; });
      ex.appendChild(show); ex.appendChild(steps); card.appendChild(ex);
      var row = el('div', 'aui-row lp-acts');
      var go = btn('Try 5 easy ones', false, 'easy'); go.addEventListener('click', function () { start('easy'); }); row.appendChild(go);
      if (T.board) row.appendChild(link('Open the board', T.board, true));
      var back = btn('Back', true, 'home'); back.addEventListener('click', home); row.appendChild(back);
      card.appendChild(row); host.appendChild(card);
      try { window.scrollTo({ top: 0 }); } catch (e) { /* old browser */ }
    }

    function start(kind) {
      var size = kind === 'proof' ? R.PROOF : kind === 'recheck' ? R.RECHECK : kind === 'short' ? R.SHORT : kind === 'easy' ? R.EASY : R.ROUND;
      var lastRound = st.rounds.filter(function (r) { return r.kind === 'round'; }).slice(-1)[0];
      var missed = lastMissed.length ? lastMissed : lastRound && lastRound.right < R.PASS ? lastRound.missedSkills : [];
      var pick = C.pickRound(pool(), st, { size: size, missedSkills: kind === 'round' ? missed : [], minDifficulty: kind === 'proof' ? 2 : kind === 'ready' ? 3 : 0, maxDifficulty: kind === 'easy' ? 2 : 0 });
      run(kind, pick.items, pick.repeats);
    }

    function run(kind, items, repeats) {
      host.textContent = '';
      var head = el('div', 'aui-stack'), i = 0, results = [], setId = 'loop-' + kind + '-' + now().toString(36);
      var title = { round: 'Round ' + (st.rounds.filter(function (r) { return r.kind === 'round'; }).length + 1), proof: 'Prove it', recheck: 'Retention check', short: 'Short round', twins: 'Like the ones you missed', easy: 'Five easy ones', ready: 'Test-ready round' }[kind];
      head.appendChild(el('p', 'aui-kicker', T.name + ': ' + title));
      if (repeats) head.appendChild(el('p', 'aui-small', repeats + ' of these you have seen before: this topic is out of new questions for now.'));
      var timer = null, tick = null;
      if (kind === 'proof' || kind === 'ready') { timer = el('p', 'aui-small lp-timer', 'Test pace: under 90 seconds each.'); head.appendChild(timer); }
      var bar = el('div', 'aui-meter'), fill = el('span'); fill.style.width = '0%'; bar.appendChild(fill); head.appendChild(bar);
      var slot = el('div'); host.appendChild(head); host.appendChild(slot);
      function show() {
        if (tick) clearInterval(tick);
        if (i >= items.length) return done();
        fill.style.width = Math.round(100 * i / items.length) + '%';
        var item = items[i], t0 = Date.now();
        if (timer) tick = setInterval(function () { var s = Math.round((Date.now() - t0) / 1000); timer.textContent = 'Test pace: under 90 seconds. ' + s + ' s'; }, 1000);
        window.AceQuestion.mount(slot, item, {
          number: i + 1, total: items.length, label: T.name, confidence: false, seeFrom: 'set',
          nextLabel: i + 1 >= items.length ? 'See how you did' : 'Next question',
          onAnswer: function (res) {
            if (tick) clearInterval(tick);
            var r = { item: item, picked: res.picked, ok: res.ok, ms: res.ms, change: res.change, reason: null };
            results.push(r);
            if (window.AceRecord) window.AceRecord.record({ item: item, picked: res.picked, answer: res.answer, ok: res.ok, ms: res.ms, src: o.src || 'loop', set: setId, first: res.first, changes: res.changes, change: res.change });
          },
          onReason: function (reason) { var r = results[results.length - 1]; if (r) r.reason = reason; if (window.AceRecord && window.AceRecord.repairReason) window.AceRecord.repairReason(item.id, reason); },
          onNext: function () { i += 1; show(); try { window.scrollTo({ top: 0 }); } catch (e) { /* old browser */ } }
        });
      }
      function done() {
        fill.style.width = '100%'; slot.textContent = '';
        if (kind === 'twins' || kind === 'easy') { results.forEach(function (r) { st.seen[r.item.id] = now(); }); save(); return results_(kind, results, null); }
        var out = kind === 'round' || kind === 'ready' ? C.afterRound(st, results, now()) : kind === 'proof' ? C.afterProof(st, results, now())
          : kind === 'recheck' ? C.afterRecheck(st, results, now()) : C.afterShort(st, results, now());
        save(); results_(kind, results, out);
      }
      show();
    }

    function results_(kind, results, out) {
      host.textContent = '';
      var right = results.filter(function (r) { return r.ok; }).length, total = results.length;
      var card = el('div', 'aui-card aui-stack'); card.setAttribute('data-loop-done', kind); card.setAttribute('data-loop-right', String(right));
      card.appendChild(el('p', 'aui-kicker', T.name));
      var head, line;
      if (kind === 'easy') {
        head = right + ' of ' + total + '.';
        line = right >= R.EASY_PASS ? 'That is the idea. Ready for the loop.' : 'Have another look at the lesson, then try 5 more. No rush.';
      } else if (kind === 'round' || kind === 'ready') {
        head = right + ' of ' + total + (out.passed ? '. Passed.' : '. Pass is ' + R.PASS + '.');
        line = out.passed ? 'Come back tomorrow to prove it sticks.' : out.next === 'help' ? 'Three rounds in, this one needs a different angle. Pick one below before the next round.' : 'Work through the fixes below, then take a fresh 10.';
      } else if (kind === 'proof') { head = out.mastered ? 'Mastered.' : right + ' of ' + total + ' clean.'; line = out.mastered ? 'Retention check in 7 days.' : out.later ? 'It takes all 3 right, first pick, under 90 seconds each. Try again with new questions.' : 'Proof counts from tomorrow.'; }
      else if (kind === 'recheck') { head = out.held ? 'It stuck.' : right + ' of ' + total + '.'; line = out.held ? 'Next check in 2 weeks.' : 'It slipped a little. A short round of 5 brings it back.'; }
      else if (kind === 'short') { head = right + ' of ' + total + '.'; line = out.cleared ? 'Back to mastered. Next check in 7 days.' : 'Take the fixes, then another short round.'; }
      else { head = right + ' of ' + total + '.'; line = 'Now the fresh 10.'; }
      card.appendChild(el('h2', 'aui-h2', head)); card.appendChild(el('p', 'aui-p', line));
      host.appendChild(card);

      var misses = results.filter(function (r) { return !r.ok; });
      lastMissed = []; misses.forEach(function (m) { var k = C.key(m.item); if (lastMissed.indexOf(k) < 0) lastMissed.push(k); });
      var med = C.median(results.map(function (r) { return r.ms; }));
      misses.forEach(function (m, n) { host.appendChild(fixCard(m, med, n)); });

      var isRound = kind === 'round' || kind === 'ready';
      var acts = el('div', 'aui-row lp-acts');
      if (isRound && out.next === 'help') {
        if (T.page) acts.appendChild(link(T.pageName || 'Lesson', T.page));
        acts.appendChild(link('Ask about a 1:1', 'https://acethedat.com/contact.html', true));
      }
      if (o.generate && misses.length && kind !== 'twins') {
        var tw = btn('Try ' + Math.min(4, misses.length * 2) + ' like the ones you missed', true, 'twins');
        tw.addEventListener('click', function () {
          var kinds = []; misses.forEach(function (m) { if (kinds.indexOf(m.item.sub) < 0) kinds.push(m.item.sub); });
          run('twins', o.generate(Math.min(4, misses.length * 2), seed++, kinds), 0);
        });
        acts.appendChild(tw);
      }
      if (kind === 'easy') {
        var ok = right >= R.EASY_PASS;
        if (!ok) { var again = btn('Read the lesson again', true, 'lesson'); again.addEventListener('click', lesson); acts.appendChild(again); }
        var nx = btn(ok ? 'Start the loop' : 'Try 5 more', false, 'next');
        nx.addEventListener('click', function () { if (ok) { st.stage = 'build'; save(); start('round'); } else start('easy'); });
        acts.appendChild(nx); host.appendChild(acts); try { window.scrollTo({ top: 0 }); } catch (e) { /* old browser */ } return;
      }
      var next = btn(isRound && !out.passed ? 'Fresh 10' : 'Done', false, 'next');
      next.addEventListener('click', function () { if (isRound && !out.passed || kind === 'twins') start('round'); else if (kind === 'short' && !out.cleared) start('short'); else home(); });
      acts.appendChild(next);
      if (!(isRound && !out.passed)) { var back = btn('Back to the topic', true, 'home'); back.addEventListener('click', home); acts.appendChild(back); }
      host.appendChild(acts);
      try { window.scrollTo({ top: 0 }); } catch (e) { /* old browser */ }
    }

    /* One miss: the question, why (tapped, or guessed and editable), and its fix. */
    function fixCard(m, med, n) {
      var box = el('section', 'aui-card aui-card--flat aui-stack lp-fix'); box.setAttribute('data-fix', String(n));
      var stem = m.item.stem.length > 140 ? m.item.stem.slice(0, 137) + '...' : m.item.stem;
      box.appendChild(el('p', 'aui-small', 'Missed: ' + stem));
      var guess = C.guessReason(m, med), reason = m.reason || guess, body = el('div', 'aui-stack');
      var chips = el('div', 'lp-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Why did you miss it?');
      Object.keys(K.REASONS).forEach(function (r) {
        var c = btn(K.REASONS[r], r !== reason, null); c.classList.add('aui-btn--sm'); c.setAttribute('aria-pressed', r === reason ? 'true' : 'false'); c.setAttribute('data-reason', r);
        c.addEventListener('click', function () { reason = r; m.reason = r; if (window.AceRecord && window.AceRecord.repairReason) window.AceRecord.repairReason(m.item.id, r); paint(); });
        chips.appendChild(c);
      });
      box.appendChild(el('p', 'aui-small lp-why', m.reason ? 'You said:' : guess ? 'Our guess, tap to change:' : 'Why did you miss it?'));
      box.appendChild(chips); box.appendChild(body);
      function paint() {
        [].forEach.call(chips.children, function (c) { var on = c.getAttribute('data-reason') === reason; c.className = 'aui-btn aui-btn--sm' + (on ? '' : ' aui-btn--quiet'); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        body.textContent = '';
        if (!reason) return;
        var f = K.fix(reason, m.item, m.picked);
        body.appendChild(el('h3', 'aui-h3', f.title));
        var ul = el('ul', 'lp-lines'); f.lines.forEach(function (l) { ul.appendChild(el('li', null, l)); }); body.appendChild(ul);
        if (f.links.length) { var lr = el('div', 'aui-row'); f.links.forEach(function (x) { var a = link(x.text, x.href, true); a.classList.add('aui-btn--sm'); lr.appendChild(a); }); body.appendChild(lr); }
        body.appendChild(el('p', 'aui-small lp-clip', 'Video from your coach for this skill: coming soon.'));
      }
      paint();
      return box;
    }

    home();
    return { state: function () { return st; } };
  }
  window.AceLoop = { version: 1, mount: mount };
})();
