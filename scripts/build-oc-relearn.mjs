#!/usr/bin/env node
// build-oc-relearn.mjs : the relearn pilot's two generated files (topic: Substitution and elimination).
//
//   node scripts/build-oc-relearn.mjs            write both
//   node scripts/build-oc-relearn.mjs --check    exit 1 when either is stale (tests/bank runs it)
//
//   data/oc-relearn/mech-sne-drafts.json   the new questions of scripts/bank/ochem-depth.json ("new")
//       with their pending walk-throughs, in the served item format. Read ONLY by the relearn path
//       in preview (?preview=relearn), so Thomas can see the whole path before he approves a
//       question. No student page reads it, and data/ochem.json is untouched: a question is
//       served only after its approval is recorded (scripts/build-ace-banks.mjs).
//   docs/audits/relearn-mech-sne-2026-12-07.md   the coverage report: per must-know, how many
//       questions test it, at which levels and formats, and how many wrong choices diagnose it.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { withWalk } from '../netlify/lib/ace-walk-review.mjs';
import { DEPTH_FILE, DEPTH_BANK, DEPTH_SIDECAR } from './bank/depth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const L = 'ABCDE';
export const TOPIC = 'mech-sne';
export const DRAFTS_FILE = 'data/oc-relearn/mech-sne-drafts.json';
export const REPORT_FILE = 'docs/audits/relearn-mech-sne-2026-12-07.md';

/** The new questions as the path shows them: the review card's text plus its walk-through and tags. */
export function buildDrafts({ manifest, bank, sidecar }) {
  const side = new Map(sidecar.records.map((r) => [r.id, r]));
  const items = [];
  for (const it of bank.items) {
    if (!it.isNew || it.topic !== TOPIC || it.approved) continue;   // an approved question is served from data/ochem.json
    const m = manifest.new[it.bankId], rec = side.get(it.id);
    const base = { id: it.id, section: it.section, topic: it.topic, topicName: it.topicName, difficulty: it.difficulty, stem: it.stem, choices: it.choices, answer: it.answer, why: it.why,
      ...(it.img ? { img: it.img, imgAlt: it.imgAlt } : {}), skill: it.skill, skillName: it.skillName };
    const w = withWalk(base, rec, { check: true });
    if (!w) throw new Error(it.id + ': no walk-through to the standard on file');
    if (rec.explain.mustKnow !== m.mustKnow) throw new Error(it.id + ': the walk-through and the manifest name different must-knows');
    const step = w.steps[(m.step || 1) - 1];
    if (!step) throw new Error(it.id + ': step ' + m.step + ' is not a line of its walk-through');
    items.push({ ...w, draft: true, hash: it.hash,
      relearn: { tests: m.mustKnow, format: m.format, level: m.level, gaps: m.gaps, step, needsDrawing: !!m.needsDrawing, ...(m.drawingNote ? { drawingNote: m.drawingNote } : {}) } });
  }
  return { format: 1, topic: TOPIC, section: 'ochem', status: 'draft',
    note: 'Unapproved draft questions for the relearn path preview (?preview=relearn). Not a served bank: no student page reads this file. Source: scripts/bank/ochem-depth.json, new.',
    count: items.length, items };
}

/** Coverage per must-know. tagged: [{ id, tests, also, format, level, gaps, draft }]. */
export function coverage(mustKnow, tagged, gapOf) {
  return mustKnow.map((mk) => {
    const row = (list) => ({ n: list.length, ids: list.map((q) => q.id), levels: [...new Set(list.map((q) => q.level))].sort(), formats: [...new Set(list.map((q) => q.format))].sort() });
    const tests = tagged.filter((q) => q.tests === mk.id);
    const diag = (list) => list.reduce((n, q) => n + Object.values(q.gaps || {}).filter((g) => { const x = gapOf(g); return x && x.mk === mk.id; }).length, 0);
    return { id: mk.id, n: mk.n, text: mk.t, prereq: mk.prereq, served: row(tests.filter((q) => !q.draft)), all: row(tests),
      also: tagged.filter((q) => q.also === mk.id).map((q) => q.id), diagnosedBy: { served: diag(tagged.filter((q) => !q.draft)), all: diag(tagged) } };
  });
}
/** What a row still lacks: fewer than 3 questions, one level only, one format only, no level 1. */
export function thin(r) {
  const out = [];
  if (r.n < 3) out.push('fewer than 3 questions');
  if (r.levels.length < 2) out.push(r.levels.length ? 'one level only' : 'no level');
  if (r.formats.length < 2) out.push(r.formats.length ? 'one format only' : 'no format');
  if (!r.levels.includes(1)) out.push('no level 1 question');
  return out;
}

export function load() {
  const T = require(path.join(ROOT, 'shared/oc-topics.js')), R = require(path.join(ROOT, 'shared/oc-relearn.js'));
  const manifest = JSON.parse(read(DEPTH_FILE)), bank = JSON.parse(read(DEPTH_BANK)), sidecar = JSON.parse(read(DEPTH_SIDECAR));
  const served = JSON.parse(read('data/ochem.json')).items.filter((it) => it.topic === TOPIC);
  const drafts = buildDrafts({ manifest, bank, sidecar });
  const data = R.get(TOPIC), mustKnow = T.mustKnow(TOPIC);
  const tagged = served.map((it) => ({ id: it.id, ...data.questions[it.id], draft: false, item: it }))
    .concat(drafts.items.map((it) => ({ id: it.id, ...it.relearn, draft: true, item: it })));
  return { T, R, data, mustKnow, served, drafts, tagged, cov: coverage(mustKnow, tagged, R.gap), manifest };
}

const wc = (n) => n + (n === 1 ? ' wrong choice' : ' wrong choices');
const plain = (s) => String(s).replace(/[_^]\{([^}]*)\}/g, '$1');
const gapText = (R, g) => { const x = R.gap(g); return !x ? '' : x.mk ? x.mk + (x.low ? ' (low)' : '') : 'other: ' + x.other; };
export function report(d) {
  const { R, mustKnow, served, drafts, tagged, cov } = d;
  const o = [];
  const row = (cells) => o.push('| ' + cells.join(' | ') + ' |');
  o.push('# Relearn pilot: Substitution and elimination, coverage of the must-know list', '',
    'Made 2026-12-07 by `node scripts/build-oc-relearn.mjs` from `shared/oc-topics.js` (the must-know cards), `shared/oc-relearn.js` (the tags on the ' + served.length + ' served questions) and `scripts/bank/ochem-depth.json`, `new` (the ' + drafts.items.length + ' draft questions). Everything here is a draft for Thomas: the tags, the new questions and the path are hidden from students until he approves them.', '',
    'How to read it. **tests**: the one must-know a question tests. **level**: 1 one step and direct, 2 standard, 3 two ideas combined. **diagnosed by**: the number of wrong choices, across the topic, that are tagged with that must-know, so picking one names the gap. **low**: a tag that is a judgment call.', '');
  o.push('## 1. The must-know cards', '');
  row(['id', 'card', 'stands on']); row(['---', '---', '---']);
  for (const m of mustKnow) row([m.id, plain(m.t), m.prereq || '']);
  o.push('', 'Three prerequisite links, each one a card that cannot be used without the other: tertiary and primary (mk3) are read off the carbon you ringed (mk1); inversion and racemic (mk4) follow from whether a carbocation forms (mk2); and the rate law (mk5) counts what is in the slow step, which is the step that forms the carbocation or does not (mk2).', '');
  o.push('## 2. Coverage today: the ' + served.length + ' served questions', '');
  row(['must-know', 'questions', 'levels', 'formats', 'diagnosed by', 'still missing']); row(['---', '---', '---', '---', '---', '---']);
  for (const c of cov) row([c.id, String(c.served.n), c.served.levels.join(', ') || 'none', c.served.formats.join(', ') || 'none', wc(c.diagnosedBy.served), thin(c.served).join('; ') || 'nothing']);
  const thinNow = cov.filter((c) => thin(c.served).length);
  o.push('', 'Thin today (fewer than 3 questions, or one level, or one format, or no level 1): ' + thinNow.map((c) => c.id).join(', ') + '.', '');
  o.push('## 3. Coverage once the ' + drafts.items.length + ' drafts are counted', '');
  row(['must-know', 'questions', 'levels', 'formats', 'diagnosed by', 'still missing']); row(['---', '---', '---', '---', '---', '---']);
  for (const c of cov) row([c.id, c.served.n + ' + ' + (c.all.n - c.served.n) + ' = ' + c.all.n, c.all.levels.join(', '), c.all.formats.join(', '), wc(c.diagnosedBy.all), thin(c.all).join('; ') || 'nothing']);
  o.push('', 'Every must-know then has at least 3 questions, a level 1 question and 2 formats. Formats no question of the topic uses yet: ' + R.FORMATS.filter((f) => !tagged.some((q) => q.format === f)).join(', ') + '.', '');
  o.push('## 4. The tags on the served questions', '');
  row(['id', 'tests', 'format', 'level', 'key', 'gaps by wrong choice']); row(['---', '---', '---', '---', '---', '---']);
  for (const q of tagged.filter((x) => !x.draft)) row([q.id, q.tests + (q.also ? ' (also ' + q.also + ')' : '') + (q.confidence ? ' (low)' : ''), q.format, String(q.level), L[q.item.answer],
    L.split('').filter((x, i) => i !== q.item.answer).map((x) => x + ': ' + gapText(R, q.gaps[x])).join('; ')]);
  o.push('', '### Low-confidence tags', '');
  for (const q of tagged.filter((x) => !x.draft)) {
    if (q.confidence) o.push('- ' + q.id + ', tests ' + q.tests + ': ' + plain(q.note));
    for (const x of L) { const g = R.gap((q.gaps || {})[x]); if (g && g.low) o.push('- ' + q.id + ', choice ' + x + ' tagged ' + g.mk + ': "' + q.item.choices[L.indexOf(x)] + '"'); }
  }
  const others = tagged.filter((x) => !x.draft).reduce((n, q) => n + Object.values(q.gaps).filter((g) => R.gap(g).other != null).length, 0);
  const all = tagged.filter((x) => !x.draft).reduce((n, q) => n + Object.keys(q.gaps).length, 0);
  o.push('', 'Of the ' + all + ' wrong choices on the served questions, ' + (all - others) + ' diagnose a must-know and ' + others + ' are tagged other: they are about something that is not on the must-know list (a wrong reaction class, a weak base called strong, a misread stem), or about nothing a student would really believe. Those ' + others + ' are where the served questions could be sharper.', '');
  o.push('## 5. The draft questions', '',
    'Written for this pilot, each solved a second time from the stem alone before the key was fixed. They are cards in the question review (`/coach/bank-review/?section=ochem-depth`) and stay out of `data/ochem.json` until the approval of the exact text, drawing included, is recorded.', '');
  row(['id', 'tests', 'format', 'level', 'key', 'gaps by wrong choice', 'drawing']); row(['---', '---', '---', '---', '---', '---', '---']);
  for (const q of tagged.filter((x) => x.draft)) row([q.id, q.tests, q.format, String(q.level), L[q.item.answer],
    L.split('').filter((x, i) => i !== q.item.answer).map((x) => x + ': ' + gapText(R, q.gaps[x])).join('; '), q.needsDrawing ? 'needed: ' + q.drawingNote : q.item.img ? 'attached to the stem' : 'none needed']);
  o.push('', '## 6. Drawings', '',
    'The question screen (`shared/ace-question.js`) can show one drawing with the stem (`img`, a data: URI) and a predict-then-reveal figure beside it (`figure`). Each choice is plain text. So a question whose choices should be drawn carries one figure on the stem with the structures labeled A to E (drawn in black by RDKit, `scripts/bank/draw-relearn-figs.py`), and the choices keep their names.',
    '', 'Not possible yet: a drawing inside a choice, a chair conformation and a Newman projection. Two drafts wait on those and are marked `needsDrawing`: ' + tagged.filter((x) => x.draft && x.needsDrawing).map((q) => q.id).join(', ') + '.', '');
  return o.join('\n') + '\n';
}

if (process.argv[1] && process.argv[1].endsWith('build-oc-relearn.mjs')) {
  const check = process.argv.includes('--check');
  const d = load();
  const bad = d.R.validate(d.T, d.served);
  if (bad.length) { for (const b of bad) console.error('  ' + b); console.error('build-oc-relearn: ' + bad.length + ' tag problem(s)'); process.exit(1); }
  let stale = 0;
  for (const [file, body] of [[DRAFTS_FILE, JSON.stringify(d.drafts) + '\n'], [REPORT_FILE, report(d)]]) {
    const f = path.join(ROOT, file);
    if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== body) { stale++; console.error('stale: ' + file + ' (run node scripts/build-oc-relearn.mjs)'); } }
    else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); }
  }
  console.log('oc-relearn: ' + d.served.length + ' served questions tagged, ' + d.drafts.items.length + ' draft(s) for the preview, ' + d.cov.filter((c) => thin(c.all).length).length + ' must-know(s) still thin with drafts counted');
  if (stale) process.exit(1);
}
