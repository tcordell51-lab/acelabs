// The GuacaMOLE generator, checked by a separate solver: this file reads each stem the way a student
// would (the numbers and formula on the screen), solves it with its own code and its own constants,
// and checks the keyed choice. node --test tests/loop/
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const G = require(path.join(__dirname, '../../shared/loop/ace-loop-gen-mole.js'));

const NA = 6.022e23, VM = 22.4;
const MASS = { H: 1.008, C: 12.01, N: 14.01, O: 16.00, Na: 22.99, S: 32.07, Cl: 35.45, Ca: 40.08 };
const NAME = { hydrogen: 'H', carbon: 'C', nitrogen: 'N', oxygen: 'O', sodium: 'Na', sulfur: 'S', chlorine: 'Cl', calcium: 'Ca' };
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
function parseFormula(f) { // CH₄ -> { C: 1, H: 4 }
  const out = {}; const re = /([A-Z][a-z]?)([₀-₉]*)/g; let m;
  while ((m = re.exec(f))) { if (!m[1]) continue; const n = m[2] ? Number([...m[2]].map((c) => SUBS.indexOf(c)).join('')) : 1; out[m[1]] = (out[m[1]] || 0) + n; }
  return out;
}
function value(choice) { return G.num(choice); }
function n(s) { return Number(s); }

function solve(stem) {
  let m;
  if ((m = /^How many moles are in ([\d.]+) g of (\S+) \(([\d.]+) g\/mol\)\?$/.exec(stem))) return n(m[1]) / n(m[3]);
  if ((m = /^What is the mass of ([\d.]+) mol of (\S+) \(([\d.]+) g\/mol\)\?$/.exec(stem))) return n(m[1]) * n(m[3]);
  if ((m = /^How many (?:molecules|formula units) are in ([\d.]+) mol of (\S+)\?$/.exec(stem))) return n(m[1]) * NA;
  if ((m = /^How many (?:molecules|formula units) are in ([\d.]+) g of (\S+) \(([\d.]+) g\/mol\)\?$/.exec(stem))) return n(m[1]) / n(m[3]) * NA;
  if ((m = /^How many (\w+) atoms are in ([\d.]+) g of (\S+) \(([\d.]+) g\/mol\)\?$/.exec(stem))) return n(m[2]) / n(m[4]) * parseFormula(m[3])[NAME[m[1]]] * NA;
  if ((m = /^What is the mass of ([\d.]+) L of (\S+) gas at STP \(([\d.]+) g\/mol\)\?$/.exec(stem))) return n(m[1]) / VM * n(m[3]);
  if ((m = /^What percent of the mass of (\S+) is (\w+)\? Use (.+)\.$/.exec(stem))) {
    const f = parseFormula(m[1]); const given = {}; m[3].split(', ').forEach((p) => { const [e, v] = p.split(' = '); given[e] = Number(v); });
    const whole = Object.keys(f).reduce((s, e) => s + given[e] * f[e], 0); const el = NAME[m[2]];
    return given[el] * f[el] / whole * 100;
  }
  throw new Error('solver cannot read: ' + stem);
}

test('given molar masses match the formula', () => {
  for (const it of G.many(300, 101)) {
    const m = /^(?:.*) of (\S+?)(?: gas at STP)? \(([\d.]+) g\/mol\)\?$/.exec(it.stem);
    if (!m) continue;
    const f = parseFormula(m[1]); const mm = Object.keys(f).reduce((s, e) => s + MASS[e] * f[e], 0);
    assert.ok(Math.abs(mm - Number(m[2])) < 0.006, it.stem + ' says ' + m[2] + ', formula gives ' + mm.toFixed(3));
  }
});

test('500 generated questions: the key matches the separate solver and no wrong choice does', () => {
  const items = G.many(500, 20261211);
  assert.strictEqual(items.length, 500);
  for (const it of items) {
    const want = solve(it.stem), got = value(it.choices[it.answer]);
    assert.ok(Math.abs(got - want) / want < 0.006, it.id + ': key ' + it.choices[it.answer] + ' vs solver ' + want);
    it.choices.forEach((c, i) => { if (i !== it.answer) assert.ok(Math.abs(value(c) - want) / want > 0.02, it.id + ': wrong choice ' + c + ' is too close to the answer'); });
  }
});

test('every question has 5 distinct choices, in order, and every wrong choice names its mistake', () => {
  for (const it of G.many(500, 7)) {
    assert.strictEqual(it.choices.length, 5);
    assert.strictEqual(new Set(it.choices).size, 5, it.id);
    const v = it.choices.map(value); for (let i = 1; i < 5; i++) assert.ok(v[i] > v[i - 1], it.id + ' choices out of order');
    it.traps.forEach((t, i) => { if (i === it.answer) assert.strictEqual(t, null); else assert.ok(t && G.FAMILIES[it.fams[i]], it.id + ' choice ' + i + ' has no named mistake'); });
  }
});

test('stems never hand over the method, and no glyphs the house bans', () => {
  for (const it of G.many(500, 99)) {
    const asked = it.stem.replace(/ Use [A-Z][a-z]? = [\d.]+(, [A-Z][a-z]? = [\d.]+)*\.$/, '');
    assert.ok(!/divide|multiply|=|Avogadro|22\.4|moles = mass/i.test(asked), 'stem hints at the method: ' + it.stem);
    const all = [it.stem, it.why].concat(it.choices, it.traps.filter(Boolean), it.steps).join(' ');
    assert.ok(!/\u2014/.test(all), 'em dash in ' + it.id);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(all), 'emoji in ' + it.id);
  }
});

test('ionic compounds are counted in formula units, never molecules', () => {
  for (const it of G.many(500, 5)) if (/(NaCl|NaOH|CaCO₃)/.test(it.stem)) assert.ok(!/molecules/.test(it.stem + it.choices.join(' ')), it.stem);
});

test('all seven kinds come up', () => {
  const kinds = new Set(G.many(200, 3).map((it) => it.sub));
  for (const k of G.KINDS) assert.ok(kinds.has(k), k + ' never generated');
});
