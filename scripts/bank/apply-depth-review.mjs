#!/usr/bin/env node
// apply-depth-review.mjs : record Thomas's decisions on the OChem depth batch in the repo.
//
//   node scripts/bank/apply-depth-review.mjs <export.json> [--reviewer Thomas] [--dry]
//
// <export.json> is the decisions file of the question review (/coach/bank-review/?section=ochem-depth,
// "Download the decisions file", or GET /.netlify/functions/ace-bank-review?section=ochem-depth&export=1
// with the reviewer's credentials). Item by item:
//   approve, for the text the batch has now   the approval is written to scripts/bank/ochem-depth.json
//           (approved: hash, reviewer, date); a proposed fix moves into scripts/bank/ochem-fixes.json;
//           the id moves from hide to keep in its near-duplicate group (scripts/bank/ochem-dedupe.json);
//           and the item joins scripts/bank/walk-review-must.json, so its walk-through is a card in
//           the next OChem walk-through sitting.
//   approve, but the text changed since      nothing: it needs review again
//   fix or reject                            nothing is served; the note is printed for the next pass
// A new question (the manifest's "new" list) has no near-duplicate group and no fix: its approval
// is recorded the same way, and its walk-through joins the next sitting the same way.
// Nothing is served by this script. The bank build serves an approved item only while the source
// text still has the approved hash (scripts/build-ace-banks.mjs). After it, run the steps it prints.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEPTH_FILE, DEPTH_BANK, depthEntry } from './depth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const MUST_REASON = 'New to the served bank (OChem depth batch): first review of its walk-through.';

/**
 * Pure: data in, new data out. data: { manifest, bank (the depth items), dedupe, fixes, must }.
 * Returns { ok, problems, approved: [ids], waiting: [{ id, why }], data } (data is a deep copy).
 */
export function applyDepth(data, exp, { reviewer = 'Thomas' } = {}) {
  const problems = [];
  if (!exp || exp.kind !== 'ace-depth-review' || exp.section !== 'ochem-depth') return { ok: false, problems: ['not an OChem depth decisions file'], approved: [], waiting: [] };
  const out = JSON.parse(JSON.stringify(data));
  const { manifest, dedupe, fixes, must } = out;
  const approved = [], waiting = [];
  for (const it of out.bank.items) {
    const id = it.bankId, d = (exp.decisions || {})[it.id], m = depthEntry(manifest, id);
    if (!m) { problems.push(it.id + ': not a listed candidate'); continue; }
    if (!d) { waiting.push({ id: it.id, why: 'not reviewed yet' }); continue; }
    if (d.d !== 'approve') { waiting.push({ id: it.id, why: (d.d === 'fix' ? 'fix requested' : 'rejected') + (d.note ? ': ' + d.note : '') }); continue; }
    if (d.h !== it.hash) { waiting.push({ id: it.id, why: 'approved, but the text changed since: review it again' }); continue; }
    if (!d.at || !d.by) { problems.push(it.id + ': approval without a time or reviewer'); continue; }
    const g = dedupe.groups.find((x) => x.hide.includes(id) || x.keep.includes(id));
    if (g && g.hide.includes(id)) {
      if (g.keep.length >= 2) { problems.push(`${it.id}: its group "${g.name}" already serves two items`); continue; }
      g.hide = g.hide.filter((x) => x !== id); g.keep.push(id);
    }
    manifest.approved[id] = { h: it.hash, by: reviewer, via: String(d.by), at: new Date(d.at).toISOString().slice(0, 10) };
    if (m.fix) fixes.fixes[id] = { ...(m.fix.q ? { q: m.fix.q } : {}), ...(m.fix.opts ? { opts: m.fix.opts } : {}), ...(m.fix.why ? { why: m.fix.why } : {}), note: m.fix.note + ' (depth batch, approved by ' + reviewer + ' ' + manifest.approved[id].at + ')' };
    must.ochem.ids[it.id] = MUST_REASON;
    approved.push(it.id);
  }
  return { ok: problems.length === 0, problems, approved, waiting, data: out };
}

const FILES = { manifest: DEPTH_FILE, bank: DEPTH_BANK, dedupe: 'scripts/bank/ochem-dedupe.json', fixes: 'scripts/bank/ochem-fixes.json', must: 'scripts/bank/walk-review-must.json' };
if (process.argv[1] && process.argv[1].endsWith('apply-depth-review.mjs')) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const dry = args.includes('--dry');
  const file = args.find((a) => !a.startsWith('--') && a !== opt('--reviewer'));
  if (!file) { console.error('usage: node scripts/bank/apply-depth-review.mjs <export.json> [--reviewer Thomas] [--dry]'); process.exit(2); }
  const data = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))]));
  const res = applyDepth(data, JSON.parse(fs.readFileSync(file, 'utf8')), { reviewer: opt('--reviewer') || 'Thomas' });
  if (!res.ok) { console.error('refused, nothing written'); for (const p of res.problems) console.error('  ' + p); process.exit(1); }
  if (!dry && res.approved.length) for (const k of ['manifest', 'dedupe', 'fixes', 'must']) fs.writeFileSync(path.join(ROOT, FILES[k]), JSON.stringify(res.data[k], null, 1) + '\n');
  console.log(`${res.approved.length} approved${dry ? ' (dry run, nothing written)' : ''}${res.approved.length ? ': ' + res.approved.join(', ') : ''}`);
  for (const w of res.waiting) console.log('  stays hidden: ' + w.id + ' (' + w.why + ')');
  if (res.approved.length) console.log(['next:', '  python3 scripts/bank/apply-ochem-fixes.py', '  node scripts/build-ace-banks.mjs',
    '  REWRITE_DATE=2026-11-23 node scripts/bank/rewrite-section.mjs merge --section ochem --public',
    '  node scripts/build-ace-banks.mjs && node scripts/build-free-diagnostic.mjs && node scripts/build-free-samples.mjs && node scripts/bank/audit-explanations.mjs',
    '  npm test, commit, and ship through the usual release gate. The walk-throughs then wait for the next OChem sitting (/coach/bank-review/walk/).'].join('\n'));
}
