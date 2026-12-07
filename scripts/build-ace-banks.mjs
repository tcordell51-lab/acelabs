#!/usr/bin/env node
// build-ace-banks.mjs : one item format for every multiple-choice bank.
//
//   node scripts/build-ace-banks.mjs           write data/*.json
//   node scripts/build-ace-banks.mjs --check   exit 1 if data/*.json is stale or an item breaks the format
//
// Item format (see shared/ace-question.js):
//   { id, section, topic, topicName, stem, choices[5], answer (0-4), why,
//     (data/qr-topics.json alone may carry four choices: the arcade's QR items, served as written)
//     traps?: [5] (reason each wrong choice is wrong; null at the answer),
//     trick?: one line,
//     steps?, check?: { q, a }, walk?: 'standard' (see the walk-through gate below) }
// Walk-through gate (Thomas's sign-off rule, docs/ace-system-decisions.md): an OChem or Gen Chem
// item carries its walk-through from the sidecar (scripts/bank/out/<section>-explanations-standard.json)
// only when that record is review "approved" by a recorded sitting, for the text it has now.
// Pending and held records add nothing. A draft trick is never served. --check also fails when
// a served bank carries a walk-through whose record is not approved, or misses an approved one.
// Nothing is written here that the source bank does not contain: no trap or
// trick is invented. Items without exactly five choices or without an
// explanation are left out and counted.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DEPTH_FILE, DEPTH_BANK, DEPTH_SIDECAR, depthHash, depthApproved, depthEntry, newProblems, withFix } from './bank/depth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// One canonical skill tag, the same in the browser (shared/ace-skills.js): repair matches skill
// first. The tag is a portal subtopic (gc_buffers) or, when the item's own topic does not settle
// it, the parent topic with conf 'low' (listed in scripts/bank/out/skill-low-confidence.json).
const Skills = createRequire(import.meta.url)(path.join(ROOT, 'shared/ace-skills.js'));
function withSkill(it) {
  const t = Skills.tag(it);
  // a source item that states its portal subtopic outright (canon) overrides the keyword guess
  if (it.canon && Skills.names[it.canon]) Object.assign(t, { canon: it.canon, skill: it.canon, skillName: Skills.names[it.canon][0], topicId: Skills.names[it.canon][1], conf: 'meta' });
  return Object.assign(it, { skill: t.skill, skillName: t.skillName, canon: t.canon, topicId: t.topicId, conf: t.conf });
}
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clean = (s) => String(s == null ? '' : s).replace(/\s*—\s*/g, ', ').replace(/\s+/g, ' ').trim();
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Gen Chem topic names come from the engine's own skill table.
const gcSrc = read('tools/gc/index.html');
const GC_NAMES = {};
for (const m of gcSrc.matchAll(/\{id:'([a-z0-9-]+)',\s*tier:\d+,\s*name:'([^']+)'/g)) GC_NAMES[m[1]] = m[2].replace(/\s*\(.*\)$/, '').replace(/&amp;/g, '&');
const GC_EXTRA = { kinetics: 'Kinetics', equilibrium: 'Equilibrium', 'acid-base': 'Acids and Bases', redox: 'Redox', gases: 'Gases', thermo: 'Thermochemistry', stoich: 'Stoichiometry', liquids: 'Liquids' };

// Gen Chem pass (2026-11-23): near duplicates beyond the clearest one or two per group are held back,
// by id, in scripts/bank/gchem-served.json (reversible: delete the line and rebuild). _quarantine is
// set by the Gen Chem accuracy audit (scripts/bank/gchem-fixes.json); a quarantined item is never served.
const GC_HIDE = JSON.parse(read('scripts/bank/gchem-served.json')).hide || {};
function gchem() {
  const src = JSON.parse(read('games/gchem.json'));
  const out = [], skipped = [];
  for (const q of src) {
    if (q._quarantine || GC_HIDE['gc:' + q.id]) { skipped.push(q.id); continue; }
    if (!Array.isArray(q.opts) || q.opts.length !== 5 || !q.why) { skipped.push(q.id); continue; }
    out.push({ id: 'gc:' + q.id, section: 'gchem', topic: q.topic, topicName: clean(GC_NAMES[q.topic] || GC_EXTRA[q.topic] || q.topic).replace(/ & /g, ' and '),
      difficulty: q.difficulty || 1, stem: clean(q.q), choices: q.opts.map(clean), answer: q.correct, why: clean(q.why),
      // explanation standard (docs/EXPLANATION-STANDARD.md), only where the source item carries it
      ...(Array.isArray(q.steps) ? { steps: q.steps.map(clean) } : {}),
      ...(Array.isArray(q.traps) && q.traps.length === 5 ? { traps: q.traps.map((t) => (t == null ? null : clean(t))) } : {}),
      ...(q.trick ? { trick: clean(q.trick) } : {}) });
  }
  return { name: 'gchem', source: 'games/gchem.json', items: out, skipped };
}

// Alt text for the Climb's drawn QR figures (read from each SVG's labels).
const CLIMB_FIG_ALT = {
  'qr:climb-aq83c8': 'A cylinder of radius 3 and height 10 with a hemisphere of the same radius sitting on top.',
  'qr:climb-cdsj5b': 'A sphere inside a cylinder, touching the curved side and both circular ends.'
};
function qrClimb() {
  const w = {}; vm.runInContext(read('tools/minitests/bank.js'), vm.createContext({ window: w }));
  const out = [], skipped = [];
  for (const t of w.MINITEST_BANK.tests) for (const q of t.questions) {
    if (q.section !== 'qr') continue;
    if (!Array.isArray(q.choices) || q.choices.length !== 5 || !q.explanation) { skipped.push(q.stem.slice(0, 40)); continue; }
    const id = 'qr:climb-' + hash(q.stem);
    const it = { id, section: 'qr', topic: slug(q.topic), topicName: clean(q.topic).replace(/ & /g, ' and ').replace(/\s*\(.*\)$/, ''),
      difficulty: t.tier, stem: clean(q.stem), choices: q.choices.map(clean), answer: q.correct, why: clean(q.explanation), ...(q.canon ? { canon: q.canon } : {}) };
    // A Climb figure travels with its item, so Repair never shows "the triangle shown" without the triangle.
    if (q.figureSvg) { it.img = 'data:image/svg+xml;base64,' + Buffer.from(q.figureSvg).toString('base64'); it.imgAlt = CLIMB_FIG_ALT[id] || 'Figure for this question.'; }
    out.push(it);
  }
  return { name: 'qr-climb', source: 'tools/minitests/bank.js (QR items)', items: out, skipped };
}

// Biology: only items that already have five choices and a worked reason, and that the
// full-length tests do not use. The 350 short-form items (three or four choices, no
// explanation) are held back until they are rewritten; nothing is invented to fill them.
const BIO_TOPICS = {
  water: ['water', 'Water'], biomolecules: ['biomolecules', 'Biomolecules'], carbs: ['carbohydrates', 'Carbohydrates'], lipids: ['lipids', 'Lipids'],
  proteins: ['proteins', 'Proteins'], nucleic: ['nucleic-acids', 'Nucleic acids'], enzymes: ['enzymes', 'Enzymes'],
  'cell-types': ['cell-types', 'Prokaryotes and eukaryotes'], organelles: ['organelles', 'Organelles'], cytoskeleton: ['cytoskeleton', 'Cytoskeleton'],
  membrane: ['membranes', 'Membranes and transport'], signaling: ['signaling', 'Cell signaling'],
  glycolysis: ['glycolysis', 'Glycolysis'], biochem: ['glycolysis', 'Glycolysis'], krebs: ['krebs-etc', 'Krebs cycle and electron transport'], photo: ['photosynthesis', 'Photosynthesis'],
  mitosis: ['cell-cycle', 'Cell cycle and mitosis'], 'cell-cycle': ['cell-cycle', 'Cell cycle and mitosis'],
  replication: ['replication-repair', 'DNA replication and repair'], repair: ['replication-repair', 'DNA replication and repair'],
  transcription: ['transcription', 'Transcription'], translation: ['translation', 'Translation'], 'cell-mol': ['translation', 'Translation'],
  mutation: ['mutations', 'Mutations'], molecular: ['mutations', 'Mutations'],
  operon: ['gene-regulation', 'Gene regulation'], 'eukaryotic-reg': ['gene-regulation', 'Gene regulation'], lab: ['lab-techniques', 'Lab techniques'],
  genetics: ['genetics', 'Genetics'], physio: ['body-systems', 'Body systems'], evolution: ['evolution', 'Evolution']
};
function bio() {
  const src = JSON.parse(read('games/bio.json'));
  const w = {}; vm.runInContext(read('tools/mock/data/full-mocks.js'), vm.createContext({ window: w }));
  const inTests = new Set(); (function walk(o, d) { if (!o || d > 7) return; if (Array.isArray(o)) o.forEach((x) => walk(x, d + 1)); else if (typeof o === 'object') { if (typeof o.id === 'string' && o.id.startsWith('bio:')) inTests.add(o.id.slice(4)); Object.values(o).forEach((x) => walk(x, d + 1)); } })(w, 0);
  const out = [], skipped = [];
  for (const q of src) {
    if (!Array.isArray(q.opts) || q.opts.length !== 5 || !q.why || inTests.has(q.id) || !BIO_TOPICS[q.topic]) { skipped.push(q.id); continue; }
    out.push({ id: 'bio:' + q.id, section: 'bio', topic: BIO_TOPICS[q.topic][0], topicName: BIO_TOPICS[q.topic][1], difficulty: q.difficulty || 1,
      stem: clean(q.q), choices: q.opts.map(clean), answer: q.correct, why: clean(q.why) });
  }
  return { name: 'bio', source: 'games/bio.json (five choices with a worked reason, not used by the full-length tests)', items: out, skipped };
}

// Organic Chemistry: the 388 five-choice items with a worked reason in the shared test bank
// (the diagnostic draws its OChem questions from the same pool). Topic names are the
// diagnostic's own labels.
const OC_NAMES = { 'mech-sne': 'Substitution and elimination', 'stereo-rs': 'Stereochemistry', 'alkene-add': 'Alkene additions', alkyne: 'Alkynes',
  'arom-eas': 'Aromaticity and EAS', 'alc-eth': 'Alcohols and ethers', carbonyl: 'Carbonyl chemistry', acids: 'Carboxylic acids and derivatives', amines: 'Amines',
  'spec-ir-nmr': 'IR and NMR', synth: 'Synthesis', lab: 'Lab techniques', 'mech-arrows': 'Arrow pushing', 'ab-ochem': 'Acids and bases in OChem' };
const DAT = JSON.parse(read('scripts/dat-mock-bank.json'));
// Near-duplicate groups (scripts/bank/ochem-dedupe.json, Thomas 2026-11-23): hidden ids stay out of data/ochem.json.
const OC_HIDDEN = new Set(JSON.parse(read('scripts/bank/ochem-dedupe.json')).groups.flatMap((g) => g.hide));
// The depth batch (scripts/bank/ochem-depth.json): hidden items queued for Thomas's question review.
// A listed id stays out of data/ochem.json, whatever the dedupe file says, until the manifest holds
// his approval of the exact text the source has now. depth: the candidates as he reviews them
// (a proposed fix applied), written to scripts/bank/out/ochem-depth.json for the coach review page.
const DEPTH = JSON.parse(read(DEPTH_FILE));
const ocItem = (q) => ({ id: 'oc:' + q.id, section: 'ochem', topic: q.topic, topicName: OC_NAMES[q.topic], difficulty: q.difficulty || 1,
  stem: clean(q.q), choices: q.opts.map(clean), answer: q.correct, why: clean(q.why) });
// A new question (DEPTH.new: written for the relearn pilot, not a source-bank item) as a bank item.
// Its drawing, a file under scripts/bank/relearn-figs/, rides on the stem as a data: URI.
const ocNew = (id, q) => {
  const it = ocItem({ id, ...q });
  if (q.canon) it.canon = q.canon;
  if (q.fig) { it.img = 'data:image/svg+xml;base64,' + Buffer.from(read(q.fig)).toString('base64'); it.imgAlt = clean(q.figAlt); }
  return it;
};
function ochem() {
  const out = [], skipped = [], depth = [], taken = new Set((DAT.ochem || []).map((q) => q.id));
  for (const q of DAT.ochem || []) {
    const valid = Array.isArray(q.opts) && q.opts.length === 5 && q.why && OC_NAMES[q.topic];
    const d = DEPTH.items[q.id];
    if (d && valid && !q._quarantine) depth.push(ocItem(withFix(q, d.fix)));
    // _quarantine: set by the OChem accuracy audit (scripts/bank/ochem-fixes.json); the item is never served
    if (q._quarantine || OC_HIDDEN.has(q.id) || !valid || (d && !depthApproved(DEPTH, q.id, ocItem(q)))) { skipped.push(q.id); continue; }
    out.push(ocItem(q));
  }
  // New questions: every one is a review card; it joins the served bank, after the source items,
  // only while the manifest holds the approval of its exact text and drawing.
  for (const [id, q] of Object.entries(DEPTH.new || {})) {
    const bad = newProblems(id, q, taken).concat(DEPTH.items[id] ? ['listed under items too'] : [], OC_NAMES[q.topic] ? [] : ['unknown topic']);
    if (bad.length) { for (const b of bad) problems.push('ochem-depth ' + id + ': ' + b); continue; }
    const it = ocNew(id, q);
    depth.push(it);
    if (depthApproved(DEPTH, id, it)) out.push(ocNew(id, q));
  }
  return { name: 'ochem', source: 'scripts/dat-mock-bank.json (OChem, five choices with a worked reason)', items: out, skipped, depth };
}
// QR from the diagnostic pool (five choices with a worked reason), so a diagnostic QR miss has
// twins by skill. QR skills are named without the topic (a percent question is a percent
// question in any topic), so they also match the Climb items in qr-climb.json.
const QR_NAMES = { 'frac-add': 'Fractions', 'lin-eq': 'Linear equations', 'pct-chg': 'Percent change', discr: 'Data sufficiency and discrimination', estim: 'Estimation',
  ratios: 'Ratios', 'p-andor': 'Probability', algebra: 'Algebra', logarithms: 'Logarithms', probability: 'Probability', rate: 'Rates and work', geometry: 'Geometry',
  'word-problem': 'Word problems', data: 'Data interpretation', untimed: 'Test strategy', guess: 'Test strategy' };
function qrDat() {
  const out = [], skipped = [];
  for (const q of DAT.qr || []) {
    if (!Array.isArray(q.opts) || q.opts.length !== 5 || !q.why) { skipped.push(q.id); continue; }
    out.push({ id: 'qr:' + q.id, section: 'qr', topic: q.topic, topicName: QR_NAMES[q.topic] || q.topic.replace(/-/g, ' '), difficulty: q.difficulty || 1,
      stem: clean(q.q), choices: q.opts.map(clean), answer: q.correct, why: clean(q.why), ...(q.canon ? { canon: q.canon } : {}) });
  }
  return { name: 'qr-dat', source: 'scripts/dat-mock-bank.json (QR, five choices with a worked reason)', items: out, skipped };
}
// QR by topic, from the arcade bank (games/qr.json): the topics the two banks above do not
// cover. Only items whose answer key scripts/bank/verify-qr-arcade.mjs worked out again from the
// question and matched are served (scripts/bank/qr-arcade-verified.json). Four or five choices,
// as written: nothing is added to an item.
const QR_TOPIC_NAMES = (await import('./bank/verify-qr-arcade.mjs')).TOPIC_NAMES;
Object.assign(QR_NAMES, QR_TOPIC_NAMES);
function qrTopics(taken) {
  const src = JSON.parse(read('games/qr.json')), verified = JSON.parse(read('scripts/bank/qr-arcade-verified.json')).verified;
  const out = [], skipped = [];
  for (const q of src) {
    if (!QR_TOPIC_NAMES[q.topic]) continue;
    if (!verified[q.id] || taken.has('qr:' + q.id)) { skipped.push(q.id); continue; }
    out.push({ id: 'qr:' + q.id, section: 'qr', topic: q.topic, topicName: QR_TOPIC_NAMES[q.topic], difficulty: q.difficulty || 1,
      stem: clean(q.q), choices: q.opts.map(clean), answer: q.correct, why: clean(q.why),
      ...(Array.isArray(q.traps) && q.traps.length === q.opts.length ? { traps: q.traps.map((t) => (t == null ? null : clean(t))) } : {}),
      ...(q.trick ? { trick: clean(q.trick) } : {}) });
  }
  return { name: 'qr-topics', source: 'games/qr.json (QR by topic, answer keys verified by scripts/bank/verify-qr-arcade.mjs)', items: out, skipped, choices: [4, 5] };
}
// Topic keys outside the 2026 DAT outline (scripts/bank/scope-topics.json): never in a served
// bank, and listed in data/topics.json so the arcade and the hubs leave them out too.
const SCOPE_TOPICS = JSON.parse(read('scripts/bank/scope-topics.json'));
const EXCLUDED_TOPICS = {}; for (const [sec, group] of Object.entries(SCOPE_TOPICS)) if (group && typeof group === 'object') EXCLUDED_TOPICS[sec] = Object.keys(group);
// The browser normalizes a test question's raw topic with this map (shared/ace-test-review.js),
// so a diagnostic or full-length miss lands under the same topic as the practice bank.
function topicsMap() {
  const gc = {}; for (const q of DAT.gc || []) gc[q.topic] = [q.topic, clean(GC_NAMES[q.topic] || GC_EXTRA[q.topic] || q.topic).replace(/ & /g, ' and ')];
  const bio = {}; for (const [k, v] of Object.entries(BIO_TOPICS)) bio[k] = v;
  const oc = {}; for (const [k, v] of Object.entries(OC_NAMES)) oc[k] = [k, v];
  const qr = {}; for (const q of DAT.qr || []) qr[q.topic] = [q.topic, QR_NAMES[q.topic] || q.topic.replace(/-/g, ' ')];
  // keep the map stable for older stored misses whose topic no live item uses any more
  for (const k of ['logarithms']) if (!qr[k]) qr[k] = [k, QR_NAMES[k]];
  for (const [k, name] of Object.entries(QR_TOPIC_NAMES)) qr[k] = [k, name];
  return { format: 1, gchem: gc, bio, ochem: oc, qr, excluded: EXCLUDED_TOPICS };
}

const problems = [];
function validate(bank) {
  const ids = new Set();
  for (const it of bank.items) {
    const where = bank.name + ' ' + it.id;
    if (ids.has(it.id)) problems.push(where + ': duplicate id'); ids.add(it.id);
    if (!(bank.choices || [5]).includes(it.choices.length)) problems.push(where + ': not ' + (bank.choices || [5]).join(' or ') + ' choices');
    if (new Set(it.choices).size !== it.choices.length) problems.push(where + ': two identical choices');
    if (!(Number.isInteger(it.answer) && it.answer >= 0 && it.answer < it.choices.length)) problems.push(where + ': answer out of range');
    if (it.traps && (it.traps.length !== it.choices.length || it.traps[it.answer] != null)) problems.push(where + ': traps do not line up with the choices');
    if (!it.stem || !it.why || !it.topic || !it.topicName) problems.push(where + ': missing stem, why or topic');
    if (/—/.test(JSON.stringify(it))) problems.push(where + ': em dash');
    if (!it.skill || !it.skillName) problems.push(where + ': no skill tag');
  }
}

const check = process.argv.includes('--check');
let stale = 0;
// Out of DAT scope or defective (scripts/bank/scope-exclusions.json): left out of every served bank.
const { exclusionSet, isExcluded } = await import('../netlify/lib/ace-exclusions.mjs');
const EXCLUDED = exclusionSet(JSON.parse(read('scripts/bank/scope-exclusions.json')));
const { WALK_SECTIONS, serveWalks, checkServed, plainText } = await import('../netlify/lib/ace-walk-review.mjs');
const WALK_BANK = { ochem: 'ochem', gchem: 'gchem' };   // bank name -> walk-through section
const SITTINGS = (() => { const d = path.join(ROOT, 'scripts/bank/walk-reviews'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))) : []; })();
const BANKS = [gchem(), qrClimb(), bio(), ochem(), qrDat()];
BANKS.push(qrTopics(new Set(BANKS.flatMap((b) => b.items.map((it) => it.id)))));
for (const bank of BANKS) {
  bank.items = bank.items.filter((it) => { if (!isExcluded(it.id, EXCLUDED) && !(EXCLUDED_TOPICS[it.section] || []).includes(it.topic)) return true; bank.skipped.push(it.id); return false; });
  bank.items.forEach(withSkill);
  const file = path.join(ROOT, 'data', bank.name + '.json');
  let walkNote = '';
  if (WALK_BANK[bank.name]) {
    const sec = WALK_BANK[bank.name], records = JSON.parse(read(WALK_SECTIONS[sec].sidecar)).records;
    const w = serveWalks(bank.items, records);
    bank.items = w.items;
    walkNote = `, ${w.served.length} approved walk-through(s) served`;
    // the gate reads the file students get (when it exists), and what this run would write
    const onDisk = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).items : [];
    for (const p of new Set([...checkServed(sec, onDisk, records, SITTINGS).map((x) => 'data/' + bank.name + '.json ' + x), ...checkServed(sec, bank.items, records, SITTINGS).map((x) => bank.name + ' ' + x)])) problems.push(p);
  }
  validate(bank);
  const body = JSON.stringify({ format: 1, section: bank.items[0].section, source: bank.source, count: bank.items.length, items: bank.items });
  if (check) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== body) { stale++; console.error('stale: data/' + bank.name + '.json (run node scripts/build-ace-banks.mjs)'); } }
  else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); }
  const topics = new Set(bank.items.map((i) => i.topic)).size, skills = new Set(bank.items.map((i) => i.skill)).size;
  const named = bank.items.filter((i) => i.canon).length;
  console.log(`${bank.name}: ${bank.items.length} items, ${topics} topics, ${skills} skills (${named} on a canonical subtopic), ${bank.skipped.length} left out${walkNote}`);
}
// Canonical tag coverage for every served item and the private banks, and the low-confidence list.
{
  const { coverage } = await import('./bank/skill-coverage.mjs');
  const { report, low } = coverage(BANKS);
  for (const [file, body] of [['scripts/bank/out/skill-coverage.json', JSON.stringify(report, null, 1) + '\n'], ['scripts/bank/out/skill-low-confidence.json', JSON.stringify(low) + '\n']]) {
    const f = path.join(ROOT, file);
    if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== body) { stale++; console.error('stale: ' + file); } }
    else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); }
  }
}
{
  const file = path.join(ROOT, 'data', 'topics.json'), body = JSON.stringify(topicsMap());
  if (check) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== body) { stale++; console.error('stale: data/topics.json'); } }
  else fs.writeFileSync(file, body);
}
// The depth batch as Thomas reviews it (coach review page, OChem depth tab). Not a served bank:
// no student page reads it. traps: the pending walk-through's trap lines, shown beside each
// wrong choice on his card (display only, outside the hash).
{
  const depth = { name: 'ochem-depth', items: BANKS.find((b) => b.name === 'ochem').depth.map(withSkill), skipped: [] };
  validate(depth);
  const listed = Object.keys(DEPTH.items), got = new Set(depth.items.map((it) => it.id.slice(3)));
  for (const id of listed) if (!got.has(id)) problems.push('ochem-depth ' + id + ': listed in ' + DEPTH_FILE + ' but not a five-choice source item');
  for (const id of Object.keys(DEPTH.approved || {})) if (!depthEntry(DEPTH, id)) problems.push('ochem-depth ' + id + ': approved but not a listed candidate');
  const side = fs.existsSync(path.join(ROOT, DEPTH_SIDECAR)) ? Object.fromEntries(JSON.parse(read(DEPTH_SIDECAR)).records.map((r) => [r.id, r])) : {};
  const L5 = ['A', 'B', 'C', 'D', 'E'];
  const items = depth.items.map((it) => {
    const isNew = !DEPTH.items[it.id.slice(3)];
    const m = depthEntry(DEPTH, it.id.slice(3)), ex = (side[it.id] || {}).explain, a = (DEPTH.approved || {})[it.id.slice(3)];
    // a new question also shows its relearn tags and whether it still waits for a drawing
    const extra = isNew ? { isNew: true, relearn: { mustKnow: m.mustKnow, level: m.level, format: m.format, gaps: m.gaps, needsDrawing: m.needsDrawing, ...(m.drawingNote ? { drawingNote: m.drawingNote } : {}) } } : {};
    return { ...it, bankId: it.id.slice(3), bank: 'ace-bank-ochem-depth', skillName: it.skillName, canonName: it.skillName, outcome: isNew ? 'new' : m.outcome, fixed: !!m.fix, ...extra,
      traps: L5.map((x, i) => (i === it.answer || !ex || !ex.traps || !ex.traps[x] ? null : plainText(ex.traps[x]))), trick: '', hash: depthHash(it), approved: !!(a && a.h === depthHash(it)) };
  });
  const file = path.join(ROOT, DEPTH_BANK), body = JSON.stringify({ format: 1, bank: 'ace-bank-ochem-depth', batch: DEPTH.batch, status: 'AI-checked only; hidden from students until Thomas approves each item', count: items.length, items });
  if (check) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== body) { stale++; console.error('stale: ' + DEPTH_BANK + ' (run node scripts/build-ace-banks.mjs)'); } }
  else fs.writeFileSync(file, body);
  console.log(`ochem-depth: ${items.length} candidate(s) queued for review, ${items.filter((i) => i.approved).length} approved (served only when approved)`);
}
if (problems.length || stale) { for (const p of problems.slice(0, 30)) console.error('  ' + p); console.error(`build-ace-banks: ${problems.length} format problem(s), ${stale} stale file(s)`); process.exit(1); }
