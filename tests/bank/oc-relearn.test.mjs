// The relearn pilot's generated files (scripts/build-oc-relearn.mjs): the drafts the preview reads
// are exactly the review cards of the depth batch, the coverage report is current, and nothing
// in them is served.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, buildDrafts, coverage, thin, report, DRAFTS_FILE, REPORT_FILE, TOPIC } from '../../scripts/build-oc-relearn.mjs';
import { DEPTH_FILE, DEPTH_BANK, DEPTH_SIDECAR, depthHash } from '../../scripts/bank/depth.mjs';

const text = (f) => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const read = (f) => JSON.parse(text(f));
const d = load();

test('both generated files are current', () => {
  assert.equal(text(DRAFTS_FILE), JSON.stringify(d.drafts) + '\n', 'run node scripts/build-oc-relearn.mjs');
  assert.equal(text(REPORT_FILE), report(d), 'run node scripts/build-oc-relearn.mjs');
});

test('a draft in the preview file is the review card, text and drawing, with its pending walk-through', () => {
  const manifest = read(DEPTH_FILE), bank = read(DEPTH_BANK), served = new Set(read('data/ochem.json').items.map((x) => x.id));
  const cards = new Map(bank.items.filter((x) => x.isNew).map((x) => [x.id, x]));
  assert.equal(d.drafts.items.length, [...cards.values()].filter((x) => x.topic === TOPIC && !x.approved).length);
  for (const it of d.drafts.items) {
    const c = cards.get(it.id), m = manifest.new[c.bankId];
    assert.ok(c && !served.has(it.id) && !manifest.approved[c.bankId], it.id + ': a card in review, not served');
    assert.equal(it.stem, c.stem); assert.deepEqual(it.choices, c.choices); assert.equal(it.answer, c.answer); assert.equal(it.img, c.img);
    assert.equal(it.hash, c.hash); assert.equal(it.hash, depthHash(c), it.id + ': the hash his approval will cover');
    assert.equal(it.relearn.tests, m.mustKnow); assert.equal(it.relearn.level, m.level); assert.equal(it.relearn.format, m.format); assert.deepEqual(it.relearn.gaps, m.gaps);
    assert.equal(it.difficulty, m.level, it.id + ': the bank difficulty is the level');
  }
  // once a draft is approved it leaves the preview file (it is then served from data/ochem.json)
  const one = bank.items.find((x) => x.isNew && x.topic === TOPIC);
  const after = buildDrafts({ manifest, bank: { items: bank.items.map((x) => (x === one ? { ...x, approved: true } : x)) }, sidecar: read(DEPTH_SIDECAR) });
  assert.ok(!after.items.some((x) => x.id === one.id) && after.items.length === d.drafts.items.length - 1);
});

test('coverage: counted per must-know from the tags, and the thin list is what the report says', () => {
  const by = Object.fromEntries(d.cov.map((c) => [c.id, c]));
  assert.equal(d.cov.length, 7);
  assert.equal(d.cov.reduce((n, c) => n + c.served.n, 0), 21, 'every served question tests exactly one must-know');
  assert.equal(d.cov.reduce((n, c) => n + c.all.n, 0), 21 + d.drafts.items.length);
  assert.deepEqual(d.cov.filter((c) => thin(c.served).length).map((c) => c.id), ['sne-mk1', 'sne-mk2', 'sne-mk3', 'sne-mk6', 'sne-mk7']);
  assert.deepEqual(d.cov.filter((c) => thin(c.all).length).map((c) => c.id), [], 'with the drafts, no must-know is thin');
  assert.deepEqual(thin({ n: 2, levels: [2], formats: ['words'] }), ['fewer than 3 questions', 'one level only', 'one format only', 'no level 1 question']);
  assert.deepEqual(thin({ n: 3, levels: [1, 2], formats: ['words', 'rank'] }), []);
  assert.equal(by['sne-mk7'].served.n, 0); assert.equal(by['sne-mk4'].served.n, 7);
  // "diagnosed by" counts wrong choices tagged with the must-know, low-confidence ones included, never an "other"
  const c = coverage([{ id: 'a', n: 1, t: 'x', prereq: '' }], [{ id: 'q', tests: 'a', level: 1, format: 'words', gaps: { B: 'a', C: { mk: 'a', confidence: 'low' }, D: { other: 'misread the question' }, E: 'b' }, draft: false }], d.R.gap);
  assert.equal(c[0].diagnosedBy.served, 2);
  const rep = report(d);
  for (const id of d.served.map((x) => x.id).concat(d.drafts.items.map((x) => x.id))) assert.ok(rep.includes('| ' + id + ' |'), id + ' is in the report');
  assert.ok(!/[^\x00-\x7f]/.test(rep), 'the report is plain ASCII');
});
