/*
  audit-full-lengths.js : the PAT forms of the five Ace Labs full-length tests.
  Builds each form exactly as the runner does (PAT.test.build(seed), engine v2), runs every one of
  its 90 items through the independent verifiers (tests/pat/helpers.js checkItem, which never call
  generator code), adds a few form-level checks, and writes the result for the build:
    scripts/bank/out/full-lengths-pat-audit.json   (no figures, counts and problems only)
  Usage: node scripts/pat/audit-full-lengths.js [--sample N]   (--sample adds N extra random-seed
  items per subtest, outside the forms, for the generator audit; default 0)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadEngine, checkItem } = require('../../tests/pat/helpers.js');
const PAT = loadEngine();
const ROOT = path.join(__dirname, '..', '..');
const FORMS = { 1: 'F20261224', 2: 'F20261220', 3: 'F20261227', 4: 'F20261222', 5: 'F20261308' };
const OUT = path.join(ROOT, 'scripts/bank/out/full-lengths-pat-audit.json');
const TYPES = ['keyholes', 'tfe', 'angles', 'holepunch', 'cubes', 'patternfold'];
const CHOICES = { keyholes: 5, tfe: 4, angles: 4, holepunch: 5, cubes: 5, patternfold: 4 };

function engineHash() {
  const dir = path.join(ROOT, 'tools/pat/engine');
  const h = crypto.createHash('sha256');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'pat-store.js' && x !== 'pat-explain.js').sort()) h.update(f + '\n' + fs.readFileSync(path.join(dir, f), 'utf8'));
  return h.digest('hex').slice(0, 16);
}
/* form-level checks the per-item verifiers do not make */
function formChecks(T) {
  const p = [];
  if (T.items.length !== 90) p.push('form has ' + T.items.length + ' items, not 90');
  TYPES.forEach((type, s) => {
    const block = T.items.slice(s * 15, s * 15 + 15);
    if (block.some((it) => it.type !== type)) p.push('items ' + (s * 15 + 1) + ' to ' + (s * 15 + 15) + ' are not all ' + type);
    const keys = [0, 0, 0, 0, 0]; block.forEach((it) => keys[it.answer]++);
    const n = CHOICES[type];
    keys.slice(0, n).forEach((c, i) => { if (c > 6) p.push(type + ': key ' + 'ABCDE'[i] + ' on ' + c + ' of 15'); });
    if (type === 'cubes') {
      // every count question must have exactly one count option equal to the true count (checked per item); the
      // four figures must not repeat
      const figs = new Set(block.map((it) => JSON.stringify(it.figure.cubes)));
      if (figs.size !== 4) p.push('cubes: ' + figs.size + ' distinct figures, want 4');
    }
  });
  T.items.forEach((it, i) => { if (it.n !== undefined && it.n !== i + 1) p.push('item ' + (i + 1) + ' numbered ' + it.n); });
  return p;
}
function audit() {
  const engine = engineHash();
  const out = { format: 1, engine, version: PAT.test.VERSION, when: new Date().toISOString().slice(0, 10), forms: {}, sample: null };
  for (const [t, seed] of Object.entries(FORMS)) {
    const t0 = Date.now();
    const T = PAT.test.build(seed);
    const byType = {}, issues = [];
    T.items.forEach((it, i) => {
      const probs = checkItem(PAT, it);
      const b = byType[it.type] = byType[it.type] || { items: 0, problems: 0, keys: [0, 0, 0, 0, 0].slice(0, CHOICES[it.type]) };
      b.items++; b.keys[it.answer]++;
      if (probs.length) { b.problems++; issues.push({ n: i + 1, type: it.type, problems: probs }); }
    });
    const form = formChecks(T);
    out.forms[seed] = { test: Number(t), seed, items: T.items.length, problems: issues.length + form.length, byType, issues, form, ms: Date.now() - t0 };
    console.log('FL' + t + ' ' + seed + ': ' + T.items.length + ' items, ' + issues.length + ' item problems, ' + form.length + ' form problems (' + (Date.now() - t0) + ' ms)');
    issues.forEach((x) => console.log('   item ' + x.n + ' ' + x.type + ': ' + x.problems.join('; ')));
    form.forEach((x) => console.log('   form: ' + x));
  }
  const ix = process.argv.indexOf('--sample');
  const N = ix > 0 ? Number(process.argv[ix + 1]) : 0;
  if (N) {
    const gen = {
      keyholes: (s, i) => (i % 2 ? PAT.keyholesCSG.generate(s) : PAT.keyholes.generate(s, ['medium', 'hard', 'brutal'][i % 3])),
      tfe: (s, i) => (i % 2 ? PAT.tfeCSG.generate(s) : PAT.tfe.generate(s)),
      angles: (s) => PAT.angles.generate(s),
      holepunch: (s, i) => PAT.holepunch.generate(s, { folds: 2 + (i % 2), halfHoles: i % 3 === 0 }),
      cubes: (s, i) => PAT.cubes.generateSet(s, 4, 'ABCD'[i % 4])[i % 4],
      patternfold: (s, i) => (i % 2 ? PAT.patternfoldPoly.generate(s, { kind: ['box', 'triprism', 'pyramid', 'tetra'][(i >> 1) % 4] }) : PAT.patternfold.generate(s))
    };
    out.sample = {};
    for (const type of TYPES) {
      const r = out.sample[type] = { items: 0, problems: 0, issues: {}, keys: [0, 0, 0, 0, 0].slice(0, CHOICES[type]) };
      for (let i = 0; i < N; i++) {
        const seed = 770001 + i * 7919 + type.length * 13;
        const it = gen[type](seed, i); if (!it.meta) it.meta = {};
        const probs = checkItem(PAT, it);
        r.items++; r.keys[it.answer]++;
        if (probs.length) { r.problems++; probs.forEach((x) => { r.issues[x] = (r.issues[x] || 0) + 1; }); }
      }
      console.log('sample ' + type + ': ' + r.problems + ' of ' + r.items + ' with problems, keys ' + r.keys.join('/') + (Object.keys(r.issues).length ? ' ' + JSON.stringify(r.issues) : ''));
    }
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
}
audit();
