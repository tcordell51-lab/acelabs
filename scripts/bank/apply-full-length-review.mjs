#!/usr/bin/env node
// apply-full-length-review.mjs : record Thomas's decisions on the five full-length tests in the repo.
//
//   node scripts/bank/apply-full-length-review.mjs <export.json> [--reviewer Thomas] [--dry]
//
// <export.json> is the decisions file of the question review (/coach/bank-review/?section=fl,
// "Download the decisions file", or GET /.netlify/functions/ace-bank-review?section=fl&export=1 with the
// reviewer's credentials). Needs the built bank (bank-private/full-lengths.json: run
// node scripts/bank/build-full-lengths.mjs first). Item by item:
//   approve, for the text the item has now    approved[id] = { h, by, via, at } in scripts/bank/full-lengths.json
//   approve, but the text changed since       nothing: it needs review again
//   fix or reject                             nothing; the note is printed for the next authoring pass
// A test is served (netlify/functions/ace-bank-forms.mjs) only when every one of its items, the PAT form
// included, is approved here with the hash it has now. An edit after approval drops it out again.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const MANIFEST = 'scripts/bank/full-lengths.json';
export const BANK = 'bank-private/full-lengths.json';

/** Pure: returns { ok, problems, approved: [ids], waiting: [{ id, why }], manifest } (a deep copy). */
export function applyFl(manifest, bankItems, exp, { reviewer = 'Thomas' } = {}) {
  if (!exp || exp.kind !== 'ace-fl-review' || exp.section !== 'fl') return { ok: false, problems: ['not a full-length decisions file'], approved: [], waiting: [] };
  const out = JSON.parse(JSON.stringify(manifest));
  out.approved = out.approved || {};
  const problems = [], approved = [], waiting = [];
  const byId = Object.fromEntries(bankItems.map((x) => [x.id, x]));
  for (const [id, d] of Object.entries(exp.decisions || {})) {
    const it = byId[id];
    if (!it || !(out.items || {})[id]) { problems.push(id + ': not an item of the built full-length tests'); continue; }
    if (it.hash !== out.items[id].h) { problems.push(id + ': the built bank and the manifest disagree; rebuild first'); continue; }
    if (d.d !== 'approve') { waiting.push({ id, why: (d.d === 'fix' ? 'fix requested' : 'rejected') + (d.note ? ': ' + d.note : '') }); continue; }
    if (d.h !== it.hash) { waiting.push({ id, why: 'approved, but the text changed since: review it again' }); continue; }
    if (!d.at || !d.by) { problems.push(id + ': approval without a time or reviewer'); continue; }
    out.approved[id] = { h: it.hash, by: reviewer, via: String(d.by), at: new Date(d.at).toISOString().slice(0, 10) };
    approved.push(id);
  }
  for (const id of Object.keys(out.items || {})) if (!(exp.decisions || {})[id] && !out.approved[id]) waiting.push({ id, why: 'not reviewed yet' });
  return { ok: problems.length === 0, problems, approved, waiting, manifest: out };
}

if (process.argv[1] && process.argv[1].endsWith('apply-full-length-review.mjs')) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const dry = args.includes('--dry');
  const file = args.find((a) => !a.startsWith('--') && a !== opt('--reviewer'));
  if (!file) { console.error('usage: node scripts/bank/apply-full-length-review.mjs <export.json> [--reviewer Thomas] [--dry]'); process.exit(2); }
  const bankFile = path.join(ROOT, BANK);
  if (!fs.existsSync(bankFile)) { console.error('no ' + BANK + ': run node scripts/bank/build-full-lengths.mjs first'); process.exit(2); }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, MANIFEST), 'utf8'));
  const res = applyFl(manifest, JSON.parse(fs.readFileSync(bankFile, 'utf8')).items, JSON.parse(fs.readFileSync(file, 'utf8')), { reviewer: opt('--reviewer') || 'Thomas' });
  if (!res.ok) { console.error('refused, nothing written'); for (const p of res.problems) console.error('  ' + p); process.exit(1); }
  if (!dry && res.approved.length) fs.writeFileSync(path.join(ROOT, MANIFEST), JSON.stringify(res.manifest, null, 1) + '\n');
  console.log(`${res.approved.length} approved${dry ? ' (dry run, nothing written)' : ''}`);
  const byWhy = {}; for (const w of res.waiting) (byWhy[w.why.split(':')[0]] = byWhy[w.why.split(':')[0]] || []).push(w);
  for (const [why, list] of Object.entries(byWhy)) console.log('  ' + list.length + ' ' + why + (why === 'not reviewed yet' ? '' : ': ' + list.map((w) => w.id + (w.why.includes(':') ? ' (' + w.why.split(': ').slice(1).join(': ') + ')' : '')).join('; ')));
  if (res.approved.length && !dry) console.log('next: npm test, commit scripts/bank/full-lengths.json, and ship through the usual release gate. A test unlocks for students when all of its items are approved.');
}
