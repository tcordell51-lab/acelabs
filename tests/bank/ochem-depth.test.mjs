// The OChem depth batch (scripts/bank/ochem-depth.json): hidden source items queued for Thomas's
// item-by-item review. Nothing in it is served until his approval of the exact text is recorded.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { depthHash, depthApproved, depthEntry, newProblems, withFix, DEPTH_FILE, DEPTH_BANK, DEPTH_SIDECAR } from '../../scripts/bank/depth.mjs';
import { applyDepth, MUST_REASON } from '../../scripts/bank/apply-depth-review.mjs';
import { handleReview } from '../../netlify/functions/ace-bank-review.mjs';
import { handlePool } from '../../netlify/functions/ace-bank-pool.mjs';
import { walkHash, buildSitting } from '../../netlify/lib/ace-walk-review.mjs';
import { signToken, sessionSecret, SESSION_TYP } from '../../netlify/lib/ace-token.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const manifest = read(DEPTH_FILE), bank = read(DEPTH_BANK), dedupe = read('scripts/bank/ochem-dedupe.json');
const src = new Map(read('scripts/dat-mock-bank.json').ochem.map((q) => [q.id, q]));
const served = new Map(read('data/ochem.json').items.map((x) => [x.id, x]));
const ids = Object.keys(manifest.items);
// new questions (written for the relearn pilot, not source-bank items): cards in the same review
const newIds = Object.keys(manifest.new || {});
const L = 'ABCDE';

test('every candidate is a real five-choice source item from a group that serves one item', () => {
  assert.ok(ids.length >= 1);
  for (const id of ids) {
    const q = src.get(id), m = manifest.items[id];
    assert.ok(q && q.opts.length === 5 && q.why && !q._quarantine, id);
    assert.ok(['pass', 'fix'].includes(m.outcome), id + ' outcome');
    assert.equal(m.outcome === 'fix', !!m.fix, id + ': a fix has its rewording, a pass has none');
    assert.equal(m.solved, L[q.correct], id + ': the independent answer is the key (a disagreement goes to keyDisputes, not items)');
    const g = dedupe.groups.find((x) => x.name === m.group);
    assert.ok(g, id + ' names its group');
    assert.ok(g.hide.includes(id) || g.keep.includes(id), id + ' is in that group');
    assert.ok(g.keep.filter((x) => x !== id).length === 1 && g.keep.includes(m.served), id + ': the group serves one other item');
    assert.ok(!manifest.quarantine[id] && !manifest.keyDisputes[id], id + ' is in one list only');
  }
  for (const id of Object.keys(manifest.quarantine)) assert.ok(src.has(id) && !served.has('oc:' + id), 'quarantined and not served: ' + id);
});

test('a fix rewords a stem or a wrong choice and can never move or reword the key', () => {
  for (const id of ids) {
    const q = src.get(id), f = withFix(q, manifest.items[id].fix);
    assert.equal(f.correct, q.correct, id);
    assert.equal(f.opts[q.correct], q.opts[q.correct], id + ': keyed choice untouched');
    assert.equal(new Set(f.opts).size, 5, id);
  }
  const q = src.get(ids[0]);
  assert.throws(() => withFix(q, { correct: (q.correct + 1) % 5 }), /may not change the key/);
  assert.throws(() => withFix(q, { opts: { [q.correct]: 'x' } }), /keyed choice/);
});

test('nothing unapproved is served: a candidate is in data/ochem.json only with a recorded approval of its text', () => {
  let approvedNow = 0;
  for (const it of bank.items) {
    const id = it.bankId;
    assert.equal(it.hash, depthHash(it), id + ': the review hash covers stem, choices, key and explanation');
    const srv = served.get(it.id);
    if (!manifest.approved[id]) assert.ok(!srv, id + ': not approved, so not served');
    if (srv) { approvedNow++; assert.equal(depthHash(srv), manifest.approved[id].h, id + ': the served text is the approved text'); }
  }
  for (const id of Object.keys(manifest.approved)) assert.ok(depthEntry(manifest, id), id + ': only a listed candidate can be approved');
  // the audited core is 192 items; the bank grows only by approved candidates
  assert.equal(served.size, 192 + approvedNow);
  assert.equal(bank.items.length, ids.length + newIds.length);
  assert.equal(bank.items.filter((x) => x.approved).length, approvedNow);
});

test('the gate: no approval, an approval of other text, and an approval of this text', () => {
  const it = bank.items[0], id = it.bankId;
  const m = (approved) => ({ items: manifest.items, approved });
  assert.equal(depthApproved(m({}), id, it), false);
  assert.equal(depthApproved(m({ [id]: { h: 'deadbeefdeadbeef', by: 'Thomas', at: '2026-12-08' } }), id, it), false);
  assert.equal(depthApproved(m({ [id]: { h: it.hash, at: '2026-12-08' } }), id, it), false, 'no reviewer, no approval');
  assert.equal(depthApproved(m({ [id]: { h: it.hash, by: 'Thomas', at: '2026-12-08' } }), id, it), true);
  assert.equal(depthApproved(m({ [id]: { h: it.hash, by: 'Thomas', at: '2026-12-08' } }), id, { ...it, stem: it.stem + ' ' }), false, 'edited after approval');
  assert.equal(depthApproved({ items: {}, approved: { [id]: { h: it.hash, by: 'Thomas', at: '2026-12-08' } } }, id, it), false, 'not a listed candidate');
});

test('each candidate has its walk-through on file, to the standard, review pending, and none in the served sidecar', () => {
  const side = new Map(read(DEPTH_SIDECAR).records.map((r) => [r.id, r]));
  const main = new Set(read('scripts/bank/out/ochem-explanations-standard.json').records.map((r) => r.id));
  for (const it of bank.items) {
    const r = side.get(it.id);
    assert.ok(r && r.status === 'rewritten' && r.review === 'pending', it.id);
    assert.equal(r.key, L[it.answer], it.id);
    assert.ok(r.explain.steps.length >= 3 && r.explain.steps.length <= 5 && r.explain.check.q && r.explain.check.a, it.id);
    for (let i = 0; i < 5; i++) if (i !== it.answer) assert.ok(r.explain.traps[L[i]], it.id + ' trap ' + L[i]);
    assert.ok(r.explain.trick.draft && !r.explain.trick.approved, it.id + ': a draft trick only');
    assert.ok(walkHash(it, r), it.id + ': ready to be a sitting card once the item is served');
    assert.equal(main.has(it.id), served.has(it.id), it.id + ': in the served sidecar only once served');
  }
  // an approved item is a must-review card of the next OChem sitting
  const must = { [bank.items[0].id]: MUST_REASON };
  const s = buildSitting('ochem', { items: bank.items, records: [...side.values()], must, sitting: 2 });
  assert.ok(s.cards.some((c) => c.id === bank.items[0].id && c.why.includes('changed')));
});

test('apply: an approval is recorded only for the reviewed text; fix, reject and stale approvals serve nothing', () => {
  const data = { manifest, bank, dedupe, fixes: read('scripts/bank/ochem-fixes.json'), must: read('scripts/bank/walk-review-must.json') };
  const [a, b, c] = bank.items;
  const at = Date.UTC(2026, 11, 8);
  assert.equal(applyDepth(data, { kind: 'ace-walk-review', section: 'ochem' }).ok, false);
  const exp = { kind: 'ace-depth-review', section: 'ochem-depth', decisions: {
    [a.id]: { d: 'approve', h: a.hash, at, by: 'thomas' },
    [b.id]: { d: 'fix', note: 'Tighten the stem.', h: b.hash, at, by: 'thomas' },
    [c.id]: { d: 'approve', h: 'not-this-text', at, by: 'thomas' } } };
  const res = applyDepth(data, exp);
  assert.ok(res.ok, res.problems.join('; '));
  assert.deepEqual(res.approved, [a.id]);
  assert.deepEqual(res.waiting.map((w) => w.id), [b.id, c.id].concat(bank.items.slice(3).map((x) => x.id)), 'a card with no decision waits');
  assert.deepEqual(res.data.manifest.approved[a.bankId], { h: a.hash, by: 'Thomas', via: 'thomas', at: '2026-12-08' });
  assert.ok(!res.data.manifest.approved[b.bankId] && !res.data.manifest.approved[c.bankId]);
  const g = res.data.dedupe.groups.find((x) => x.name === manifest.items[a.bankId].group);
  assert.ok(g.keep.includes(a.bankId) && !g.hide.includes(a.bankId) && g.keep.length === 2);
  assert.equal(res.data.must.ochem.ids[a.id], MUST_REASON);
  assert.equal(Object.keys(manifest.approved).includes(a.bankId), false, 'the input is not mutated');
  // a fixed item: its rewording moves into the fix list only with the approval
  const fx = bank.items.find((x) => x.fixed);
  if (fx) {
    const r2 = applyDepth(data, { kind: 'ace-depth-review', section: 'ochem-depth', decisions: { [fx.id]: { d: 'approve', h: fx.hash, at, by: 'thomas' } } });
    assert.equal(r2.data.fixes.fixes[fx.bankId].q, manifest.items[fx.bankId].fix.q);
    assert.ok(!('correct' in r2.data.fixes.fixes[fx.bankId]));
    assert.ok(!data.fixes.fixes[fx.bankId] || manifest.approved[fx.bankId], 'not in the fix list before approval');
  }
});

/* ---- new questions (manifest.new): the same review, the same rule ---- */
test('new questions: full text in the manifest, never a source-bank id, five choices, a gap on every wrong choice', () => {
  assert.ok(newIds.length >= 1);
  const taken = new Set(src.keys());
  for (const id of newIds) {
    const q = manifest.new[id];
    assert.deepEqual(newProblems(id, q, taken), [], id);
    assert.ok(!src.has(id) && !manifest.items[id], id + ' is not a source item');
    const it = bank.items.find((x) => x.bankId === id);
    assert.ok(it && it.isNew && it.outcome === 'new', id + ' is a review card');
    assert.equal(it.stem, q.q); assert.deepEqual(it.choices, q.opts); assert.equal(it.answer, q.correct);
    assert.equal(!!it.img, !!q.fig, id + ': the drawing rides on the card');
    if (q.fig) assert.ok(it.img.startsWith('data:image/svg+xml;base64,') && it.imgAlt, id);
    assert.deepEqual(it.relearn, { mustKnow: q.mustKnow, level: q.level, format: q.format, gaps: q.gaps, needsDrawing: q.needsDrawing, ...(q.drawingNote ? { drawingNote: q.drawingNote } : {}) });
    assert.ok(!served.has('oc:' + id) || manifest.approved[id], id + ': not served without an approval');
  }
  // the key is not parked in one position
  assert.ok(new Set(newIds.map((id) => manifest.new[id].correct)).size >= 4);
  // the checks themselves refuse a bad entry
  const q = manifest.new[newIds[0]];
  assert.ok(newProblems(newIds[0], { ...q, solved: 'ABCDE'[(q.correct + 1) % 5] }, taken).length, 'a second solve that disagrees');
  assert.ok(newProblems(newIds[0], { ...q, gaps: {} }, taken).length, 'no gaps');
  assert.ok(newProblems([...taken][0], q, taken).length, 'a source-bank id');
  assert.ok(newProblems(newIds[0], { ...q, gaps: { ...q.gaps, ['ABCDE'[q.correct]]: 'sne-mk1' } }, taken).length, 'a gap on the key');
});

test('new questions: the approval covers the drawing, and a new question is served only with it', () => {
  const it = bank.items.find((x) => x.isNew && x.img), id = it.bankId;
  assert.notEqual(depthHash(it), depthHash({ ...it, img: it.img + 'x' }), 'a changed drawing is a changed question');
  assert.notEqual(depthHash(it), depthHash({ ...it, img: undefined }));
  const plain = bank.items.find((x) => !x.img);
  assert.equal(depthHash(plain), depthHash({ stem: plain.stem, choices: plain.choices, answer: plain.answer, why: plain.why }), 'no drawing: the hash is what it always was');
  assert.equal(depthApproved({ items: manifest.items, new: manifest.new, approved: {} }, id, it), false);
  assert.equal(depthApproved({ items: manifest.items, new: manifest.new, approved: { [id]: { h: it.hash, by: 'Thomas', at: '2026-12-08' } } }, id, it), true);
  assert.equal(depthApproved({ items: manifest.items, new: {}, approved: { [id]: { h: it.hash, by: 'Thomas', at: '2026-12-08' } } }, id, it), false, 'not listed, not approved');
});

test('new questions: the walk-through names its must-know, and apply records an approval without touching the duplicate groups', () => {
  const side = new Map(read(DEPTH_SIDECAR).records.map((r) => [r.id, r]));
  for (const id of newIds) assert.equal(side.get('oc:' + id).explain.mustKnow, manifest.new[id].mustKnow, id);
  const data = { manifest, bank, dedupe, fixes: read('scripts/bank/ochem-fixes.json'), must: read('scripts/bank/walk-review-must.json') };
  const n = bank.items.find((x) => x.isNew), at = Date.UTC(2026, 11, 8);
  const res = applyDepth(data, { kind: 'ace-depth-review', section: 'ochem-depth', decisions: { [n.id]: { d: 'approve', h: n.hash, at, by: 'thomas' } } });
  assert.ok(res.ok, res.problems.join('; '));
  assert.deepEqual(res.approved, [n.id]);
  assert.deepEqual(res.data.manifest.approved[n.bankId], { h: n.hash, by: 'Thomas', via: 'thomas', at: '2026-12-08' });
  assert.deepEqual(res.data.dedupe, dedupe); assert.deepEqual(res.data.fixes, data.fixes);
  assert.equal(res.data.must.ochem.ids[n.id], MUST_REASON);
  const stale = applyDepth(data, { kind: 'ace-depth-review', section: 'ochem-depth', decisions: { [n.id]: { d: 'approve', h: 'other-text', at, by: 'thomas' } } });
  assert.deepEqual(stale.approved, []);
});

/* ---- the coach review page's function ---- */
const SECRET = 'test-handoff-secret-0123456789-abcdefghij';
const ON = { ACE_LABS_SIGN_IN: 'on', ACE_LABS_HANDOFF_SECRET: SECRET };
const now = () => Math.floor(Date.now() / 1000);
async function token(role, sub = 'S22') { return signToken({ v: 1, typ: SESSION_TYP, sub, role, view: null, ent: ['all'], src: 'portal', iat: now(), exp: now() + 3600 }, await sessionSecret(SECRET)); }
function req(p, { method = 'GET', headers = {}, body } = {}) { return new Request('https://acelabs.netlify.app/.netlify/functions/' + p, { method, headers, body: body == null ? undefined : JSON.stringify(body) }); }
function fakeStore() { const m = new Map(); return { m, async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; }, async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acedepth-'));
for (const b of ['bio', 'gchem', 'ochem', 'qr', 'rc']) fs.writeFileSync(path.join(dir, b + '.json'), JSON.stringify({ items: [] }));
fs.writeFileSync(path.join(dir, 'rc-passages.json'), '{}');
fs.writeFileSync(path.join(dir, 'ochem-depth.json'), JSON.stringify(bank));
const opts = { dir, forms: { forms: [] }, queue: { sections: {} } };

test('review: the depth batch is a queue of its own, every item a card, reviewer only', async () => {
  const store = fakeStore(), master = await token('master', 'thomas'), h = { 'x-ace-session': master };
  assert.equal((await handleReview(req('ace-bank-review?section=ochem-depth'), { env: ON, store, opts })).status, 401);
  assert.equal((await handleReview(req('ace-bank-review?section=ochem-depth', { headers: { 'x-ace-session': await token('student') } }), { env: ON, store, opts })).status, 403);
  let j = await (await handleReview(req('ace-bank-review?section=ochem-depth', { headers: h }), { env: ON, store, opts })).json();
  assert.deepEqual(j.items.map((x) => x.id), bank.items.map((x) => x.id));
  assert.equal(j.depth, true); assert.equal(j.seedSize, bank.items.length); assert.equal(j.counts.open, bank.items.length);
  const first = bank.items[0];
  j = await (await handleReview(req('ace-bank-review?id=' + first.id, { headers: h }), { env: ON, store, opts })).json();
  assert.equal(j.item.stem, first.stem); assert.equal(j.item.answer, first.answer); assert.equal(j.status, 'open');
  assert.equal(j.item.traps.filter(Boolean).length, 4, 'a reason beside each wrong choice');
  let r = await handleReview(req('ace-bank-review', { method: 'POST', headers: h, body: { id: first.id, decision: 'approve' } }), { env: ON, store, opts });
  assert.equal(r.status, 200);
  r = await handleReview(req('ace-bank-review', { method: 'POST', headers: h, body: { id: bank.items[1].id, decision: 'fix' } }), { env: ON, store, opts });
  assert.equal(r.status, 400, 'a Fix needs a note');
  // the decisions file carries the hash each decision was made for
  j = await (await handleReview(req('ace-bank-review?section=ochem-depth&export=1', { headers: h }), { env: ON, store, opts })).json();
  assert.equal(j.kind, 'ace-depth-review'); assert.equal(j.section, 'ochem-depth');
  assert.deepEqual(Object.keys(j.decisions), [first.id]); assert.equal(j.decisions[first.id].h, first.hash);
  // approving on the page serves nothing: the student pool never reads the depth batch
  const pool = await (await handlePool(req('ace-bank-pool', { headers: h }), { env: ON, store, opts })).json();
  assert.deepEqual(pool.items, []);
  // and the apply step accepts exactly that file
  const res = applyDepth({ manifest, bank, dedupe, fixes: read('scripts/bank/ochem-fixes.json'), must: read('scripts/bank/walk-review-must.json') }, j);
  assert.deepEqual(res.approved, [first.id]);
});
