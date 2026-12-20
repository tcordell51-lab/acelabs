#!/usr/bin/env node
// build-full-lengths.mjs : the five Ace Labs full-length tests (FL1 to FL5), safely.
//
//   node scripts/bank/build-full-lengths.mjs [--banks DIR] [--check] [--only 1]
//
// The questions are original and live in the PRIVATE banks: ace-bank-<bank>/fulllength/ on the
// branch feat/full-lengths-1-5 (bio, gchem, ochem, qr, rc). This repository is public, so no
// question text is committed here. Format and checks: scripts/bank/fl-author.mjs.
//
// Writes:
//   bank-private/full-lengths.json   (git-ignored, carried in the function bundle) every item in the
//                                    Ace Labs item shape, with its walk-through, plus the RC passages
//   scripts/bank/full-lengths.json   (committed: ids, hashes and tags only) the five tests in order,
//                                    the blueprint check, the quarantine list, the PAT seeds, and
//                                    Thomas's approvals (written only by apply-full-length-review.mjs)
//
// Blueprint, per test (ADA section totals; topic splits are the house working estimates the six
// earlier forms use, scripts/bank/compose-ace-forms.mjs, labelled as AceTheDAT numbers):
//   Biology 40, General Chemistry 30, Organic Chemistry 30 (Survey of the Natural Sciences, 90 min)
//   Perceptual Ability 90 (six subtests of 15, generated from a fixed seed, 60 min)
//   Reading Comprehension 3 passages, about 50 questions (60 min)
//   Quantitative Reasoning 40 (45 min): 10 applied problems and 30 mathematics problems
// Nothing is served by this script. A test is served only when every one of its items (and its PAT
// form) carries Thomas's approval of the exact text (approved hash == item hash).
// --check: rebuild in memory and exit 1 if the committed manifest is stale (skipped without the banks).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseFl, checkRecord, checkFinished, finish, toAceItem, passageHash, L } from './fl-author.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const Skills = require(path.join(ROOT, 'shared/ace-skills.js'));
export const MANIFEST = 'scripts/bank/full-lengths.json';
export const PRIVATE_OUT = 'bank-private/full-lengths.json';
export const PAT_AUDIT = 'scripts/bank/out/full-lengths-pat-audit.json';
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const CHECK = args.includes('--check');

export const TESTS = [1, 2, 3, 4, 5];
export const SEC_BANK = { bio: 'bio', gc: 'gchem', oc: 'ochem', qr: 'qr', rc: 'rc' };
export const SEC_FORM = { bio: 'bio', gc: 'gc', oc: 'ochem', qr: 'qr', rc: 'rc' };
export const BLUEPRINT = {
  bio: { n: 40, quotas: { 'cell-molecular': 11, genetics: 10, 'structure-function': 10, diversity: 5, 'evolution-ecology': 4 } },
  gc: { n: 30, quotas: { stoichiometry: 3, 'acids-bases': 3, equilibrium: 3, thermodynamics: 3, 'atomic-structure': 3, lab: 2, solutions: 2, kinetics: 2, 'liquids-solids': 2, 'redox-electrochem': 2, 'periodic-properties': 2, gases: 2, nuclear: 1 } },
  oc: { n: 30, quotas: { mechanisms: 6, reactions: 5, synthesis: 3, stereochemistry: 3, 'acid-base': 3, 'aromatics-bonding': 3, 'physical-properties+lab': 3, spectroscopy: 2, nomenclature: 2 } },
  qr: { n: 40, quotas: { 'word-problems': 10, algebra: 12, probability: 6, statistics: 5, 'data-analysis': 4, formats: 3 } },
  rc: { passages: 3, min: 48, max: 52 }
};
// PAT: one fixed seed per test (tools/pat/engine, version 2). New seeds, never used by another form, chosen so
// no answer letter keys more than 6 of the 15 items in any subtest (scripts/pat/audit-full-lengths.js checks it).
export const PAT_FORMS = { 1: 'F20261224', 2: 'F20261220', 3: 'F20261227', 4: 'F20261222', 5: 'F20261308' };
export const PAT_VERSION = 2;
const DIFF_TARGET = { 1: 0.25, 2: 0.55, 3: 0.2 };
const quotaKey = (sec, t) => (sec === 'oc' && (t === 'physical-properties' || t === 'lab') ? 'physical-properties+lab' : t);

export function findBanks(dir) {
  const dirs = [dir, process.env.ACE_FL_DIR, process.env.ACE_BANK_DIR, path.join(os.homedir(), 'code'), '/home/claude/wt-fl-banks', os.homedir(), '/home/claude'].filter(Boolean);
  return dirs.find((d) => Object.values(SEC_BANK).every((b) => fs.existsSync(path.join(d, 'ace-bank-' + b, 'fulllength')))) || null;
}

/** The PAT engine fingerprint: a form's approval holds only while the engine draws the same figures. */
export function patEngineHash() {
  const dir = path.join(ROOT, 'tools/pat/engine');
  const h = crypto.createHash('sha256');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'pat-store.js' && x !== 'pat-explain.js').sort()) h.update(f + '\n' + fs.readFileSync(path.join(dir, f), 'utf8'));
  return h.digest('hex').slice(0, 16);
}
export function patItem(test, engineHash, audit) {
  const seed = PAT_FORMS[test];
  const a = audit && audit.forms && audit.forms[seed];
  const it = { id: 'fl:t' + test + '-pat', bankId: 'fl' + test + '-pat', bank: 'full-lengths', section: 'pat', test, n: 1, difficulty: 2,
    seed, version: PAT_VERSION, engine: engineHash, audit: a ? { items: a.items, problems: a.problems, byType: a.byType } : null,
    topic: 'pat', topicName: 'Perceptual Ability', skillName: 'Perceptual Ability form', conf: 'meta',
    stem: 'Perceptual Ability form for Full-Length ' + test + ': 90 generated items, seed ' + seed + ', engine v' + PAT_VERSION + '.', choices: [], answer: -1, why: '', traps: [] };
  it.hash = crypto.createHash('sha256').update(JSON.stringify([seed, PAT_VERSION, engineHash])).digest('hex').slice(0, 16);
  return it;
}

function readSources(banks) {
  const recs = [], passages = [], errors = [];
  for (const [sec, bank] of Object.entries(SEC_BANK)) {
    const dir = path.join(banks, 'ace-bank-' + bank, 'fulllength');
    for (const f of fs.readdirSync(dir).sort()) {
      const m = /^fl(\d)-(bio|gc|oc|qr|rc)\.(fl|jsonl)$/.exec(f);
      if (!m) continue;
      if (m[2] !== sec) { errors.push(f + ': wrong bank folder'); continue; }
      const test = Number(m[1]), file = path.join(dir, f);
      let got;
      try {
        got = m[3] === 'fl' ? parseFl(fs.readFileSync(file, 'utf8'), f)
          : { items: fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => ({ ...JSON.parse(l), gen: true, where: f })), passages: [] };
      } catch (e) { errors.push(f + ': ' + e.message); continue; }
      got.items.forEach((r) => recs.push({ ...r, sec, test }));
      got.passages.forEach((p) => passages.push({ ...p, test }));
    }
  }
  return { recs, passages, errors };
}

export function build(banks, prior = {}) {
  const { recs, passages, errors } = readSources(banks);
  const problems = [...errors], items = [], quarantine = {}, seen = new Set();
  const P = Object.fromEntries(passages.map((p) => [p.id, p]));
  const counters = {};
  for (const raw of recs) {
    const tag = raw.id || raw.where;
    if (seen.has(raw.id)) { problems.push(tag + ': duplicate id'); continue; }
    seen.add(raw.id);
    if (!new RegExp('^fl' + raw.test + '-' + raw.sec + '-').test(raw.id || '')) problems.push(tag + ': id must start fl' + raw.test + '-' + raw.sec + '-');
    const k = raw.test + raw.sec; counters[k] = (counters[k] || 0) + 1;
    let rec;
    try { rec = finish(raw, { n: counters[k] }); } catch (e) { problems.push(tag + ': ' + e.message); continue; }
    if (rec.canon && !Skills.names[rec.canon]) problems.push(tag + ': unknown canon ' + rec.canon);
    const probs = checkRecord(raw).concat(checkFinished(rec));
    if (rec.sec === 'rc') {
      const p = P[rec.passage];
      if (!p) probs.push('passage ' + rec.passage + ' missing');
      else if (rec.proofPara) {
        const para = finish({ stem: p.paragraphs[rec.proofPara - 1] || '', choices: [], steps: [], traps: {} }, {}).stem;
        if (!rec.proofQuote || !para.includes(rec.proofQuote)) probs.push('proof quote is not verbatim in paragraph ' + rec.proofPara);
      }
    }
    if (rec.quarantine) { quarantine['fl:' + rec.id.replace(/^fl/, 't')] = rec.quarantine; continue; }
    if (probs.length) { problems.push(tag + ': ' + probs.join('; ')); continue; }
    const extra = rec.canon ? { canonName: Skills.names[rec.canon] || rec.canon } : {};
    items.push(toAceItem(rec, extra));
  }
  const outPassages = {};
  for (const p of passages) {
    const fp = finish({ stem: p.title, choices: [], steps: [], traps: {} }, {});
    const paragraphs = p.paragraphs.map((x) => finish({ stem: x, choices: [], steps: [], traps: {} }, {}).stem);
    const words = paragraphs.join(' ').split(/\s+/).length;
    const all = [p.title, ...p.paragraphs].join('\n');
    if (/[‒-―]/.test(all)) problems.push(p.id + ': en or em dash in the passage');
    outPassages[p.id] = { id: p.id, test: p.test, title: fp.stem, topic: p.topic, paragraphs, words, hash: passageHash({ title: fp.stem, paragraphs }) };
  }
  // the tests, the blueprint check
  let audit = null; try { audit = JSON.parse(fs.readFileSync(path.join(ROOT, PAT_AUDIT), 'utf8')); } catch (e) { /* not yet run */ }
  const engine = patEngineHash();
  const tests = [], report = {};
  for (const t of TESTS) {
    const r = report['FL' + t] = { short: [], warn: [] };
    const form = { id: 'FL' + t, name: 'Ace Labs Full-Length ' + t, fl: true, sections: {}, rc: null, pat: { seed: PAT_FORMS[t], version: PAT_VERSION, review: 'fl:t' + t + '-pat' } };
    for (const sec of ['bio', 'gc', 'oc', 'qr']) {
      const list = items.filter((x) => x.test === t && x.section === sec);
      form.sections[SEC_FORM[sec]] = list.map((x) => x.id);
      const bp = BLUEPRINT[sec], have = {};
      list.forEach((x) => { const q = quotaKey(sec, x.topic); have[q] = (have[q] || 0) + 1; });
      for (const [q, n] of Object.entries(bp.quotas)) if ((have[q] || 0) !== n) r.short.push(`${sec} ${q}: ${have[q] || 0} of ${n}`);
      for (const q of Object.keys(have)) if (!(q in bp.quotas)) r.short.push(`${sec} ${q}: not in the blueprint`);
      if (list.length) {
        const letters = [0, 0, 0, 0, 0]; list.forEach((x) => letters[x.answer]++);
        letters.forEach((c, i) => { if (c / list.length > 0.3 || c / list.length < 0.1) r.warn.push(`${sec}: key ${L[i]} on ${c} of ${list.length}`); });
        const diff = { 1: 0, 2: 0, 3: 0 }; list.forEach((x) => diff[x.difficulty]++);
        for (const d of [1, 2, 3]) if (Math.abs(diff[d] - DIFF_TARGET[d] * bp.n) > Math.max(3, bp.n * 0.1)) r.warn.push(`${sec}: difficulty ${d} on ${diff[d]} of ${list.length} (target about ${Math.round(DIFF_TARGET[d] * bp.n)})`);
        const longest = list.filter((x) => { const len = x.choices.map((c) => c.length); const m = Math.max(...len); return len[x.answer] === m && len.filter((v) => v === m).length === 1; }).length;
        if (longest / list.length > 0.35) r.warn.push(`${sec}: the key is the longest choice on ${longest} of ${list.length}`);
      }
    }
    const rcItems = items.filter((x) => x.test === t && x.section === 'rc');
    const pids = [...new Set(rcItems.map((x) => x.passageId))];
    form.rc = { passages: pids, questions: rcItems.map((x) => x.id) };
    if (pids.length !== BLUEPRINT.rc.passages) r.short.push(`rc: ${pids.length} of 3 passages`);
    if (rcItems.length < BLUEPRINT.rc.min || rcItems.length > BLUEPRINT.rc.max) r.short.push(`rc: ${rcItems.length} questions (want 48 to 52)`);
    for (const pid of pids) { const w = outPassages[pid] && outPassages[pid].words; if (w && (w < 1100 || w > 1400)) r.warn.push(`rc: passage ${pid} has ${w} words (want 1,100 to 1,400)`); }
    const a = audit && audit.forms && audit.forms[PAT_FORMS[t]];
    if (!a) r.short.push('pat: form not audited (node scripts/pat/audit-full-lengths.js)');
    else if (audit.engine !== engine) r.short.push('pat: audited on another engine version, rerun the audit');
    else if (a.problems) r.short.push('pat: ' + a.problems + ' audit problems');
    tests.push(form);
  }
  const pat = TESTS.map((t) => patItem(t, engine, audit));
  const manifest = {
    format: 1,
    note: 'Ids, hashes and tags only (this repository is public; the questions are in the private banks, ace-bank-*/fulllength/). Built by scripts/bank/build-full-lengths.mjs. Nothing here is served until Thomas approves every item of a test on /coach/bank-review/ (Full lengths) and scripts/bank/apply-full-length-review.mjs records the approvals below.',
    blueprint: BLUEPRINT, time: { sons: 90, pat: 60, rc: 60, qr: 45 },
    tests,
    report,
    counts: Object.fromEntries(TESTS.map((t) => ['FL' + t, Object.fromEntries(['bio', 'gc', 'oc', 'qr', 'rc'].map((s) => [s, items.filter((x) => x.test === t && x.section === s).length]).concat([['pat', 90], ['quarantined', Object.keys(quarantine).filter((id) => id.startsWith('fl:t' + t + '-')).length]]))])),
    items: Object.fromEntries(items.concat(pat).map((x) => [x.id, { h: x.hash, sec: x.section, test: x.test, n: x.n, topic: x.topic || null, canon: x.canon || null, diff: x.difficulty, verify: x.verify || 'pat-audit', ...(x.passageId ? { passage: x.passageId } : {}) }])),
    passages: Object.fromEntries(Object.values(outPassages).map((p) => [p.id, { h: p.hash, test: p.test, words: p.words }])),
    quarantine,
    approved: prior.approved || {}
  };
  return { manifest, bank: { format: 1, items: items.concat(pat), passages: outPassages }, problems };
}

const isMain = process.argv[1] && process.argv[1].endsWith('build-full-lengths.mjs');
if (isMain) {
  const banks = findBanks(opt('--banks'));
  if (!banks) { console.log('build-full-lengths: private banks with fulllength/ not found here, skipped'); process.exit(0); }
  const mf = path.join(ROOT, MANIFEST);
  const prior = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {};
  const res = build(banks, prior);
  for (const p of res.problems) console.error('  problem: ' + p);
  const text = JSON.stringify(res.manifest, null, 1) + '\n';
  if (CHECK) {
    if (res.problems.length) { console.error('build-full-lengths --check: ' + res.problems.length + ' problem(s)'); process.exit(1); }
    if (!fs.existsSync(mf) || fs.readFileSync(mf, 'utf8') !== text) { console.error('build-full-lengths --check: ' + MANIFEST + ' is stale; run node scripts/bank/build-full-lengths.mjs'); process.exit(1); }
    console.log('build-full-lengths --check: up to date'); process.exit(0);
  }
  if (res.problems.length) { console.error(res.problems.length + ' problem(s): nothing written'); process.exit(1); }
  fs.mkdirSync(path.join(ROOT, 'bank-private'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, PRIVATE_OUT), JSON.stringify(res.bank) + '\n');
  fs.writeFileSync(mf, text);
  for (const [t, c] of Object.entries(res.manifest.counts)) console.log(t + ': ' + Object.entries(c).map(([k, v]) => k + ' ' + v).join(', '));
  for (const [t, r] of Object.entries(res.manifest.report)) { if (r.short.length) console.log('  ' + t + ' short: ' + r.short.join('; ')); if (r.warn.length) console.log('  ' + t + ' warn: ' + r.warn.join('; ')); }
  console.log('quarantined: ' + Object.keys(res.manifest.quarantine).length);
}
