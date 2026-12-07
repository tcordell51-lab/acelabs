#!/usr/bin/env node
// walk-gchem.mjs : Gen Chem walk-throughs for the Gen Chem pass (2026-11-23).
//
//   node scripts/bank/walk-gchem.mjs           merge into scripts/bank/out/gchem-explanations-standard.json
//   node scripts/bank/walk-gchem.mjs --check   exit 1 if the sidecar is stale or a record is refused
//
// The 517 explanation-standard rewrites (2026-11-19, feat/explanations-all) are the starting point.
// A walk-through batch (scripts/bank/out/walk-gchem/batch-NN.jsonl, one JSON record per line, written
// by hand after the accuracy audit of that item) converts a record to a finished walk-through:
//   { id, key, calc, answer?, steps?, traps?: { B: '...' }, check?: { q, a }, trick?, flag? }
//   calc   the item re-solved in Python (checked by scripts/bank/verify-section.py --section gchem):
//          a number compared with the keyed choice and every other choice, a True assertion, or a
//          choice letter for a concept item (the audit read the item; the letter is the key it confirmed)
//   answer, steps, check  replace the rewrite's; traps are merged per letter (a letter given replaces)
//   trick  'draft: text' replaces the draft line; omitted keeps it
//   flag   null clears a source flag the audit resolved (the fix is in gchem-fixes.json); a string sets one
// Every record also gets clip { id, start, end } from scripts/bank/clips-gchem.json, and
// served: false with the reason when scripts/bank/gchem-served.json holds it back (near duplicate)
// or the audit quarantined it (status excluded). walk: 'done' marks a converted record, 'pending' the rest.
// merge refuses a record that changes the key, misses a wrong choice's trap, or fails the standard
// (shared/ace-walkthrough.js validate). The bank is never written here.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const W = require(path.join(ROOT, 'shared/ace-walkthrough.js'));
const CHECK = process.argv.includes('--check');
const L = 'ABCDE', TODAY = '2026-11-23';
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const SIDE = 'scripts/bank/out/gchem-explanations-standard.json';
const side = rd(SIDE);
const src = Object.fromEntries(rd('games/gchem.json').map((q) => ['gc:' + q.id, q]));
const HIDE = rd('scripts/bank/gchem-served.json').hide || {};
const CLIPS = rd('scripts/bank/clips-gchem.json').clips || {};
const dir = path.join(ROOT, 'scripts/bank/out/walk-gchem');
const refused = [], walked = {};

if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => /^batch-\d+\.jsonl$/.test(x)).sort()) {
  fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, ln) => {
    if (!line.trim()) return;
    let r; try { r = JSON.parse(line); } catch { refused.push(`${f}:${ln + 1} bad JSON`); return; }
    if (walked[r.id]) refused.push(`${r.id}: walked twice (${f})`);
    walked[r.id] = r;
  });
}

const CLIP_T = /^\d{1,2}:\d{2}:\d{2}$/;
const secs = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);
function clipFor(id) {
  const c = CLIPS[id];
  if (!c) return { id: null, start: null, end: null };
  if (typeof c.id !== 'string' || !/^[A-Za-z0-9._:-]{3,80}$/.test(c.id) || !CLIP_T.test(c.start || '') || !CLIP_T.test(c.end || '') || secs(c.end) <= secs(c.start)) {
    refused.push(`${id}: bad clip entry in clips-gchem.json`); return { id: null, start: null, end: null };
  }
  return { id: c.id, start: c.start, end: c.end };
}

const records = side.records.map((rec0) => {
  const rec = JSON.parse(JSON.stringify(rec0));
  const q = src[rec.id];
  if (!q) { refused.push(`${rec.id}: not in games/gchem.json`); return rec; }
  const key = L[q.correct];
  const r = walked[rec.id];
  if (r) {
    const why = [];
    if (r.key !== key) why.push(`key ${r.key} is not the bank key ${key}`);
    if (rec.key !== key) rec.key = key;   // a key the audit corrected (gchem-fixes.json "correct")
    const ex = rec.explain;
    if (r.answer) ex.answer = r.answer;
    if (r.steps) ex.steps = r.steps;
    if (r.check) ex.check = r.check;
    if (typeof r.trick === 'string' && r.trick.startsWith('draft:')) ex.trick = { text: r.trick.slice(6).trim(), draft: true };
    const traps = {};
    q.opts.forEach((_, i) => { const k = L[i]; if (k === key) return; traps[k] = (r.traps && r.traps[k]) || ex.traps[k]; if (!traps[k]) why.push('no trap for ' + k); });
    ex.traps = traps;
    ex.sources = [ex.sources[0], `Walk-through: item audited and every number re-solved in code, ${TODAY}. Review pending.`];
    why.push(...W.validate(ex));
    if (!r.calc) why.push('no calc');
    if (why.length) refused.push(`${rec.id}: ${why.join('; ')}`);
    rec.calc = r.calc || null;
    if ('flag' in r) rec.flag = r.flag;
    rec.walk = why.length ? 'pending' : 'done';
  } else {
    rec.walk = 'pending';
    if (!('calc' in rec)) rec.calc = null;
  }
  rec.key = key;
  rec.clip = clipFor(rec.id);
  if (q._quarantine) { rec.status = 'excluded'; rec.served = false; rec.hold = 'quarantined: ' + q._quarantine; }
  else if (HIDE[rec.id]) { rec.served = false; rec.hold = 'near duplicate: ' + HIDE[rec.id]; }
  else { rec.served = true; delete rec.hold; }
  return rec;
});
for (const id of Object.keys(walked)) if (!src[id]) refused.push(`${id}: walked but not in the bank`);

const count = (f) => records.filter(f).length;
const summary = { bank: 'data/gchem.json (public)', made: side.summary.made, walked: TODAY, items: records.length,
  served: count((r) => r.served), held: count((r) => !r.served), rewritten: count((r) => r.status === 'rewritten'), excluded: count((r) => r.status === 'excluded'),
  walkDone: count((r) => r.walk === 'done' && r.served), walkPending: count((r) => r.walk !== 'done' && r.served),
  calc: count((r) => r.calc), flagged: count((r) => r.flag), clips: count((r) => r.clip && r.clip.id), refused: refused.length };
const out = JSON.stringify({ format: 2, note: 'Explanation-standard rewrites in new wording (docs/EXPLANATION-STANDARD.md), converted to walk-throughs for the Gen Chem pass by scripts/bank/walk-gchem.mjs (walk: done). Sidecar only: the bank is unchanged here. Every record is review pending. served: false holds a record back (near duplicate, scripts/bank/gchem-served.json, or quarantined by the audit, status excluded).', summary, records }, null, 1) + '\n';
const cur = fs.readFileSync(path.join(ROOT, SIDE), 'utf8');
if (CHECK) {
  if (cur !== out || refused.length) { console.error('walk-gchem: sidecar stale or records refused (' + refused.length + ')'); refused.forEach((x) => console.error('REFUSED ' + x)); process.exit(1); }
  console.log('walk-gchem: up to date'); process.exit(0);
}
fs.writeFileSync(path.join(ROOT, SIDE), out);
console.log(JSON.stringify(summary));
refused.forEach((x) => console.log('REFUSED ' + x));
