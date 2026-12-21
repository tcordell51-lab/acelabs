// Answer-log analytics (2026-12-21): pacing, confidence, retention, weekly counts.
// node --test tests/shell/ace-analytics.test.js      All data here is made up.
const test = require('node:test');
const assert = require('node:assert');
const A = require('../../shared/ace-analytics.js');

const DAY = 864e5;
const NOW = new Date(2026, 11, 21, 12).getTime();           // Monday Dec 21, 2026, local noon
let seq = 0;
const row = (o) => Object.assign({ id: 'q' + (++seq), section: 'ochem', topic: 'sn2', ok: true, ms: 40000, at: NOW, assisted: false, set: '' }, o);
const many = (n, o) => Array.from({ length: n }, (_, i) => row(typeof o === 'function' ? o(i) : o));

test('pacing: medians, the exam reference, quick misses and long misses', () => {
  const rows = [
    ...many(12, { ok: true, ms: 40000 }),
    ...many(4, { ok: false, ms: 10000 }),             // under half the median: quick misses
    ...many(4, { ok: false, ms: 120000 }),            // over twice the median: long misses
    ...many(6, { ok: true, ms: 90000, topic: 'spectroscopy' }),
    row({ ms: 0 }), row({ ms: 45 * 60000 }),          // no time logged, and a walked-away tab
    row({ assisted: true, ms: 5000, ok: false }),     // help was open: never counted
  ];
  const p = A.pacing(rows);
  assert.strictEqual(p.n, 26);
  const s = p.sections[0];
  assert.deepStrictEqual([s.section, s.n, s.enough, s.examSec], ['ochem', 26, true, 54]);
  assert.strictEqual(s.medianSec, 40);
  assert.strictEqual(s.wrong, 8);
  assert.strictEqual(s.quickMisses, 4);
  assert.strictEqual(s.longMisses, 4);
  assert.strictEqual(s.slowestTopics[0].topic, 'spectroscopy');
  assert.deepStrictEqual([s.slowestTopics[0].n, s.slowestTopics[0].right, s.slowestTopics[0].medianSec], [6, 6, 90]);
});

test('pacing: under the floor it reports the count and does not call it enough', () => {
  const p = A.pacing(many(6, { section: 'qr', topic: 'probability' }));
  assert.strictEqual(p.sections[0].enough, false);
  assert.strictEqual(p.enough, false);
  assert.strictEqual(A.pacing([]).sections.length, 0);
  // one diagnostic section (15 timed answers) is enough to show
  assert.strictEqual(A.pacing(many(15, { section: 'qr', topic: 'probability' })).sections[0].enough, true);
});

test('exam seconds per question match the real section timings', () => {
  assert.deepStrictEqual(A.EXAM_SEC, { bio: 90 * 60 / 100, gchem: 54, ochem: 54, pat: 60 * 60 / 90, rc: 60 * 60 / 50, qr: 45 * 60 / 40 });
});

test('withinTest: thirds of one timed set show where time and accuracy went', () => {
  const rows = many(30, (i) => ({ set: 'fl1', at: NOW + i * 1000, ms: i < 20 ? 50000 : 15000, ok: i < 20 }));
  const t = A.withinTest(rows.concat(many(5, { set: 'other' })), 'fl1');
  assert.deepStrictEqual(t.map((x) => [x.n, x.right, x.medianSec]), [[10, 10, 50], [10, 10, 50], [10, 0, 15]]);
  assert.strictEqual(A.withinTest(rows.slice(0, 10), 'fl1'), null);
});

test('confidence: sure and wrong is grouped by topic; guessed and right is counted', () => {
  const rows = [
    ...many(10, { conf: 'sure', ok: true }),
    ...many(3, { conf: 'sure', ok: false, topic: 'acids' }),
    row({ conf: 'sure', ok: false, topic: 'sn1', section: 'ochem' }),
    ...many(4, { conf: 'unsure', ok: false }),
    ...many(3, { conf: 'guess', ok: true }),
    row({ conf: 'sure', ok: false, assisted: true }),   // not counted
    row({ ok: false }),                                 // unrated: not counted
  ];
  const c = A.confidence(rows);
  assert.strictEqual(c.n, 21);
  assert.strictEqual(c.enough, true);
  assert.deepStrictEqual(c.by.sure, { n: 14, right: 10 });
  assert.strictEqual(c.sureWrongTotal, 4);
  assert.deepStrictEqual(c.sureWrong.map((g) => [g.name, g.n, g.ids.length]), [['acids', 3, 3], ['sn1', 1, 1]]);
  assert.strictEqual(c.guessedRight, 3);
  assert.strictEqual(A.confidence(many(5, { conf: 'sure' })).enough, false);
});

test('retention: what held, what slipped, what keeps coming back', () => {
  const e = (o) => Object.assign({ id: 'r' + (++seq), section: 'gchem', topic: 'ph', topicName: 'pH basics', wins: [], resets: 0, cleared: 0, due: NOW + DAY, reason: null }, o);
  const record = { repair: {} };
  [
    e({ cleared: NOW - DAY, wins: [1, 2, 3], reason: 'know' }),                 // cleared with no slip
    e({ cleared: NOW - DAY, wins: [1, 2, 3], resets: 1, reason: 'know' }),      // cleared after a slip
    e({ wins: [NOW - 3 * DAY], reason: 'time' }),                              // held its first return
    e({ wins: [NOW - 3 * DAY] }),
    e({ resets: 3, reason: 'trap', skillName: 'Buffers' }),                    // stubborn
    e({ resets: 2, reason: 'trap', due: NOW - 3 * DAY }),                      // stubborn and overdue
    e({}),                                                                     // never came back yet
    null,
  ].forEach((x, i) => { record.repair['k' + i] = x; });
  const r = A.retention(record, NOW);
  assert.deepStrictEqual([r.opened, r.cleared, r.open, r.overdue], [7, 2, 5, 1]);
  assert.deepStrictEqual([r.cameBack, r.heldFirstTime, r.slipped, r.clearedClean], [6, 3, 3, 1]);
  assert.deepStrictEqual(r.byReason.trap, { n: 2, slipped: 2 });
  assert.deepStrictEqual(r.byReason.know, { n: 2, slipped: 1 });
  assert.deepStrictEqual(r.stubborn.map((s) => [s.name, s.resets]), [['Buffers', 3], ['pH basics', 2]]);
  assert.strictEqual(r.enough, true);
  assert.strictEqual(A.retention({}, NOW).enough, false);
});

test('trends: raw counts per Monday week, first against latest, nothing projected', () => {
  const wk = (weeksAgo, n, right, section) => many(n, (i) => ({ at: NOW - weeksAgo * 7 * DAY + i * 1000, ok: i < right, section: section || 'bio', topic: 'cells' }));
  const rows = [...wk(3, 12, 5), ...wk(2, 4, 4), ...wk(1, 20, 14), ...wk(0, 15, 12), ...wk(0, 10, 3, 'qr'), ...many(3, { assisted: true, at: NOW })];
  const t = A.trends(rows, NOW);
  assert.deepStrictEqual(t.weeks.map((w) => [w.label, w.n, w.right]), [['2026-11-30', 12, 5], ['2026-12-07', 4, 4], ['2026-12-14', 20, 14], ['2026-12-21', 25, 15]]);
  assert.strictEqual(t.enough, true);
  // the 4-answer week is skipped as a comparison point; QR has one solid week only, so no movement row
  assert.deepStrictEqual(t.movement, [{ section: 'bio', name: 'Biology', first: { week: '2026-11-30', n: 12, right: 5 }, latest: { week: '2026-12-21', n: 15, right: 12 } }]);
  assert.strictEqual(t.from, '2026-11-30');
  assert.strictEqual(A.trends(wk(0, 30, 20), NOW).enough, false);
});

test('compute: one call, and it never returns a score, a percentile or a prediction', () => {
  const out = A.compute({ attempts: [...many(25, { conf: 'sure' }), row({ assisted: true })], record: { repair: {} }, now: NOW });
  assert.deepStrictEqual(out.basis, { answers: 25, assistedLeftOut: 1, logCap: 2000 });
  assert.deepStrictEqual(Object.keys(out), ['basis', 'pacing', 'confidence', 'retention', 'trends']);
  assert.ok(!/score|percentile|predict|estimate|projected/i.test(JSON.stringify(out)));
  assert.doesNotThrow(() => A.compute());
});
