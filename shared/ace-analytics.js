/* ace-analytics.js : what the answer log says, beyond right and wrong.

   Pure. It reads the rows AceRecord already keeps (ace.v1.attempts, ace.v1.record) and returns
   plain numbers. No storage, no network, no DOM, so the same file runs on the student's Progress
   page, in the coach view and in node tests.

     AceAnalytics.compute({ attempts, record, now }) ->
       { basis, pacing, confidence, retention, trends }

   Rules carried from the product:
     - raw counts only. No estimated score, no percentile, no prediction.
     - no pace-shaming and no streak language. Pacing says where time went, not that the
       student is slow.
     - answers given with help open (assisted) never count. Neither do answers with no time
       logged, for pacing.
     - every block says how many answers it stands on and carries `enough`. Under the floor the
       page shows the count and says it is too few to read, never a conclusion.

   Floors (answers): pacing 15 per section (one diagnostic section) and 5 per topic; confidence 20 rated answers;
   retention 5 misses that have come back at least once; trends 2 weeks with 10 answers each. */
(function (root) {
  'use strict';
  var DAY = 864e5;
  var SECTIONS = [['bio', 'Biology'], ['gchem', 'Gen Chem'], ['ochem', 'Organic Chem'], ['pat', 'PAT'], ['rc', 'Reading'], ['qr', 'QR']];
  var NAME = {}; SECTIONS.forEach(function (s) { NAME[s[0]] = s[1]; });
  /* Seconds per question the real exam allows, from the ADA guide: 100 science items in 90 min,
     90 PAT in 60, 50 Reading in 60, 40 QR in 45. Shown beside the student's own median as a
     reference line only. */
  var EXAM_SEC = { bio: 54, gchem: 54, ochem: 54, pat: 40, rc: 72, qr: 67.5 };
  var FLOOR = { pacingSection: 15, pacingTopic: 5, confidence: 20, retention: 5, trendWeek: 10 };
  /* A single answer longer than this is a walked-away tab, not thinking time. */
  var MAX_MS = 10 * 60 * 1000;

  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function sec(ms) { return Math.round(ms / 100) / 10; }
  function label(t) { return String(t || '').replace(/[-_]/g, ' '); }
  function own(rows) { return rows.filter(function (r) { return r && !r.assisted; }); }
  function weekStart(t) {
    var d = new Date(t); d.setHours(0, 0, 0, 0);
    return d.getTime() - ((d.getDay() + 6) % 7) * DAY;   // Monday
  }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /* ---------------- pacing ---------------- */
  function pacing(rows) {
    var timed = own(rows).filter(function (r) { return r.ms > 0 && r.ms <= MAX_MS; });
    var sections = [];
    SECTIONS.forEach(function (s) {
      var mine = timed.filter(function (r) { return r.section === s[0]; });
      if (!mine.length) return;
      var right = mine.filter(function (r) { return r.ok; }), wrong = mine.filter(function (r) { return !r.ok; });
      var med = median(mine.map(function (r) { return r.ms; }));
      /* Quick misses: wrong, and answered in under half the student's own median for the
         section. These are the ones where more time might have changed the answer. */
      var quick = wrong.filter(function (r) { return r.ms < med * 0.5; }).length;
      /* Long misses: wrong after more than twice the median. Time was spent and it did not
         pay: usually a topic to learn, not a pacing problem. */
      var long_ = wrong.filter(function (r) { return r.ms > med * 2; }).length;
      var byTopic = {};
      mine.forEach(function (r) { var k = r.topic || ''; if (!k) return; (byTopic[k] = byTopic[k] || []).push(r); });
      var topics = Object.keys(byTopic).filter(function (k) { return byTopic[k].length >= FLOOR.pacingTopic; }).map(function (k) {
        var t = byTopic[k];
        return { topic: k, name: label(k), n: t.length, right: t.filter(function (r) { return r.ok; }).length, medianSec: sec(median(t.map(function (r) { return r.ms; }))) };
      }).sort(function (a, b) { return b.medianSec - a.medianSec; });
      sections.push({
        section: s[0], name: s[1], n: mine.length, enough: mine.length >= FLOOR.pacingSection,
        medianSec: sec(med), examSec: EXAM_SEC[s[0]],
        rightMedianSec: sec(median(right.map(function (r) { return r.ms; }))),
        wrongMedianSec: sec(median(wrong.map(function (r) { return r.ms; }))),
        wrong: wrong.length, quickMisses: quick, longMisses: long_,
        slowestTopics: topics.slice(0, 3),
      });
    });
    return { n: timed.length, sections: sections, enough: sections.some(function (s) { return s.enough; }) };
  }

  /* Where the clock ran out inside one timed test: the answers of one set, in the order given,
     split into thirds. Returns null when the set has fewer than 15 timed answers. */
  function withinTest(rows, setId) {
    var mine = own(rows).filter(function (r) { return r.set === setId && r.ms > 0 && r.ms <= MAX_MS; }).sort(function (a, b) { return a.at - b.at; });
    if (mine.length < 15) return null;
    var third = Math.ceil(mine.length / 3), parts = [mine.slice(0, third), mine.slice(third, third * 2), mine.slice(third * 2)];
    return parts.map(function (p, i) {
      return { part: i + 1, n: p.length, right: p.filter(function (r) { return r.ok; }).length, medianSec: sec(median(p.map(function (r) { return r.ms; }))) };
    });
  }

  /* ---------------- confidence ---------------- */
  function confidence(rows) {
    var rated = own(rows).filter(function (r) { return r.conf === 'sure' || r.conf === 'unsure' || r.conf === 'guess'; });
    var by = { sure: { n: 0, right: 0 }, unsure: { n: 0, right: 0 }, guess: { n: 0, right: 0 } };
    rated.forEach(function (r) { by[r.conf].n += 1; if (r.ok) by[r.conf].right += 1; });
    /* Sure and wrong: the student believes something that is not so. The most valuable list on
       the page for a tutor, so it is grouped by topic with the question ids kept. */
    var groups = {};
    rated.filter(function (r) { return r.conf === 'sure' && !r.ok; }).forEach(function (r) {
      var k = r.section + '|' + (r.topic || '');
      var g = groups[k] = groups[k] || { section: r.section, sectionName: NAME[r.section] || r.section, topic: r.topic || '', name: label(r.topic), n: 0, ids: [], last: 0 };
      g.n += 1; if (g.ids.indexOf(String(r.id)) < 0) g.ids.push(String(r.id)); if (r.at > g.last) g.last = r.at;
    });
    var sureWrong = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return b.n - a.n || b.last - a.last; });
    /* Guessed and right: points that are not banked yet. */
    var luckyRight = by.guess.right;
    return { n: rated.length, enough: rated.length >= FLOOR.confidence, by: by, sureWrong: sureWrong, sureWrongTotal: by.sure.n - by.sure.right, guessedRight: luckyRight };
  }

  /* ---------------- retention ---------------- */
  /* From the Repair queue: a miss comes back after 1, 3 and 7 days and clears on the third
     right answer. `resets` counts the times it was missed again on the way. */
  function retention(record, now) {
    var all = (record && record.repair) || {}, list = Object.keys(all).map(function (k) { return all[k]; }).filter(function (e) { return e && typeof e === 'object'; });
    var out = { opened: list.length, cleared: 0, open: 0, overdue: 0, cameBack: 0, heldFirstTime: 0, slipped: 0, clearedClean: 0, byReason: {}, stubborn: [] };
    list.forEach(function (e) {
      var wins = Array.isArray(e.wins) ? e.wins.length : 0, resets = e.resets || 0, returned = wins > 0 || resets > 0 || !!e.cleared;
      if (e.cleared) { out.cleared += 1; if (!resets) out.clearedClean += 1; }
      else { out.open += 1; if (e.due && e.due < now - DAY) out.overdue += 1; }
      if (returned) {
        out.cameBack += 1;
        if (resets) out.slipped += 1; else out.heldFirstTime += 1;
        var rk = e.reason || 'untagged', b = out.byReason[rk] = out.byReason[rk] || { n: 0, slipped: 0 };
        b.n += 1; if (resets) b.slipped += 1;
      }
      if (resets >= 2 && !e.cleared) out.stubborn.push({ id: String(e.id), section: e.section, sectionName: NAME[e.section] || e.section, name: label(e.skillName || e.topicName || e.topic), resets: resets });
    });
    out.stubborn.sort(function (a, b) { return b.resets - a.resets; });
    out.stubborn = out.stubborn.slice(0, 5);
    out.enough = out.cameBack >= FLOOR.retention;
    return out;
  }

  /* ---------------- trends ---------------- */
  /* Raw counts per week (Monday start) and section, unassisted answers only. The attempt log
     keeps the last 2,000 answers, so `from` says how far back this can see. */
  function trends(rows, now) {
    var mine = own(rows).filter(function (r) { return r.at > 0 && r.at <= now + DAY; });
    var weeks = {}, order = [];
    mine.forEach(function (r) {
      var w = weekStart(r.at), wk = weeks[w];
      if (!wk) { wk = weeks[w] = { start: w, label: ymd(w), n: 0, right: 0, sections: {} }; order.push(w); }
      wk.n += 1; if (r.ok) wk.right += 1;
      var s = wk.sections[r.section] = wk.sections[r.section] || { n: 0, right: 0 };
      s.n += 1; if (r.ok) s.right += 1;
    });
    order.sort(function (a, b) { return a - b; });
    var list = order.map(function (w) { return weeks[w]; });
    var solid = list.filter(function (w) { return w.n >= FLOOR.trendWeek; });
    /* Per section: the first and the latest week that each have 10 or more answers, side by
       side. Two counts, no slope, no projection. */
    var movement = [];
    SECTIONS.forEach(function (s) {
      var have = list.filter(function (w) { return w.sections[s[0]] && w.sections[s[0]].n >= FLOOR.trendWeek; });
      if (have.length < 2) return;
      var a = have[0].sections[s[0]], b = have[have.length - 1].sections[s[0]];
      movement.push({ section: s[0], name: s[1], first: { week: have[0].label, n: a.n, right: a.right }, latest: { week: have[have.length - 1].label, n: b.n, right: b.right } });
    });
    return { weeks: list, from: mine.length ? ymd(Math.min.apply(null, mine.map(function (r) { return r.at; }))) : '', enough: solid.length >= 2, movement: movement };
  }

  function compute(input) {
    input = input || {};
    var rows = Array.isArray(input.attempts) ? input.attempts : [], now = input.now || Date.now();
    var mine = own(rows);
    return {
      basis: { answers: mine.length, assistedLeftOut: rows.length - mine.length, logCap: 2000 },
      pacing: pacing(rows),
      confidence: confidence(rows),
      retention: retention(input.record || {}, now),
      trends: trends(rows, now),
    };
  }

  var api = { compute: compute, pacing: pacing, withinTest: withinTest, confidence: confidence, retention: retention, trends: trends, FLOOR: FLOOR, EXAM_SEC: EXAM_SEC, SECTIONS: SECTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AceAnalytics = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
