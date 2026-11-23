// The OChem core bank (Thomas, 2026-11-23): near-duplicate groups serve one or two items, the rest
// hidden by scripts/bank/ochem-dedupe.json (data, reversible); quarantined items never served.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const dedupe = read('scripts/bank/ochem-dedupe.json');
const src = new Map(read('scripts/dat-mock-bank.json').ochem.map((q) => [q.id, q]));
const served = new Set(read('data/ochem.json').items.map((x) => x.id.replace(/^oc:/, '')));

test('every group names real items, keeps one or two, and no item sits in two groups', () => {
  const seen = new Set();
  for (const g of dedupe.groups) {
    assert.ok(g.keep.length >= 1 && g.keep.length <= 2, g.name);
    assert.ok(g.hide.length >= 1, g.name);
    for (const id of [...g.keep, ...g.hide]) {
      assert.ok(src.has(id), id + ' is in the source bank');
      assert.ok(!seen.has(id), id + ' is in one group only'); seen.add(id);
    }
  }
});

test('the build serves the kept items and none of the hidden or quarantined ones', () => {
  for (const g of dedupe.groups) {
    for (const id of g.hide) assert.ok(!served.has(id), 'hidden: ' + id);
    for (const id of g.keep) if (!src.get(id)._quarantine) assert.ok(served.has(id), 'kept: ' + id);
  }
  for (const [id, q] of src) if (q._quarantine) assert.ok(!served.has(id), 'quarantined: ' + id);
});

test('hidden items stay in the source bank, so the rule is reversible', () => {
  for (const g of dedupe.groups) for (const id of g.hide) assert.ok(src.get(id).opts.length === 5, id);
});
