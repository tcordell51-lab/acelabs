#!/usr/bin/env node
// apply-walk-review.mjs : turn a completed walk-through sitting into sign-off on the sidecar.
//
//   node scripts/bank/apply-walk-review.mjs <export.json> [--sitting N] [--reviewer Thomas] [--dry]
//   node scripts/bank/apply-walk-review.mjs --reset-stale
//
// <export.json> is the decisions file of the coach sitting (/coach/bank-review/walk/, "Download
// the decisions file", or GET /.netlify/functions/ace-bank-review?walk=<section>&export=1 with the
// reviewer's credentials). The rule (docs/ace-system-decisions.md, "Sign-off") is applied to the
// whole batch:
//   every card approved   every record of the batch is set review "approved" (reviewedBy,
//                         reviewedAt, reviewSitting, reviewHash), as long as its text is still
//                         what the sitting covered. A record edited since stays pending.
//   any card held         nothing is approved. Each held record is set review "hold" with the
//                         note; the batch goes back and needs a new sitting.
// The sitting itself is written to scripts/bank/walk-reviews/<section>-sitting-<N>.json, the
// committed record every approval points to (scripts/build-ace-banks.mjs --check refuses an
// approval with no sitting behind it).
// Refused, with nothing written: a sitting that misses a flagged or changed record, has fewer
// sampled cards than the rule asks for, has an undecided card, or covers text that has changed.
//
// --reset-stale sets every "approved" record whose item or walk-through changed since the sitting
// back to "pending" (the build serves nothing for it until it is reviewed again).
//
// After an approved sitting:  node scripts/build-ace-banks.mjs && node scripts/build-free-samples.mjs
// then npm test, commit, and ship through the usual release gate. This script never deploys.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WALK_SECTIONS, MUST_FILE, SAMPLE_SIZE, buildSitting, eligible, isApproved, walkHash } from '../../netlify/lib/ace-walk-review.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const REVIEW_KEYS = ['review', 'reviewedBy', 'reviewedVia', 'reviewedAt', 'reviewSitting', 'reviewHash', 'reviewNote'];
function setReview(rec, fields) { for (const k of REVIEW_KEYS) if (k !== 'review') delete rec[k]; for (const k of REVIEW_KEYS) if (k in fields) rec[k] = fields[k]; }

/**
 * Apply one completed sitting to a section's records (mutates and returns them).
 * data: { items, records, must }; entry: one element of the export's sittings.
 * Returns { ok, problems, outcome, approved: [ids], held: [ids], skipped: [{ id, why }] }.
 */
export function applySitting(section, data, entry, { reviewer = 'Thomas' } = {}) {
  const problems = [];
  if (!entry || entry.section !== section) return { ok: false, problems: ['the sitting is not for ' + section] };
  const cards = Array.isArray(entry.cards) ? entry.cards : [];
  const now = buildSitting(section, { ...data, sitting: entry.sitting });
  const seen = new Map(cards.map((c) => [c.id, c]));
  for (const c of cards) {
    if (c.d !== 'approve' && c.d !== 'hold') problems.push(c.id + ': no decision');
    if (!now.batch[c.id]) problems.push(c.id + ': no longer in the batch');
    else if (now.batch[c.id] !== c.h) problems.push(c.id + ': item or walk-through changed since the sitting');
  }
  const mustNow = now.cards.filter((c) => !c.why.includes('sample'));
  for (const c of mustNow) if (!seen.has(c.id)) problems.push(c.id + ': ' + c.why.join(' and ') + ', but not in the sitting');
  const mustIds = new Set(mustNow.map((c) => c.id));
  const sampled = cards.filter((c) => !mustIds.has(c.id) && now.batch[c.id]).length;
  const need = Math.min(SAMPLE_SIZE, Object.keys(now.batch).length - mustIds.size);
  if (sampled < need) problems.push(`random sample: ${sampled} card(s), the rule asks for ${need}`);
  const held = cards.filter((c) => c.d === 'hold');
  const outcome = held.length ? 'back' : 'approved';
  if (entry.outcome !== outcome) problems.push(`the sitting says "${entry.outcome}" but its cards say "${outcome}"`);
  if (!entry.completedAt || !entry.by) problems.push('the sitting is not completed (no time or reviewer)');
  if (problems.length) return { ok: false, problems, outcome };

  const byId = new Map(data.items.map((it) => [it.id, it]));
  const date = new Date(entry.completedAt).toISOString().slice(0, 10);
  const base = { reviewedBy: reviewer, reviewedVia: String(entry.by), reviewedAt: date, reviewSitting: entry.sitting };
  const approved = [], skipped = [];
  if (outcome === 'approved') {
    for (const rec of data.records) {
      const it = byId.get(rec.id);
      if (!it || !eligible(rec)) continue;
      const h = walkHash(it, rec);
      if (!h) continue;
      if (!entry.batch || entry.batch[rec.id] !== h) { skipped.push({ id: rec.id, why: entry.batch && entry.batch[rec.id] ? 'changed since the sitting' : 'not in the batch the sitting covered' }); continue; }
      setReview(rec, { ...base, reviewHash: h }); rec.review = 'approved';
      approved.push(rec.id);
    }
  } else {
    const recs = new Map(data.records.map((r) => [r.id, r]));
    for (const c of held) { const rec = recs.get(c.id); setReview(rec, { ...base, reviewHash: c.h, reviewNote: c.note || '' }); rec.review = 'hold'; }
  }
  return { ok: true, problems, outcome, approved, held: held.map((c) => c.id), skipped };
}

/** Approved records whose text changed since: back to pending. Returns the ids. */
export function resetStale(data) {
  const byId = new Map(data.items.map((it) => [it.id, it])), out = [];
  for (const rec of data.records) {
    if (rec.review !== 'approved') continue;
    const it = byId.get(rec.id);
    if (it && isApproved(it, rec)) continue;
    setReview(rec, {}); rec.review = 'pending'; out.push(rec.id);
  }
  return out;
}

function loadData(section) {
  const cfg = WALK_SECTIONS[section];
  const sidecar = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.sidecar), 'utf8'));
  const must = JSON.parse(fs.readFileSync(path.join(ROOT, MUST_FILE), 'utf8'));
  return { sidecar, data: { items: JSON.parse(fs.readFileSync(path.join(ROOT, cfg.bank), 'utf8')).items, records: sidecar.records, must: (must[section] && must[section].ids) || {} } };
}
const writeSidecar = (section, sidecar) => fs.writeFileSync(path.join(ROOT, WALK_SECTIONS[section].sidecar), JSON.stringify(sidecar, null, 1) + '\n');

if (process.argv[1] && process.argv[1].endsWith('apply-walk-review.mjs')) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const dry = args.includes('--dry');
  if (args.includes('--reset-stale')) {
    for (const section of Object.keys(WALK_SECTIONS)) {
      const { sidecar, data } = loadData(section);
      const ids = resetStale(data);
      if (ids.length && !dry) writeSidecar(section, sidecar);
      console.log(`${section}: ${ids.length} record(s) back to pending${ids.length ? ': ' + ids.join(', ') : ''}`);
    }
    process.exit(0);
  }
  const file = args.find((a) => !a.startsWith('--') && a !== opt('--sitting') && a !== opt('--reviewer'));
  if (!file) { console.error('usage: node scripts/bank/apply-walk-review.mjs <export.json> [--sitting N] [--reviewer Thomas] [--dry]'); process.exit(2); }
  const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  const section = exp.section;
  if (exp.kind !== 'ace-walk-review' || !WALK_SECTIONS[section]) { console.error('not a walk-through decisions file'); process.exit(2); }
  const sittings = exp.sittings || [];
  const n = opt('--sitting') ? Number(opt('--sitting')) : (sittings[sittings.length - 1] || {}).sitting;
  const entry = sittings.find((s) => s.sitting === n);
  if (!entry) { console.error('no completed sitting' + (n ? ' ' + n : '') + ' in this file: finish the sitting on the coach page first'); process.exit(1); }
  const { sidecar, data } = loadData(section);
  const res = applySitting(section, data, entry, { reviewer: opt('--reviewer') || 'Thomas' });
  if (!res.ok) { console.error(`${section} sitting ${n}: refused, nothing written`); for (const p of res.problems) console.error('  ' + p); process.exit(1); }
  const record = path.join('scripts/bank/walk-reviews', `${section}-sitting-${n}.json`);
  if (!dry) {
    writeSidecar(section, sidecar);
    fs.mkdirSync(path.join(ROOT, 'scripts/bank/walk-reviews'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, record), JSON.stringify({ format: 1, kind: 'ace-walk-sitting', reviewer: opt('--reviewer') || 'Thomas', ...entry }, null, 1) + '\n');
  }
  if (res.outcome === 'approved') {
    console.log(`${section} sitting ${n}: sample passed. ${res.approved.length} record(s) set to approved${dry ? ' (dry run, nothing written)' : ''}.`);
    for (const s of res.skipped) console.log(`  stays pending: ${s.id} (${s.why})`);
    console.log('next: node scripts/build-ace-banks.mjs && node scripts/build-free-samples.mjs && npm test');
  } else {
    console.log(`${section} sitting ${n}: ${res.held.length} held, so the batch goes back. Nothing approved${dry ? ' (dry run, nothing written)' : ''}.`);
    for (const id of res.held) console.log('  hold: ' + id);
    console.log('next: fix the held walk-throughs, then run a new sitting.');
  }
  if (!dry) console.log('sitting record: ' + record);
}
