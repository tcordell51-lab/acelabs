// Walk-through sign-off: the sitting (who may open it, which cards it holds, how it ends), the
// apply step (batch-wide by the rule), and the serving step (approved records only).
// Runs on a small fixture bank and sidecar with an in-memory decision store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signToken, sessionSecret, SESSION_TYP } from '../../netlify/lib/ace-token.mjs';
import { handleReview } from '../../netlify/functions/ace-bank-review.mjs';
import { buildSitting, serveWalks, checkServed, walkHash, isApproved, withWalk, SAMPLE_SIZE } from '../../netlify/lib/ace-walk-review.mjs';
import { applySitting, resetStale } from '../../scripts/bank/apply-walk-review.mjs';

const SECRET = 'test-handoff-secret-0123456789-abcdefghij';
const ON = { ACE_LABS_SIGN_IN: 'on', ACE_LABS_HANDOFF_SECRET: SECRET };
const KEY = 'review-key-0123456789-abcdefghijklmnop';
const now = () => Math.floor(Date.now() / 1000);
async function token(role, sub = 'S22') { return signToken({ v: 1, typ: SESSION_TYP, sub, role, view: null, ent: ['all'], src: 'portal', iat: now(), exp: now() + 3600 }, await sessionSecret(SECRET)); }
function req(q, { method = 'GET', headers = {}, body } = {}) { return new Request('https://acelabs.netlify.app/.netlify/functions/ace-bank-review' + q, { method, headers, body: body == null ? undefined : JSON.stringify(body) }); }
function fakeStore() { const m = new Map(); return { m, async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; }, async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }

// fixture: 14 OChem items, each with a walk-through; one flagged, two changed, one held back,
// one written for another key (must never reach a card)
const item = (n) => ({ id: 'oc:T' + n, section: 'ochem', topic: 't', topicName: 'T', skill: 's', skillName: 'S', difficulty: 1, stem: 'Stem ' + n + ' with H2O', choices: ['a' + n, 'b' + n, 'c' + n, 'd' + n, 'e' + n], answer: 1, why: 'A long paragraph for item ' + n + '.' });
const rec = (n, extra = {}) => ({ id: 'oc:T' + n, key: 'B', status: 'rewritten', review: 'pending', flag: null,
  explain: { answer: 'Answer line ' + n + ' for H_2O.', trick: { text: 'Draft trick ' + n, draft: true }, steps: ['Step one **bold**.', 'Step two x^{2+}.', 'Step three.'],
    traps: { A: 'Trap A.', C: 'Trap C.', D: 'Trap D.', E: 'Trap E.' }, check: { q: 'Check ' + n + '?', a: 'Yes.' }, sources: ['s'] }, ...extra });
function fixture() {
  const items = [], records = [];
  for (let n = 1; n <= 14; n++) { items.push(item(n)); records.push(rec(n)); }
  records[0].flag = 'stem reworded in the source';
  records[12].served = false;                    // held back: not in the batch
  records[13].key = 'C';                         // written for another key
  return { items, records, must: { 'oc:T2': 'Item stem changed by the audit.', 'oc:T3': 'Walk-through corrected.' } };
}
const optsFor = (data) => ({ walk: { ochem: data } });

test('sitting: every flagged and changed record, plus a seeded sample of 8 from the rest', () => {
  const data = fixture();
  const s = buildSitting('ochem', { ...data, sitting: 1 });
  assert.equal(s.counts.batch, 12);                                  // 14 minus the held-back and the other-key record
  assert.deepEqual(s.cards.slice(0, 3).map((c) => [c.id, c.why]), [['oc:T1', ['flagged']], ['oc:T2', ['changed']], ['oc:T3', ['changed']]]);
  assert.equal(s.counts.sample, SAMPLE_SIZE); assert.equal(s.cards.length, 11);
  assert.deepEqual(s.blocked.map((b) => b.id), ['oc:T14']);
  assert.ok(!s.cards.some((c) => c.id === 'oc:T13' || c.id === 'oc:T14'));
  // the same sitting number draws the same 8; the next sitting draws by a new seed
  const again = buildSitting('ochem', { ...fixture(), sitting: 1 });
  assert.deepEqual(again.cards.map((c) => c.id), s.cards.map((c) => c.id));
  const big = { items: [], records: [], must: {} };
  for (let n = 1; n <= 60; n++) { big.items.push(item(n)); big.records.push(rec(n)); }
  const a = buildSitting('ochem', { ...big, sitting: 1 }).cards.map((c) => c.id), b = buildSitting('ochem', { ...big, sitting: 2 }).cards.map((c) => c.id);
  assert.equal(a.length, 8); assert.notDeepEqual(a, b);
});

test('sitting: closed to everyone but the master coach, same as the question review', async () => {
  const opts = optsFor(fixture());
  assert.equal((await handleReview(req('?walk=ochem'), { env: {}, store: fakeStore(), opts })).status, 503);
  assert.equal((await handleReview(req('?walk=ochem'), { env: ON, store: fakeStore(), opts })).status, 401);
  for (const role of ['student', 'coach']) {
    const t = await token(role);
    assert.equal((await handleReview(req('?walk=ochem', { headers: { 'x-ace-session': t } }), { env: ON, store: fakeStore(), opts })).status, 403);
    assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: { 'x-ace-session': t }, body: { sitting: 1, id: 'oc:T1', decision: 'approve' } }), { env: ON, store: fakeStore(), opts })).status, 403);
    assert.equal((await handleReview(req('?walk=ochem&export=1', { headers: { 'x-ace-session': t } }), { env: ON, store: fakeStore(), opts })).status, 403);
  }
  assert.equal((await handleReview(req('?walk=ochem', { headers: { 'x-ace-review-key': KEY + 'x' } }), { env: { ACE_BANK_REVIEW_KEY: KEY }, store: fakeStore(), opts })).status, 401);
  // a cookie alone may read but not write
  const master = await token('master', 'thomas');
  assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: { cookie: 'ace_session=' + master }, body: { sitting: 1, id: 'oc:T1', decision: 'approve' } }), { env: ON, store: fakeStore(), opts })).status, 401);
  assert.equal((await handleReview(req('?walk=bio', { headers: { 'x-ace-session': master } }), { env: ON, store: fakeStore(), opts })).status, 400);
});

async function sit(store, data, h, decide) {
  const opts = optsFor(data);
  let j = await (await handleReview(req('?walk=ochem', { headers: h }), { env: ON, store, opts })).json();
  for (const c of j.cards) {
    const d = decide(c);
    const r = await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: j.sitting, id: c.id, decision: d.d, note: d.note } }), { env: ON, store, opts });
    assert.equal(r.status, 200, c.id);
  }
  return j;
}

test('sitting: cards show the item as it would ship; all approved ends as batch approved', async () => {
  const data = fixture(), store = fakeStore(), h = { 'x-ace-session': await token('master', 'thomas') }, opts = optsFor(data);
  let j = await (await handleReview(req('?walk=oc', { headers: h }), { env: ON, store, opts })).json();
  assert.equal(j.sitting, 1); assert.equal(j.cards.length, 11); assert.equal(j.counts.flagged, 1); assert.equal(j.counts.changedOnly, 2); assert.equal(j.approvedNow, 0);
  const c = j.cards[0];
  assert.equal(c.item.why, 'Answer line 1 for H₂O.');                       // real subscript, marks gone
  assert.deepEqual(c.item.steps, ['Step one bold.', 'Step two x²⁺.', 'Step three.']);
  assert.deepEqual(c.item.traps, ['Trap A.', null, 'Trap C.', 'Trap D.', 'Trap E.']);
  assert.deepEqual(c.item.check, { q: 'Check 1?', a: 'Yes.' });
  assert.ok(!('trick' in c.item), 'a draft trick is never shown');
  assert.equal(c.reason, 'stem reworded in the source');
  // cannot be completed while cards are open; unknown ids and decisions are refused
  assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, action: 'complete' } }), { env: ON, store, opts })).status, 409);
  assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, id: 'oc:T13', decision: 'approve' } }), { env: ON, store, opts })).status, 404);
  assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, id: 'oc:T1', decision: 'reject' } }), { env: ON, store, opts })).status, 400);
  assert.equal((await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 2, id: 'oc:T1', decision: 'approve' } }), { env: ON, store, opts })).status, 409);
  await sit(store, data, h, () => ({ d: 'approve' }));
  j = await (await handleReview(req('?walk=ochem', { headers: h }), { env: ON, store, opts })).json();
  assert.deepEqual(j.result, { done: true, outcome: 'approved', held: [], open: 0 });
  assert.ok(store.m.has('walk/ochem')); assert.ok([...store.m.keys()].some((k) => k.startsWith('log/') && k.endsWith('-walk-oc:T1')));
  let r = await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, action: 'complete' } }), { env: ON, store, opts });
  assert.equal(r.status, 200); const done = await r.json();
  assert.equal(done.completed.outcome, 'approved'); assert.equal(done.sitting, 2);
  // the next sitting starts clean, with the last one on record; nothing is approved on the sidecar yet
  j = await (await handleReview(req('?walk=ochem', { headers: h }), { env: ON, store, opts })).json();
  assert.equal(j.sitting, 2); assert.ok(j.cards.every((x) => x.status === 'open')); assert.equal(j.last.sitting, 1);
  assert.ok(data.records.every((x) => x.review === 'pending'));

  // the export is what the apply script reads: batch-wide approval, bound to the text
  const exp = await (await handleReview(req('?walk=ochem&export=1', { headers: h }), { env: ON, store, opts })).json();
  assert.equal(exp.kind, 'ace-walk-review'); assert.equal(exp.sittings.length, 1);
  const res = applySitting('ochem', data, exp.sittings[0], { reviewer: 'Thomas' });
  assert.ok(res.ok, res.problems.join('; ')); assert.equal(res.approved.length, 12);
  const r5 = data.records[4];
  assert.equal(r5.review, 'approved'); assert.equal(r5.reviewedBy, 'Thomas'); assert.equal(r5.reviewedVia, 'thomas'); assert.match(r5.reviewedAt, /^\d{4}-\d\d-\d\d$/); assert.equal(r5.reviewSitting, 1);
  assert.equal(r5.reviewHash, walkHash(data.items[4], r5));
  assert.equal(data.records[12].review, 'pending'); assert.equal(data.records[13].review, 'pending');   // outside the batch
  // edit an approved walk-through: the approval stops counting, and reset-stale says so
  r5.explain.steps[0] = 'A different first step.';
  assert.equal(isApproved(data.items[4], r5), false);
  assert.deepEqual(serveWalks(data.items, data.records).stale, ['oc:T5']);
  assert.deepEqual(resetStale(data), ['oc:T5']); assert.equal(r5.review, 'pending'); assert.ok(!('reviewHash' in r5));
});

test('sitting: one Hold sends the whole batch back, with the held ids listed', async () => {
  const data = fixture(), store = fakeStore(), h = { 'x-ace-review-key': KEY }, env = { ACE_BANK_REVIEW_KEY: KEY }, opts = optsFor(data);
  let j = await (await handleReview(req('?walk=ochem', { headers: h }), { env, store, opts })).json();
  for (const c of j.cards) await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, id: c.id, decision: c.id === 'oc:T2' ? 'hold' : 'approve', note: c.id === 'oc:T2' ? 'Step 2 contradicts the stem.' : 'ignored on approve' } }), { env, store, opts });
  const done = await (await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, action: 'complete' } }), { env, store, opts })).json();
  assert.equal(done.completed.outcome, 'back'); assert.deepEqual(done.completed.held, [{ id: 'oc:T2', note: 'Step 2 contradicts the stem.' }]);
  const exp = await (await handleReview(req('?walk=ochem&export=1', { headers: h }), { env, store, opts })).json();
  const res = applySitting('ochem', data, exp.sittings[0]);
  assert.ok(res.ok); assert.equal(res.outcome, 'back'); assert.deepEqual(res.approved, []); assert.deepEqual(res.held, ['oc:T2']);
  assert.equal(data.records[1].review, 'hold'); assert.equal(data.records[1].reviewNote, 'Step 2 contradicts the stem.');
  assert.equal(data.records.filter((x) => x.review === 'approved').length, 0);
  assert.equal(serveWalks(data.items, data.records).served.length, 0);
  // the held record is a must-review card in the next sitting
  const next = buildSitting('ochem', { ...data, must: {}, sitting: 2 });
  assert.ok(next.cards.find((c) => c.id === 'oc:T2' && c.why.includes('changed') && /Held in sitting 1/.test(c.reason)));
});

test('apply: refuses a sitting that skips a must-review card, is short on the sample, or covers changed text', async () => {
  const data = fixture(), store = fakeStore(), h = { 'x-ace-session': await token('master', 'thomas') }, opts = optsFor(data);
  await sit(store, data, h, () => ({ d: 'approve' }));
  await handleReview(req('?walk=ochem', { method: 'POST', headers: h, body: { sitting: 1, action: 'complete' } }), { env: ON, store, opts });
  const entry = (await (await handleReview(req('?walk=ochem&export=1', { headers: h }), { env: ON, store, opts })).json()).sittings[0];
  const clone = () => JSON.parse(JSON.stringify(entry));
  let e = clone(); e.cards = e.cards.filter((c) => c.id !== 'oc:T1');
  assert.match(applySitting('ochem', fixture(), e).problems.join(' '), /oc:T1: flagged, but not in the sitting/);
  e = clone(); e.cards = e.cards.slice(0, 5);
  assert.match(applySitting('ochem', fixture(), e).problems.join(' '), /random sample: 2 card\(s\), the rule asks for 8/);
  e = clone(); e.cards[4].d = 'hold';
  assert.match(applySitting('ochem', fixture(), e).problems.join(' '), /says "approved" but its cards say "back"/);
  const edited = fixture(); edited.items.find((x) => x.id === entry.cards[5].id).stem = 'A stem edited after the sitting';
  const r = applySitting('ochem', edited, clone());
  assert.equal(r.ok, false); assert.match(r.problems.join(' '), /changed since the sitting/);
  assert.ok(edited.records.every((x) => x.review === 'pending'), 'a refused sitting writes nothing');
  // a record outside the sampled cards that changed after the sitting stays pending; the rest are approved
  const drift = fixture(); const cardIds = new Set(entry.cards.map((c) => c.id));
  const outside = drift.records.find((x) => entry.batch[x.id] && !cardIds.has(x.id));
  outside.explain.answer = 'A new answer line.';
  const ok = applySitting('ochem', drift, clone());
  assert.ok(ok.ok); assert.equal(ok.approved.length, 11); assert.deepEqual(ok.skipped, [{ id: outside.id, why: 'changed since the sitting' }]); assert.equal(outside.review, 'pending');
});

test('serving step: of one approved and one pending record, exactly one item carries steps', () => {
  const items = [item(1), item(2)], records = [rec(1), rec(2)];
  const before = serveWalks(items, records);
  assert.deepEqual(before.items, items); assert.equal(before.served.length, 0);            // today: everything pending, nothing changes
  Object.assign(records[0], { review: 'approved', reviewedBy: 'Thomas', reviewedAt: '2026-12-08', reviewSitting: 1, reviewHash: walkHash(items[0], records[0]) });
  const out = serveWalks(items, records);
  assert.deepEqual(out.served, ['oc:T1']);
  assert.equal(out.items.filter((it) => Array.isArray(it.steps)).length, 1);
  const a = out.items[0], b = out.items[1];
  assert.equal(a.walk, 'standard'); assert.equal(a.steps.length, 3); assert.equal(a.why, 'Answer line 1 for H₂O.');
  assert.deepEqual(a.traps, ['Trap A.', null, 'Trap C.', 'Trap D.', 'Trap E.']); assert.deepEqual(a.check, { q: 'Check 1?', a: 'Yes.' });
  assert.ok(!('trick' in a), 'a draft trick stays out'); assert.equal(a.stem, items[0].stem); assert.deepEqual(a.choices, items[0].choices); assert.equal(a.answer, 1);
  assert.deepEqual(b, items[1]);                                                            // pending: byte for byte what it was
  // an approved trick (recorded source, not a draft) is served with its record
  records[1].explain.trick = { text: 'Moles are king.', src: 'Zoom 2026-09-03', approved: '2026-11-19' };
  Object.assign(records[1], { review: 'approved', reviewedBy: 'Thomas', reviewedAt: '2026-12-08', reviewSitting: 1, reviewHash: walkHash(items[1], records[1]) });
  assert.equal(serveWalks(items, records).items[1].trick, 'Moles are king.');
  // a hand-set "approved" with no hash, or a hash for other text, serves nothing
  const forged = [rec(1, { review: 'approved', reviewedBy: 'Thomas', reviewedAt: '2026-12-08' }), rec(2, { review: 'approved', reviewedBy: 'Thomas', reviewedAt: '2026-12-08', reviewHash: 'deadbeefdeadbeef' })];
  const f = serveWalks(items, forged); assert.equal(f.served.length, 0); assert.deepEqual(f.stale, ['oc:T1', 'oc:T2']);
});

test('gate: a served bank may not carry an unapproved walk-through or miss an approved one', () => {
  const items = [item(1), item(2)], records = [rec(1), rec(2)];
  const sittings = [{ section: 'ochem', sitting: 1, outcome: 'approved' }];
  assert.deepEqual(checkServed('ochem', items, records, sittings), []);
  const leaked = [withWalk(items[0], records[0], { check: true }), items[1]];
  assert.match(checkServed('ochem', leaked, records, sittings).join(' '), /oc:T1: carries a walk-through but its record is not approved/);
  Object.assign(records[0], { review: 'approved', reviewedBy: 'Thomas', reviewedAt: '2026-12-08', reviewSitting: 1, reviewHash: walkHash(items[0], records[0]) });
  assert.match(checkServed('ochem', items, records, sittings).join(' '), /oc:T1: approved but served without its walk-through/);
  assert.deepEqual(checkServed('ochem', serveWalks(items, records).items, records, sittings), []);
  assert.match(checkServed('ochem', serveWalks(items, records).items, records, []).join(' '), /approved without a recorded sitting/);
  records[0].explain.answer = 'Edited after approval.';
  assert.match(checkServed('ochem', items, records, sittings).join(' '), /marked approved but the item or walk-through changed since/);
});

test('today: every OChem and Gen Chem record is pending, so no served item carries a sidecar walk-through', async () => {
  const fs = await import('node:fs');
  for (const [bank, side] of [['data/ochem.json', 'scripts/bank/out/ochem-explanations-standard.json'], ['data/gchem.json', 'scripts/bank/out/gchem-explanations-standard.json']]) {
    const items = JSON.parse(fs.readFileSync(new URL('../../' + bank, import.meta.url), 'utf8')).items;
    const records = JSON.parse(fs.readFileSync(new URL('../../' + side, import.meta.url), 'utf8')).records;
    const approved = new Set(records.filter((r) => r.review === 'approved').map((r) => r.id));
    for (const it of items) assert.equal(it.walk === 'standard', approved.has(it.id), it.id);
    const must = JSON.parse(fs.readFileSync(new URL('../../scripts/bank/walk-review-must.json', import.meta.url), 'utf8'));
    const sec = bank.includes('ochem') ? 'ochem' : 'gchem', ids = new Set(items.map((it) => it.id));
    for (const id of Object.keys(must[sec].ids)) assert.ok(ids.has(id), id + ' on the must-review list is a served item');
    const s = buildSitting(sec, { items, records, must: must[sec].ids, sitting: 1 });
    assert.deepEqual(s.blocked, [], 'every served walk-through fits its item');
    assert.equal(s.counts.sample, SAMPLE_SIZE);
    for (const id of Object.keys(must[sec].ids)) assert.ok(s.cards.some((c) => c.id === id), id + ' is in the sitting');
  }
});
