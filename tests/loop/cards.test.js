// Fix cards: every skill the pilot topics can serve has a rule, every reason gives a fix, and every
// link points at a page that exists. node --test tests/loop/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '../..');
const K = require(path.join(ROOT, 'shared/loop/ace-loop-cards.js'));
const G = require(path.join(ROOT, 'shared/loop/ace-loop-gen-mole.js'));
global.window = global;
require(path.join(ROOT, 'shared/ace-skills.js'));
const V = require(path.join(ROOT, 'shared/ace-visuals.js'));

const PILOTS = [['gchem', 'mole-conv', 'data/gchem.json'], ['ochem', 'carbonyl', 'data/ochem.json'],
  ['gchem', 'solutions', 'data/gchem.json'], ['gchem', 'gas-laws', 'data/gchem.json'], ['gchem', 'ph-basics', 'data/gchem.json'],
  ['bio', 'membranes', 'data/bio.json'], ['bio', 'krebs-etc', 'data/bio.json'], ['bio', 'enzymes', 'data/bio.json'],
  ['ochem', 'mech-sne', 'data/ochem.json'], ['ochem', 'ab-ochem', 'data/ochem.json'],
  ['qr', 'pct-of', 'data/qr-topics.json'], ['qr', 'rate-time', 'data/qr-topics.json']];

test('every skill in each pilot topic has a one-line rule', () => {
  for (const [s, t, file] of PILOTS) {
    const items = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')).items.filter((i) => i.section === s && i.topic === t);
    assert.ok(items.filter((i) => (i.difficulty || 2) <= 2).length >= 5, t + ' has 5 easy questions for Starting out');
    const T = K.topic(s, t); assert.ok(T, s + '|' + t);
    for (const it of items) assert.ok(T.rules[it.skill], t + ': no rule for ' + it.skill);
  }
  for (const k of G.KINDS) assert.ok(K.topic('gchem', 'mole-conv').rules[k], 'no rule for generated kind ' + k);
});

test('every reason gives a titled fix with lines, for bank and generated items', () => {
  const bankItem = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ochem.json'), 'utf8')).items.find((i) => i.topic === 'carbonyl');
  const gen = G.many(1, 9)[0], wrong = gen.answer === 0 ? 1 : 0;
  for (const r of Object.keys(K.REASONS)) for (const [it, p] of [[bankItem, 0], [gen, wrong]]) {
    const f = K.fix(r, it, p);
    assert.ok(f.title && f.lines.length >= 1 && f.lines.every((l) => typeof l === 'string' && l.length > 5), r + ' on ' + it.id);
    assert.ok(!f.lines.join(' ').includes('—'), 'em dash in fix ' + r);
  }
  assert.ok(K.fix('trap', gen, wrong).lines[0].includes(gen.traps[wrong].slice(0, 20)), 'trap fix names the picked trap');
});

test('links land on real pages and real boards', () => {
  const boards = new Set(V.tools.filter((x) => x.board).map((x) => x.board));
  for (const key of Object.keys(K.TOPICS)) {
    const T = K.TOPICS[key];
    if (T.board !== null) assert.ok(boards.has(T.board.replace('/see/?b=', '')), key + ' board ' + T.board);
    const p = T.page.split('#')[0].split('?')[0]; assert.ok(fs.existsSync(path.join(ROOT, p, p.endsWith('/') ? 'index.html' : '')), key + ' page ' + T.page);
  }
});

test('each pilot topic has a starting-out lesson with a worked example, and no em dashes', () => {
  PILOTS.forEach(([s, t]) => {
    const L = K.topic(s, t).lesson;
    assert.ok(L && L.hook && L.plain, t + ' has a hook and plain words');
    assert.ok(L.rule.length >= 2, t + ' has rule lines');
    assert.ok(L.example.ask && L.example.steps.length >= 2, t + ' has a worked example');
    assert.ok(!JSON.stringify(L).includes('—'), t + ' has no em dash');
    if (L.picture) assert.ok(fs.existsSync(path.join(ROOT, L.picture.src)) && L.picture.alt, t + ' picture exists with alt text');
  });
});
