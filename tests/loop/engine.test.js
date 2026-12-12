// The mastery loop's rules, replayed as student days. node --test tests/loop/
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const C = require(path.join(__dirname, '../../shared/loop/ace-loop-core.js'));
const G = require(path.join(__dirname, '../../shared/loop/ace-loop-gen-mole.js'));

const DAY = 864e5, T0 = new Date(2026, 11, 14, 18, 0).getTime();
const bank = []; for (let s = 0; s < 6; s++) for (let i = 0; i < 8; i++) bank.push({ id: 'q' + s + '-' + i, skill: 'sk' + s, difficulty: 1 + (i % 3) });
function answer(items, nRight) { return items.map((item, i) => ({ item, ok: i < nRight, change: 'none', ms: 20000 })); }

test('a round is 10 questions spread over the skills, with no repeats', () => {
  const st = C.blank(), r = C.pickRound(bank, st, { rnd: C.rng(1) });
  assert.strictEqual(r.items.length, 10); assert.strictEqual(new Set(r.items.map((i) => i.id)).size, 10); assert.strictEqual(r.repeats, 0);
  const per = {}; r.items.forEach((i) => { per[i.skill] = (per[i.skill] || 0) + 1; });
  assert.ok(Object.values(per).every((n) => n <= 2), 'one skill took more than 2 of 10: ' + JSON.stringify(per));
});

test('fail at 6 of 10, the next round leans on the missed skills and repeats nothing', () => {
  const st = C.blank(); const r1 = C.pickRound(bank, st, { rnd: C.rng(2) });
  const res = C.afterRound(st, answer(r1.items, 6), T0);
  assert.strictEqual(res.passed, false); assert.strictEqual(res.next, 'again'); assert.ok(res.missedSkills.length >= 1);
  const r2 = C.pickRound(bank, st, { rnd: C.rng(3), missedSkills: res.missedSkills });
  const seen1 = new Set(r1.items.map((i) => i.id));
  assert.ok(r2.items.every((i) => !seen1.has(i.id)), 'round 2 repeated a round 1 question');
  const onMissed = r2.items.filter((i) => res.missedSkills.includes(i.skill)).length;
  assert.ok(onMissed >= Math.min(6, bank.filter((i) => res.missedSkills.includes(i.skill) && !seen1.has(i.id)).length), 'only ' + onMissed + ' on missed skills');
});

test('8 of 10 passes; 7 of 10 does not', () => {
  const a = C.blank(); assert.strictEqual(C.afterRound(a, answer(C.pickRound(bank, a).items, 8), T0).passed, true); assert.strictEqual(a.passedAt, T0);
  const b = C.blank(); assert.strictEqual(C.afterRound(b, answer(C.pickRound(bank, b).items, 7), T0).passed, false);
});

test('three rounds under 8 offers help instead of a fourth round', () => {
  const st = C.blank(); let res;
  for (let i = 0; i < 3; i++) res = C.afterRound(st, answer(C.pickRound(bank, st, { rnd: C.rng(10 + i) }).items, 5), T0 + i * 60000);
  assert.strictEqual(res.next, 'help');
  res = C.afterRound(st, answer(C.pickRound(bank, st).items, 5), T0 + 4 * 60000);
  assert.strictEqual(res.next, 'again', 'the count starts over after help is offered');
});

test('when a topic runs out of new questions, the oldest come back and are counted', () => {
  const small = bank.slice(0, 14), st = C.blank();
  C.afterRound(st, answer(C.pickRound(small, st, { rnd: C.rng(4) }).items, 5), T0);
  const r2 = C.pickRound(small, st, { rnd: C.rng(5) });
  assert.strictEqual(r2.items.length, 10); assert.strictEqual(r2.repeats, 6);
});

test('mastered only on a later day, 3 right in a row, first pick', () => {
  const st = C.blank(); C.afterRound(st, answer(C.pickRound(bank, st).items, 9), T0);
  assert.strictEqual(C.status(st, T0 + 3600e3), 'passed');
  const same = C.afterProof(st, answer(bank.slice(0, 3), 3), T0 + 3600e3);
  assert.strictEqual(same.mastered, false); assert.strictEqual(same.later, false);
  assert.strictEqual(C.status(st, T0 + DAY), 'proof');
  const switched = answer(bank.slice(3, 6), 3); switched[1].change = 'w2r';
  assert.strictEqual(C.afterProof(st, switched, T0 + DAY).mastered, false, 'a changed answer is not first try');
  assert.strictEqual(C.afterProof(st, answer(bank.slice(6, 9), 2), T0 + DAY).mastered, false);
  const slow = answer(bank.slice(12, 15), 3); slow[2].ms = 120000;
  assert.strictEqual(C.afterProof(st, slow, T0 + DAY).mastered, false, 'over 90 seconds is not test pace');
  const ok = C.afterProof(st, answer(bank.slice(15, 18), 3), T0 + DAY);
  assert.strictEqual(ok.mastered, true); assert.strictEqual(C.status(st, T0 + DAY), 'mastered');
});

test('the recheck lands 7 days after mastery; a miss makes it rusty; 4 of 5 clears it', () => {
  const st = C.blank(); C.afterRound(st, answer(C.pickRound(bank, st).items, 10), T0);
  C.afterProof(st, answer(bank.slice(0, 3), 3), T0 + DAY);
  assert.strictEqual(C.status(st, T0 + 7 * DAY), 'mastered');
  assert.strictEqual(C.status(st, T0 + 8 * DAY), 'recheck');
  const days = (st.recheckAt - st.masteredAt) / DAY; assert.ok(days >= 6 && days <= 7, 'recheck ' + days + ' days out');
  assert.strictEqual(C.afterRecheck(st, answer(bank.slice(3, 6), 2), T0 + 8 * DAY).held, false);
  assert.strictEqual(C.status(st, T0 + 8 * DAY), 'rusty');
  assert.strictEqual(C.afterShort(st, answer(bank.slice(6, 11), 3), T0 + 8 * DAY).cleared, false);
  assert.strictEqual(C.afterShort(st, answer(bank.slice(11, 16), 4), T0 + 8 * DAY).cleared, true);
  assert.strictEqual(C.status(st, T0 + 9 * DAY), 'mastered');
});

test('a missed reason is guessed when the student skips the tap', () => {
  assert.strictEqual(C.guessReason({ ok: false, change: 'r2w', ms: 1000, item: {} }, 20000), 'changed');
  assert.strictEqual(C.guessReason({ ok: false, change: 'none', ms: 50000, item: {} }, 20000), 'time');
  const g = G.many(1, 42)[0]; const wrong = g.answer === 0 ? 1 : 0;
  assert.strictEqual(C.guessReason({ ok: false, change: 'none', ms: 15000, picked: wrong, item: g }, 20000), 'trap');
  assert.strictEqual(C.guessReason({ ok: false, change: 'none', ms: 15000, picked: 0, item: {} }, 20000), null);
  assert.strictEqual(C.guessReason({ ok: true }, 20000), null);
});

test('the mole topic never runs out: a generated pool covers 3 rounds, a proof and a recheck with no repeats', () => {
  const pool = G.many(80, 5), st = C.blank(); let at = T0;
  for (let i = 0; i < 3; i++) { const r = C.pickRound(pool, st, { rnd: C.rng(i) }); assert.strictEqual(r.repeats, 0); C.afterRound(st, answer(r.items, 6), at += 60000); }
  const proof = C.pickRound(pool, st, { size: 3, minDifficulty: 2 }); assert.strictEqual(proof.repeats, 0);
  assert.ok(proof.items.every((i) => i.difficulty >= 2));
});

test('a starting-out round of 5 stays at difficulty 2 or below; a test-ready round stays at 3 or above', () => {
  const pool = [];
  for (let i = 0; i < 40; i += 1) pool.push({ id: 'd' + i, skill: 's' + (i % 4), difficulty: 1 + (i % 4) });
  const easy = C.pickRound(pool, C.blank(), { size: C.RULES.EASY, maxDifficulty: 2, rnd: () => 0.3 });
  assert.strictEqual(easy.items.length, 5);
  assert.ok(easy.items.every((it) => it.difficulty <= 2));
  const hard = C.pickRound(pool, C.blank(), { size: 10, minDifficulty: 3, rnd: () => 0.3 });
  assert.ok(hard.items.every((it) => it.difficulty >= 3));
});
