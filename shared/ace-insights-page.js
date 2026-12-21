/* ace-insights-page.js : the "Under the numbers" cards on Progress (/progress/).
   Reads AceRecord, asks AceAnalytics for the counts, writes four cards: Pacing, Sure and wrong,
   What stuck, Week by week. Under each floor it shows how many answers it has and how many it
   needs, never a conclusion. No score predictions, no pace or streak language. */
(function () {
  'use strict';
  var R = window.AceRecord, A = window.AceAnalytics, host = document.getElementById('insights');
  if (!R || !A || !host) return;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function card(id, title) {
    var s = el('section', 'loop-panel ins'); s.setAttribute('aria-labelledby', id); s.setAttribute('data-insight', id.replace('ins-', ''));
    var h = el('h2', null, title); h.id = id; s.appendChild(h); host.appendChild(s); return s;
  }
  function need(s, have, floor, what) {
    s.setAttribute('data-enough', '0');
    s.appendChild(el('p', 'aui-small', have + ' of the ' + floor + ' ' + what + ' this needs. It fills in as you answer.'));
  }
  function pct(right, n) { return n ? Math.round(100 * right / n) : 0; }
  function row(parent, left, right, sub) {
    var r = el('div', 'ins-row'), top = el('div', 'ins-top');
    top.appendChild(el('b', null, left)); top.appendChild(el('span', null, right)); r.appendChild(top);
    if (sub) r.appendChild(el('p', 'aui-small', sub));
    parent.appendChild(r); return r;
  }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function sec1(x) { return (Math.round(x * 10) / 10) + ' s'; }

  var out = A.compute({ attempts: R.attempts(), record: (R.exportAll && R.exportAll().record) || {}, now: Date.now() });
  host.setAttribute('data-answers', String(out.basis.answers));

  /* ---- pacing ---- */
  var p = card('ins-pacing', 'Where your time goes');
  var ps = out.pacing.sections.filter(function (s) { return s.enough; });
  if (!ps.length) need(p, out.pacing.sections.reduce(function (m, x) { return Math.max(m, x.n); }, 0), A.FLOOR.pacingSection, 'timed answers in one section');
  else {
    p.setAttribute('data-enough', '1');
    p.appendChild(el('p', 'aui-small', 'Your middle time per question, beside what the real section allows. Answers with a lesson or picture open are left out.'));
    ps.forEach(function (s) {
      var bits = [];
      if (s.quickMisses) bits.push(s.quickMisses + ' of your ' + s.wrong + ' misses took under half your usual time: slow down on those and read the question twice.');
      if (s.longMisses) bits.push(s.longMisses + ' took over twice your usual time and still missed: that is a topic to learn, not a clock problem.');
      if (s.slowestTopics.length) bits.push('Most time: ' + s.slowestTopics.map(function (t) { return t.name + ' (' + sec1(t.medianSec) + ', ' + t.right + ' of ' + t.n + ' right)'; }).join('; ') + '.');
      var r = row(p, s.name, sec1(s.medianSec) + ' yours, ' + sec1(s.examSec) + ' on the exam', bits.join(' '));
      r.setAttribute('data-section', s.section); r.setAttribute('data-median', String(s.medianSec));
    });
  }

  /* ---- confidence ---- */
  var c = card('ins-sure', 'Sure, and wrong');
  var cf = out.confidence;
  if (!cf.enough) need(c, cf.n, A.FLOOR.confidence, 'answers with a confidence mark');
  else {
    c.setAttribute('data-enough', '1'); c.setAttribute('data-sure-wrong', String(cf.sureWrongTotal));
    c.appendChild(el('p', 'aui-small', 'When you marked Sure you were right ' + cf.by.sure.right + ' of ' + cf.by.sure.n + ' times. The misses below are the ones worth the most: you believed something that is not so.'));
    if (!cf.sureWrong.length) c.appendChild(el('p', 'aui-small', 'None so far. Every answer you were sure of was right.'));
    cf.sureWrong.slice(0, 5).forEach(function (g) { row(c, cap(g.name || g.sectionName), g.n + (g.n === 1 ? ' miss' : ' misses'), g.sectionName); });
    if (cf.guessedRight) c.appendChild(el('p', 'aui-small', cf.guessedRight + (cf.guessedRight === 1 ? ' right answer was' : ' right answers were') + ' marked Guess. Treat those as misses when you review.'));
  }

  /* ---- retention ---- */
  var t = card('ins-stuck', 'What stuck');
  var rt = out.retention;
  if (!rt.enough) need(t, rt.cameBack, A.FLOOR.retention, 'misses that have come back in Repair');
  else {
    t.setAttribute('data-enough', '1');
    t.appendChild(el('p', 'aui-small', 'Each miss comes back after 1, 3 and 7 days. This is how those returns went.'));
    row(t, 'Held every time so far', rt.heldFirstTime + ' of ' + rt.cameBack);
    row(t, 'Missed again on a return', rt.slipped + ' of ' + rt.cameBack);
    row(t, 'Cleared for good', String(rt.cleared), rt.open + ' still in Repair' + (rt.overdue ? ', ' + rt.overdue + ' waiting on you' : '') + '.');
    if (rt.stubborn.length) t.appendChild(el('p', 'aui-small', 'Keeps coming back: ' + rt.stubborn.map(function (s) { return s.name + ' (' + s.sectionName + ')'; }).join(', ') + '. Bring these to a session or open the lesson before the next return.'));
  }

  /* ---- week by week ---- */
  var w = card('ins-weeks', 'Week by week');
  var tr = out.trends;
  if (!tr.enough) need(w, tr.weeks.filter(function (x) { return x.n >= A.FLOOR.trendWeek; }).length, 2, 'weeks with 10 or more answers');
  else {
    w.setAttribute('data-enough', '1');
    w.appendChild(el('p', 'aui-small', 'Right answers out of answers given, by week. Counts only.'));
    tr.weeks.slice(-6).forEach(function (x) { row(w, 'Week of ' + x.label, x.right + ' of ' + x.n, null).setAttribute('data-week', x.label); });
    tr.movement.forEach(function (m) {
      w.appendChild(el('p', 'aui-small', m.name + ': ' + m.first.right + ' of ' + m.first.n + ' (' + pct(m.first.right, m.first.n) + '%) in the week of ' + m.first.week + ', ' + m.latest.right + ' of ' + m.latest.n + ' (' + pct(m.latest.right, m.latest.n) + '%) in the week of ' + m.latest.week + '.'));
    });
  }
})();
