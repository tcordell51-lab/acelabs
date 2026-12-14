// The five Ace Labs full-length tests: the review queue, the approval record, and the gate that keeps a
// test away from students until every item is approved. Fixture bank only (no question text needed),
// plus checks on the committed manifest (scripts/bank/full-lengths.json, ids and hashes only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { signToken, sessionSecret, SESSION_TYP } from '../../netlify/lib/ace-token.mjs';
import { handleReview, flQueue } from '../../netlify/functions/ace-bank-review.mjs';
import { handleForms } from '../../netlify/functions/ace-bank-forms.mjs';
import { applyFl } from '../../scripts/bank/apply-full-length-review.mjs';
import { parseFl, chemText, checkRecord, evalCalc } from '../../scripts/bank/fl-author.mjs';
import { BLUEPRINT, PAT_FORMS } from '../../scripts/bank/build-full-lengths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SECRET = 'test-handoff-secret-0123456789-abcdefghij';
const ON = { ACE_LABS_SIGN_IN: 'on', ACE_LABS_HANDOFF_SECRET: SECRET };
const now = () => Math.floor(Date.now() / 1000);
async function token(role, sub = 'S22') { return signToken({ v: 1, typ: SESSION_TYP, sub, role, view: null, ent: ['all'], src: 'portal', iat: now(), exp: now() + 3600 }, await sessionSecret(SECRET)); }
function req(p, { method = 'GET', headers = {}, body } = {}) { return new Request('https://acelabs.netlify.app/.netlify/functions/' + p, { method, headers, body: body == null ? undefined : JSON.stringify(body) }); }
function fakeStore() { const m = new Map(); return { m, async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; }, async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }

// fixture: one tiny test, every section, plus its PAT card
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acefl-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const mk = (id, section, test, n, extra = {}) => ({ id, bankId: id, bank: 'full-lengths', section, test, n, topic: 't', topicName: 'T', skill: 's', skillName: 'S', canon: null, difficulty: 2,
  stem: 'Stem of ' + id, choices: ['a', 'b', 'c', 'd', 'e'], answer: 2, why: 'Because.', traps: ['x', 'x', null, 'x', 'x'], hash: 'h-' + id, ...extra });
const items = [mk('fl:t2-bio-01', 'bio', 2, 1), mk('fl:t1-bio-02', 'bio', 1, 2), mk('fl:t1-bio-01', 'bio', 1, 1), mk('fl:t1-gc-01', 'gc', 1, 1), mk('fl:t1-oc-01', 'oc', 1, 1),
  mk('fl:t1-qr-01', 'qr', 1, 1), mk('fl:t1-rc-01', 'rc', 1, 1, { passageId: 'fl1-rc-p1', rcType: 'detail' }), mk('fl:t1-pat', 'pat', 1, 1, { choices: [], answer: -1, traps: [], seed: 'F1' })];
fs.writeFileSync(path.join(dir, 'full-lengths.json'), JSON.stringify({ items, passages: { 'fl1-rc-p1': { id: 'fl1-rc-p1', title: 'P', paragraphs: ['One.', 'Two.'] } } }));
for (const b of ['bio', 'gchem', 'ochem', 'qr', 'rc']) fs.writeFileSync(path.join(dir, b + '.json'), JSON.stringify({ items: [] }));
fs.writeFileSync(path.join(dir, 'rc-passages.json'), '{}');
const T1 = { id: 'FL1', name: 'Ace Labs Full-Length 1', fl: true, sections: { bio: ['fl:t1-bio-01', 'fl:t1-bio-02'], gc: ['fl:t1-gc-01'], ochem: ['fl:t1-oc-01'], qr: ['fl:t1-qr-01'] },
  rc: { passages: ['fl1-rc-p1'], questions: ['fl:t1-rc-01'] }, pat: { seed: 'F1', version: 2, review: 'fl:t1-pat' } };
const manifestOf = (approved = {}) => ({ tests: [T1], items: Object.fromEntries(items.map((x) => [x.id, { h: x.hash }])), approved });
const allApproved = () => Object.fromEntries(items.filter((x) => x.test === 1).map((x) => [x.id, { h: x.hash, by: 'Thomas', at: '2026-12-19' }]));

test('queue: one subject at a time, Test 1 before Test 2, question order inside a test', () => {
  const q = flQueue(items, {}, null);
  assert.deepEqual(q.rows.map((r) => r.id), ['fl:t1-bio-01', 'fl:t1-bio-02', 'fl:t2-bio-01', 'fl:t1-gc-01', 'fl:t1-oc-01', 'fl:t1-qr-01', 'fl:t1-rc-01', 'fl:t1-pat']);
  assert.deepEqual(q.subjects.map((s) => s.key), ['bio', 'gc', 'oc', 'qr', 'rc', 'pat']);
  assert.equal(q.subjects[0].items, 3); assert.equal(q.subjects[0].open, 3);
  assert.deepEqual(flQueue(items, {}, 'gc').rows.map((r) => r.id), ['fl:t1-gc-01']);
});

test('review: the Full lengths tab lists by subject, shows one item with its passage, and saves decisions', async () => {
  const store = fakeStore(), h = { 'x-ace-session': await token('master', 'thomas') }, opts = { dir, flManifest: manifestOf() };
  let r = await handleReview(req('ace-bank-review?section=fl&sub=bio', { headers: h }), { env: ON, store, opts });
  assert.equal(r.status, 200); let j = await r.json();
  assert.equal(j.fl, true); assert.deepEqual(j.items.map((x) => x.id), ['fl:t1-bio-01', 'fl:t1-bio-02', 'fl:t2-bio-01']);
  assert.equal(j.forms[0].status, 'awaiting review');
  assert.equal((await handleReview(req('ace-bank-review?section=fl&sub=nope', { headers: h }), { env: ON, store, opts })).status, 400);
  r = await handleReview(req('ace-bank-review?id=fl:t1-rc-01', { headers: h }), { env: ON, store, opts }); j = await r.json();
  assert.equal(j.passage.title, 'P'); assert.equal(j.recorded, false);
  r = await handleReview(req('ace-bank-review', { method: 'POST', headers: h, body: { id: 'fl:t1-bio-01', decision: 'approve' } }), { env: ON, store, opts });
  assert.equal(r.status, 200);
  r = await handleReview(req('ace-bank-review?section=fl&export=1', { headers: h }), { env: ON, store, opts }); j = await r.json();
  assert.equal(j.kind, 'ace-fl-review'); assert.equal(j.decisions['fl:t1-bio-01'].h, 'h-fl:t1-bio-01');
  // students and other coaches never see the queue
  const student = await token('student');
  assert.equal((await handleReview(req('ace-bank-review?section=fl', { headers: { 'x-ace-session': student } }), { env: ON, store, opts })).status, 403);
});

test('apply: approvals are recorded with the hash; a changed item, a fix or a reject records nothing', () => {
  const exp = { kind: 'ace-fl-review', section: 'fl', decisions: {
    'fl:t1-bio-01': { d: 'approve', h: 'h-fl:t1-bio-01', at: Date.parse('2026-12-19'), by: 'thomas' },
    'fl:t1-bio-02': { d: 'approve', h: 'old-hash', at: Date.parse('2026-12-19'), by: 'thomas' },
    'fl:t1-gc-01': { d: 'fix', note: 'Choice B is also right', h: 'h-fl:t1-gc-01', at: 1, by: 'thomas' } } };
  const res = applyFl(manifestOf(), items, exp);
  assert.equal(res.ok, true); assert.deepEqual(res.approved, ['fl:t1-bio-01']);
  assert.deepEqual(res.manifest.approved['fl:t1-bio-01'], { h: 'h-fl:t1-bio-01', by: 'Thomas', via: 'thomas', at: '2026-12-19' });
  assert.ok(res.waiting.some((w) => w.id === 'fl:t1-bio-02' && /changed/.test(w.why)));
  assert.ok(res.waiting.some((w) => w.id === 'fl:t1-gc-01' && /fix requested/.test(w.why)));
  assert.equal(applyFl(manifestOf(), items, { kind: 'ace-depth-review' }).ok, false);
  assert.equal(applyFl(manifestOf(), items, { kind: 'ace-fl-review', section: 'fl', decisions: { 'fl:nope': { d: 'approve' } } }).ok, false);
});

test('forms: a full-length test stays hidden from students until every item, PAT form included, is approved', async () => {
  const student = { 'x-ace-session': await token('student') }, master = { 'x-ace-session': await token('master', 'thomas') };
  const run = async (headers, approved, q = '') => (await handleForms(req('ace-bank-forms' + q, { headers }), { env: ON, store: fakeStore(), opts: { dir, forms: { forms: [] }, flManifest: manifestOf(approved) } })).json();
  assert.deepEqual((await run(student, {})).forms, []);
  const almost = allApproved(); delete almost['fl:t1-pat'];
  assert.deepEqual((await run(student, almost)).forms, []);
  assert.equal((await run(master, almost)).forms[0].status, 'awaiting review');
  let j = await run(student, allApproved());
  assert.equal(j.forms.length, 1); assert.equal(j.forms[0].status, 'ready'); assert.equal(j.forms[0].questions, 6 + 90);
  j = await run(student, allApproved(), '?form=FL1');
  assert.equal(j.mock.sections.bio.length, 2); assert.equal(j.mock.rc.passages[0].questions.length, 1); assert.equal(j.mock.pat.seed, 'F1');
  // an approval for an older text does not count
  const stale = allApproved(); stale['fl:t1-bio-01'] = { h: 'older', by: 'Thomas', at: '2026-12-19' };
  assert.deepEqual((await run(student, stale)).forms, []);
});

test('author format: parsing, sub and superscripts, and the checks that block a bad item', () => {
  const { items: got, passages } = parseFl(['=== passage: p1 | title: T', 'P: One paragraph.', '', '=== id: fl1-gc-99 | topic: gases | canon: gc_ideal_gas | diff: 2',
    'Q: Moles in 4.48 L of gas at STP?', 'A) 0.100 mol', 'B)* 0.200 mol', 'C) 0.400 mol', 'D) 2.00 mol', 'E) 5.00 mol', 'ANS: 0.200 mol.',
    'STEP: One mole fills 22.4 L.', 'STEP: 4.48 ÷ 22.4.', 'STEP: 0.200 mol.', 'WHY A: Uses 44.8 L.', 'WHY C: Doubles it.', 'WHY D: Off by ten.', 'WHY E: Upside down.',
    'CHECK: Volume of 0.5 mol? || 11.2 L.', 'TRICK: Liters over 22.4.', 'CALC: 4.48/22.4 => 0.200'].join('\n'));
  assert.equal(passages.length, 1); assert.equal(got.length, 1);
  const rec = { ...got[0], sec: 'gc', test: 1 };
  assert.deepEqual(checkRecord(rec), []);
  assert.equal(chemText('SO_4^{2-} and Fe^{3+} in H_2O, 10^{-3}'), 'SO₄²⁻ and Fe³⁺ in H₂O, 10⁻³');
  assert.equal(evalCalc('C(8,3)'), 56); assert.equal(evalCalc('P(8,3)'), 336);
  // a wrong key value, an en dash and a missing trap are all caught
  assert.ok(checkRecord({ ...rec, calc: [{ expr: '4.48/22.4', want: '0.400' }] }).some((p) => /calc/.test(p)));
  assert.ok(checkRecord({ ...rec, stem: rec.stem + ' – at 0 °C' }).some((p) => /dash/.test(p)));
  assert.ok(checkRecord({ ...rec, traps: { A: 'x', C: 'x', D: 'x' } }).some((p) => /no trap line for E/.test(p)));
  assert.ok(checkRecord({ ...rec, calc: [] }).some((p) => /numeric key without a CALC/.test(p)));
});

test('manifest: ids and hashes only, the blueprint met by every test that has content, new PAT seeds', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/bank/full-lengths.json'), 'utf8'));
  const text = JSON.stringify(m);
  assert.ok(!/"(stem|choices|why|traps|paragraphs|walk)"/.test(text), 'no question text in the public manifest');
  assert.equal(m.tests.length, 5);
  for (const t of m.tests) {
    const c = m.counts[t.id], built = c.bio + c.gc + c.oc + c.qr + c.rc;
    if (!built) continue;   // a test not written yet
    assert.equal(c.bio, BLUEPRINT.bio.n, t.id + ' biology'); assert.equal(c.gc, BLUEPRINT.gc.n, t.id + ' gen chem');
    assert.equal(c.oc, BLUEPRINT.oc.n, t.id + ' ochem'); assert.equal(c.qr, BLUEPRINT.qr.n, t.id + ' qr');
    assert.ok(c.rc >= BLUEPRINT.rc.min && c.rc <= BLUEPRINT.rc.max, t.id + ' rc'); assert.equal(t.rc.passages.length, 3);
    assert.deepEqual(m.report[t.id].short, [], t.id + ' blueprint');
    for (const id of [].concat(...Object.values(t.sections), t.rc.questions, [t.pat.review])) assert.ok(m.items[id] && m.items[id].h, id);
  }
  const used = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/bank/forms.json'), 'utf8')).forms.map((f) => f.pat && f.pat.seed));
  const seeds = Object.values(PAT_FORMS);
  assert.equal(new Set(seeds).size, 5); for (const s of seeds) assert.ok(!used.has(s), s + ' is already used by another form');
  const audit = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/bank/out/full-lengths-pat-audit.json'), 'utf8'));
  for (const s of seeds) { assert.equal(audit.forms[s].items, 90); assert.equal(audit.forms[s].problems, 0, s); }
  assert.deepEqual(m.approved, m.approved || {});
});
