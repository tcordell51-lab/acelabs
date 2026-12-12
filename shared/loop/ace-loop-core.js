/* ace-loop-core.js : the mastery loop's rules, with no page code, so node can test them.

   The loop (Thomas, Dec 2, 2026; mastery rule from his OChem decisions, Nov 17, 2026):
     Round       10 questions on one topic, spread across its skills.
     Fix         every miss gets a fix chosen by why it was missed (the five shared reasons).
     Next round  10 questions the student has not seen: up to 6 on the skills just missed, the rest
                 spread over the topic so nothing slips.
     Passed      8 of 10 or better in one round.
     Help        after 3 rounds below 8 the page offers the board, the lesson and a 1:1 instead of a 4th.
     Mastered    on a later day than the pass: 3 test-level questions right in a row, first try,
                 each inside 90 seconds.
     Recheck     7 days after mastery, 3 questions. A miss marks the topic rusty; a 5-question short
                 round at 4 of 5 clears it and sets the next recheck 7 days out.

   State per topic (stored by ace-loop.js under ace.v1.loop, key "section|topic"):
     { rounds: [{ at, right, total, missedSkills, kind }], seen: { id: time }, attempt: n,
       passedAt, masteredAt, recheckAt, rusty }

   AceLoopCore.blank(), .status(st, now), .pickRound(pool, st, o), .afterRound(st, results, now),
   .afterProof(st, results, now), .afterRecheck(st, results, now), .afterShort(st, results, now),
   .guessReason(res, medianMs), .median(list), .dayKey(t), constants in .RULES */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AceLoopCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RULES = { EASY: 5, EASY_PASS: 4, ROUND: 10, PASS: 8, MAX_ROUNDS: 3, FOCUS: 6, PROOF: 3, PROOF_MS: 90000, RECHECK: 3, RECHECK_DAYS: 7, SHORT: 5, SHORT_PASS: 4 };
  var DAY = 864e5;

  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function startOfDay(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function blank() { return { rounds: [], seen: {}, attempt: 0, passedAt: 0, masteredAt: 0, recheckAt: 0, rusty: false }; }

  function rng(seed) { var s = seed >>> 0; return function () { s += 0x6D2B79F5; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* The finest skill an item names: a generated item's sub-skill, else the bank skill. */
  function key(it) { return (it && (it.sub || it.skill)) || ''; }

  /* n items spread over skills: one from each skill in turn, so a round never piles onto one skill. */
  function spread(list, n, rnd) {
    var by = {}, order = [];
    shuffle(list, rnd).forEach(function (it) { var k = key(it); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(it); });
    var out = [];
    while (out.length < n) {
      var took = false;
      for (var i = 0; i < order.length && out.length < n; i++) { var g = by[order[i]]; if (g.length) { out.push(g.shift()); took = true; } }
      if (!took) break;
    }
    return out;
  }

  /* o: { size, missedSkills, rnd, minDifficulty, maxDifficulty, focus }. Returns { items, repeats }: repeats counts
     questions the student has seen before, used only when the topic runs out of new ones. */
  function pickRound(pool, st, o) {
    o = o || {}; st = st || blank();
    var size = o.size || RULES.ROUND, rnd = o.rnd || Math.random, missed = o.missedSkills || [];
    var ok = pool.filter(function (it) { var d = it.difficulty || 2; return (!o.minDifficulty || d >= o.minDifficulty) && (!o.maxDifficulty || d <= o.maxDifficulty); });
    if (ok.length < size) ok = pool.slice();
    var unseen = ok.filter(function (it) { return !st.seen[it.id]; });
    var focusN = missed.length ? Math.min(o.focus == null ? RULES.FOCUS : o.focus, size) : 0;
    var focus = spread(unseen.filter(function (it) { return missed.indexOf(key(it)) >= 0; }), focusN, rnd);
    var used = {}; focus.forEach(function (it) { used[it.id] = 1; });
    var rest = spread(unseen.filter(function (it) { return !used[it.id]; }), size - focus.length, rnd);
    var items = focus.concat(rest), repeats = 0;
    if (items.length < size) {
      items.forEach(function (it) { used[it.id] = 1; });
      var old = ok.filter(function (it) { return !used[it.id]; }).sort(function (a, b) { return (st.seen[a.id] || 0) - (st.seen[b.id] || 0); });
      while (items.length < size && old.length) { items.push(old.shift()); repeats += 1; }
    }
    return { items: shuffle(items, rnd), repeats: repeats };
  }

  function score(results) {
    var right = 0, skills = [];
    results.forEach(function (r) { if (r.ok) right += 1; else if (r.item && skills.indexOf(key(r.item)) < 0) skills.push(key(r.item)); });
    return { right: right, total: results.length, missedSkills: skills };
  }
  function markSeen(st, results, now) { results.forEach(function (r) { if (r.item) st.seen[r.item.id] = now; }); }

  /* A full round. next: 'passed' | 'again' | 'help'. */
  function afterRound(st, results, now) {
    var s = score(results), passed = s.total >= RULES.ROUND && s.right >= RULES.PASS;
    markSeen(st, results, now);
    st.attempt = (st.attempt || 0) + 1;
    st.rounds.push({ at: now, right: s.right, total: s.total, missedSkills: s.missedSkills, kind: 'round' });
    if (passed) { if (!st.passedAt) st.passedAt = now; st.attempt = 0; }
    var next = passed ? 'passed' : st.attempt >= RULES.MAX_ROUNDS ? 'help' : 'again';
    if (next === 'help') st.attempt = 0;
    return { right: s.right, total: s.total, missedSkills: s.missedSkills, passed: passed, next: next };
  }

  /* Prove it: all 3 right, first pick, on a later day than the pass. */
  function afterProof(st, results, now) {
    markSeen(st, results, now);
    var clean = results.length >= RULES.PROOF && results.every(function (r) { return r.ok && (!r.change || r.change === 'none') && !(r.ms > RULES.PROOF_MS); });
    var later = st.passedAt && dayKey(now) !== dayKey(st.passedAt);
    st.rounds.push({ at: now, right: score(results).right, total: results.length, missedSkills: score(results).missedSkills, kind: 'proof' });
    if (clean && later) { st.masteredAt = now; st.recheckAt = startOfDay(now) + RULES.RECHECK_DAYS * DAY; st.rusty = false; }
    return { mastered: !!(clean && later), clean: clean, later: !!later };
  }

  function afterRecheck(st, results, now) {
    markSeen(st, results, now);
    var s = score(results), held = s.right === results.length;
    st.rounds.push({ at: now, right: s.right, total: s.total, missedSkills: s.missedSkills, kind: 'recheck' });
    if (held) st.recheckAt = startOfDay(now) + 2 * RULES.RECHECK_DAYS * DAY; else st.rusty = true;
    return { held: held, right: s.right, total: s.total, missedSkills: s.missedSkills };
  }

  function afterShort(st, results, now) {
    markSeen(st, results, now);
    var s = score(results), cleared = s.right >= RULES.SHORT_PASS;
    st.rounds.push({ at: now, right: s.right, total: s.total, missedSkills: s.missedSkills, kind: 'short' });
    if (cleared) { st.rusty = false; st.recheckAt = startOfDay(now) + RULES.RECHECK_DAYS * DAY; }
    return { cleared: cleared, right: s.right, total: s.total, missedSkills: s.missedSkills };
  }

  /* new | working | passed (prove it tomorrow) | proof (prove it today) | mastered | recheck | rusty */
  function status(st, now) {
    st = st || blank();
    if (st.masteredAt) { if (st.rusty) return 'rusty'; if (now >= st.recheckAt) return 'recheck'; return 'mastered'; }
    if (st.passedAt) return dayKey(now) === dayKey(st.passedAt) ? 'passed' : 'proof';
    return st.rounds.length ? 'working' : 'new';
  }

  function median(list) { var a = list.filter(function (x) { return x > 0; }).sort(function (x, y) { return x - y; }); if (!a.length) return 0; var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }

  /* The reason when the student skips the tap. null means "ask". Order: a switched answer, a slow
     answer (over twice their usual time this round), a wrong choice the bank names as a trap. */
  function guessReason(res, medianMs) {
    if (!res || res.ok) return null;
    if (res.change === 'r2w' || res.change === 'w2w') return 'changed';
    if (medianMs && res.ms > 2 * medianMs) return 'time';
    var it = res.item || {};
    if (it.traps && it.traps[res.picked]) return 'trap';
    return null;
  }

  return { RULES: RULES, blank: blank, status: status, pickRound: pickRound, afterRound: afterRound, afterProof: afterProof,
    afterRecheck: afterRecheck, afterShort: afterShort, guessReason: guessReason, median: median, dayKey: dayKey, rng: rng, spread: spread, key: key };
});
