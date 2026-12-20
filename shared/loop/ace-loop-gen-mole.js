/* ace-loop-gen-mole.js : GuacaMOLE question generator for the mastery loop (Gen Chem, mole conversions).

   The code picks the numbers, works the key itself, and builds every wrong choice from one named
   mistake, so each wrong choice carries its trap line. Trap families are the GuacaMOLE page's own
   (gc/guacamole/guac-walk.js): inverted, skip, stop, exit, atoms, plus pct for percent by mass.
   tests/loop/mole-gen.test.js re-solves every generated stem with separate code and checks the key.

   Constants: Avogadro 6.022 x 10^23 per mol; molar volume 22.4 L/mol at STP (0 C, 1 atm), as on the
   GuacaMOLE board. Atomic masses: H 1.008, C 12.01, N 14.01, O 16.00, Na 22.99, S 32.07, Cl 35.45, Ca 40.08.

   AceLoopGenMole.make(seed) -> one item; .many(n, seed) -> n items; .KINDS; .FAMILIES */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AceLoopGenMole = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NA = 6.022e23, VM = 22.4;
  var AM = { H: 1.008, C: 12.01, N: 14.01, O: 16.00, Na: 22.99, S: 32.07, Cl: 35.45, Ca: 40.08 };
  var NAMES = { H: 'hydrogen', C: 'carbon', N: 'nitrogen', O: 'oxygen', Na: 'sodium', S: 'sulfur', Cl: 'chlorine', Ca: 'calcium' };
  // formula as [element, count] pairs, in the order it is written
  var CPDS = [
    { f: [['H', 2], ['O', 1]], name: 'water' }, { f: [['C', 1], ['O', 2]], name: 'carbon dioxide', gas: true },
    { f: [['C', 1], ['H', 4]], name: 'methane', gas: true }, { f: [['N', 1], ['H', 3]], name: 'ammonia', gas: true },
    { f: [['O', 2]], name: 'oxygen gas', gas: true, di: true }, { f: [['N', 2]], name: 'nitrogen gas', gas: true, di: true },
    { f: [['Cl', 2]], name: 'chlorine gas', gas: true, di: true }, { f: [['Na', 1], ['Cl', 1]], name: 'sodium chloride', ionic: true },
    { f: [['C', 6], ['H', 12], ['O', 6]], name: 'glucose' }, { f: [['Ca', 1], ['C', 1], ['O', 3]], name: 'calcium carbonate', ionic: true },
    { f: [['H', 2], ['S', 1], ['O', 4]], name: 'sulfuric acid' }, { f: [['Na', 1], ['O', 1], ['H', 1]], name: 'sodium hydroxide', ionic: true }
  ];
  var SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
  var SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  var FAMILIES = {
    inverted: { name: 'Flipped the operation', fix: 'Into the pit you divide; out of the pit you multiply.' },
    skip: { name: 'Skipped the pit', fix: 'Go into the pit first: two arrows, never one.' },
    stop: { name: 'Stopped too early', fix: 'Moles are halfway, so take the exit they asked for.' },
    exit: { name: 'Wrong exit', fix: 'Grams use molar mass, particles use 6.022 × 10²³, liters at STP use 22.4.' },
    atoms: { name: 'Atom count slip', fix: 'Count atoms per molecule before the last step.' },
    pct: { name: 'Percent slip', fix: 'Mass of that element in one formula unit, over the whole molar mass, times 100.' }
  };
  var KINDS = ['g2mol', 'mol2g', 'mol2part', 'g2part', 'g2atoms', 'L2g', 'pct'];

  function rng(seed) { var s = seed >>> 0; return function () { s += 0x6D2B79F5; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(a, rnd) { return a[Math.floor(rnd() * a.length)]; }
  function formula(c) { return c.f.map(function (p) { return p[0] + (p[1] > 1 ? String(p[1]).split('').map(function (d) { return SUB[d]; }).join('') : ''); }).join(''); }
  function molarMass(c) { return Math.round(c.f.reduce(function (s, p) { return s + AM[p[0]] * p[1]; }, 0) * 100) / 100; }
  function atomsPer(c) { return c.f.reduce(function (s, p) { return s + p[1]; }, 0); }

  /* 3 significant figures; scientific notation outside 0.001 to 99,999. */
  function sig3(x) { if (x === 0) return 0; var e = Math.floor(Math.log10(Math.abs(x))); var f = Math.pow(10, 2 - e); return Math.round(x * f) / f; }
  function fmt(x, unit) {
    var v = sig3(x), a = Math.abs(v), s;
    if (a !== 0 && (a < 0.001 || a >= 1e5)) {
      var e = Math.floor(Math.log10(a)), m = v / Math.pow(10, e);
      if (Math.abs(m) >= 9.995) { m /= 10; e += 1; }
      s = m.toFixed(2) + ' × 10' + String(e).split('').map(function (d) { return SUP[d]; }).join('');
    } else {
      var e2 = a === 0 ? 0 : Math.floor(Math.log10(a)), dp = Math.max(0, 2 - e2);
      s = v.toFixed(dp);
    }
    return unit ? s + ' ' + unit : s;
  }
  function num(s) { // the value a formatted choice shows, for ordering and checks
    var m = /^(-?[\d.]+)(?: × 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?/.exec(s); if (!m) return NaN;
    var inv = { '⁻': '-', '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
    var e = m[2] ? Number(m[2].split('').map(function (c) { return inv[c]; }).join('')) : 0;
    return Number(m[1]) * Math.pow(10, e);
  }
  var MOLES = [0.125, 0.200, 0.250, 0.400, 0.500, 0.750, 1.20, 1.50, 2.00, 2.50, 3.00, 4.00];

  /* One question of one kind: { stem, key, unit, wrong: [{ v, fam, why }], steps, why } */
  function build(kind, rnd) {
    var c, M, n, m, V, k, el, out;
    if (kind === 'L2g') c = pick(CPDS.filter(function (x) { return x.gas; }), rnd);
    else if (kind === 'g2atoms') c = pick(CPDS.filter(function (x) { return atomsPer(x) > 1 && x.f.some(function (p) { return p[1] >= 2; }); }), rnd);
    else if (kind === 'pct') c = pick(CPDS.filter(function (x) { return x.f.length >= 2; }), rnd);
    else c = pick(CPDS, rnd);
    var F = formula(c); M = molarMass(c); n = pick(MOLES, rnd);
    var U = c.ionic ? 'formula units' : 'molecules';  // ionic compounds have no molecules
    var Ms = M.toFixed(2) + ' g/mol';
    if (kind === 'g2mol') {
      m = sig3(n * M); var ans = m / M;
      out = { stem: 'How many moles are in ' + fmt(m, 'g') + ' of ' + F + ' (' + Ms + ')?', key: ans, unit: 'mol',
        wrong: [{ v: m * M, fam: 'inverted', why: 'multiplied by the molar mass instead of dividing' },
          { v: M / m, fam: 'inverted', why: 'divided the wrong way (molar mass over grams)' },
          { v: m / VM, fam: 'exit', why: 'used 22.4 L/mol on grams' },
          { v: m / M * NA, fam: 'exit', why: 'kept going out to particles; the question asked for moles' }],
        steps: ['Grams go into the pit: divide by molar mass.', fmt(m, 'g') + ' ÷ ' + Ms + ' = ' + fmt(ans, 'mol') + '.'] };
    } else if (kind === 'mol2g') {
      var a2 = n * M;
      out = { stem: 'What is the mass of ' + fmt(n, 'mol') + ' of ' + F + ' (' + Ms + ')?', key: a2, unit: 'g',
        wrong: [{ v: n / M, fam: 'inverted', why: 'divided by the molar mass on the way out' },
          { v: M / n, fam: 'inverted', why: 'divided molar mass by moles' },
          { v: n * VM, fam: 'exit', why: 'used the liters exit (22.4) instead of grams' },
          { v: n, fam: 'stop', why: 'stopped in the pit and called moles grams' }],
        steps: ['Out of the pit to grams: multiply by molar mass.', fmt(n, 'mol') + ' × ' + Ms + ' = ' + fmt(a2, 'g') + '.'] };
    } else if (kind === 'mol2part') {
      var a3 = n * NA;
      out = { stem: 'How many ' + U + ' are in ' + fmt(n, 'mol') + ' of ' + F + '?', key: a3, unit: U,
        wrong: [{ v: n / NA, fam: 'inverted', why: 'divided by Avogadro on the way out' },
          { v: n * VM, fam: 'exit', why: 'used the liters exit (22.4)' },
          { v: n * M, fam: 'exit', why: 'used the grams exit (molar mass)' },
          { v: NA / n, fam: 'inverted', why: 'divided Avogadro by moles' }],
        steps: ['Out of the pit to particles: multiply by 6.022 × 10²³.', fmt(n, 'mol') + ' × 6.022 × 10²³ = ' + fmt(a3, 'molecules') + '.'] };
    } else if (kind === 'g2part') {
      m = sig3(n * M); var a4 = m / M * NA;
      out = { stem: 'How many ' + U + ' are in ' + fmt(m, 'g') + ' of ' + F + ' (' + Ms + ')?', key: a4, unit: U,
        wrong: [{ v: m * NA, fam: 'skip', why: 'multiplied grams by Avogadro, with no stop at moles' },
          { v: M / m * NA, fam: 'inverted', why: 'divided the wrong way going into the pit' },
          { v: m / M, fam: 'stop', why: 'stopped in the pit (that is moles, not ' + U + ')' },
          { v: m / M * VM, fam: 'exit', why: 'took the liters exit instead of particles' }],
        steps: ['Into the pit: ' + fmt(m, 'g') + ' ÷ ' + Ms + ' = ' + fmt(m / M, 'mol') + '.', 'Out to particles: × 6.022 × 10²³ = ' + fmt(a4, U) + '.'] };
    } else if (kind === 'g2atoms') {
      var p = pick(c.f.filter(function (q) { return q[1] >= 2; }), rnd); el = p[0]; k = p[1];
      m = sig3(n * M); var mol = m / M, a5 = mol * k * NA, tot = atomsPer(c);
      out = { stem: 'How many ' + NAMES[el] + ' atoms are in ' + fmt(m, 'g') + ' of ' + F + ' (' + Ms + ')?', key: a5, unit: 'atoms',
        wrong: [{ v: mol * NA, fam: 'atoms', why: 'counted ' + U + ', not ' + NAMES[el] + ' atoms (each ' + F + ' has ' + k + ')' },
          { v: mol * tot * NA, fam: 'atoms', why: 'counted every atom in ' + F + ', not just ' + NAMES[el] },
          { v: m * k * NA, fam: 'skip', why: 'went from grams straight to atoms, with no stop at moles' },
          { v: mol * k, fam: 'stop', why: 'stopped at moles of ' + NAMES[el] + ' atoms' }],
        steps: ['Into the pit: ' + fmt(m, 'g') + ' ÷ ' + Ms + ' = ' + fmt(mol, 'mol') + ' of ' + F + '.', 'Each ' + F + ' holds ' + k + ' ' + NAMES[el] + ' atoms: × ' + k + ' = ' + fmt(mol * k, 'mol') + '.', 'Out to particles: × 6.022 × 10²³ = ' + fmt(a5, 'atoms') + '.'] };
    } else if (kind === 'L2g') {
      V = sig3(n * VM); var a6 = V / VM * M, half = c.di ? molarMass({ f: [[c.f[0][0], 1]] }) : null;
      var w6 = [{ v: V * M, fam: 'skip', why: 'multiplied liters by molar mass, with no stop at moles' },
        { v: V / VM, fam: 'stop', why: 'stopped in the pit and called moles grams' },
        { v: VM / V * M, fam: 'inverted', why: 'divided 22.4 by the liters' }];
      w6.push(half ? { v: V / VM * half, fam: 'atoms', why: 'used the single-atom mass; ' + F + ' is diatomic' } : { v: V / VM * NA, fam: 'exit', why: 'took the particles exit instead of grams' });
      out = { stem: 'What is the mass of ' + fmt(V, 'L') + ' of ' + F + ' gas at STP (' + Ms + ')?', key: a6, unit: 'g', wrong: w6,
        steps: ['Into the pit from liters at STP: ' + fmt(V, 'L') + ' ÷ 22.4 L/mol = ' + fmt(V / VM, 'mol') + '.', 'Out to grams: × ' + Ms + ' = ' + fmt(a6, 'g') + '.'] };
    } else { // pct
      var pp = pick(c.f, rnd); el = pp[0]; k = pp[1];
      var dp = function (e) { return e === 'H' ? 3 : 2; };
      var Mx = c.f.reduce(function (s, q) { return s + AM[q[0]] * q[1]; }, 0), part = AM[el] * k, a7 = part / Mx * 100;
      var given = c.f.map(function (q) { return q[0] + ' = ' + AM[q[0]].toFixed(q[0] === 'H' ? 3 : 2); }).join(', ');
      var w7 = [{ v: k / atomsPer(c) * 100, fam: 'pct', why: 'used the share of atoms, not the share of mass' },
        { v: part / (Mx - part) * 100, fam: 'pct', why: 'divided by the rest of the formula instead of the whole' },
        { v: 100 - a7, fam: 'pct', why: 'gave the percent of everything except ' + NAMES[el] }];
      w7.push(k > 1 ? { v: AM[el] / Mx * 100, fam: 'atoms', why: 'forgot the subscript ' + k + ' on ' + el } : { v: a7 / 100, fam: 'pct', why: 'stopped at the fraction and never multiplied by 100' });
      out = { stem: 'What percent of the mass of ' + F + ' is ' + NAMES[el] + '? Use ' + given + '.', key: a7, unit: '%', wrong: w7,
        steps: ['Mass of ' + el + ' in one ' + F + ': ' + (k > 1 ? k + ' × ' + AM[el].toFixed(dp(el)) + ' = ' : '') + part.toFixed(dp(el)) + ' g.', 'Whole formula: ' + Mx.toFixed(2) + ' g/mol.', part.toFixed(dp(el)) + ' ÷ ' + Mx.toFixed(2) + ' × 100 = ' + fmt(a7, '%').replace(' %', '%') + '.'] };
    }
    out.kind = kind;
    return out;
  }

  var SKILL = { g2mol: 'gc_mole_concept', mol2g: 'gc_mole_concept', mol2part: 'gc_mole_concept', g2part: 'gc_mole_concept', g2atoms: 'gc_mole_concept', L2g: 'gc_mole_concept', pct: 'gc_density_composition' };
  var SUBSKILL = { g2mol: 'Grams to moles', mol2g: 'Moles to grams', mol2part: 'Moles to particles', g2part: 'Grams to particles', g2atoms: 'Atoms in a sample', L2g: 'Gas liters to grams', pct: 'Percent by mass' };

  /* One finished item in the shared question format, or null if the choices collide. */
  function make(seed, kind) {
    var rnd = rng(seed); kind = kind || pick(KINDS, rnd);
    var q = build(kind, rnd), unit = q.unit === '%' ? '%' : q.unit;
    var rows = [{ t: fmt(q.key, unit), ok: true }].concat(q.wrong.map(function (w) { return { t: fmt(w.v, unit), fam: w.fam, why: w.why, v: w.v }; }));
    if (q.unit === '%') rows.forEach(function (r) { r.t = r.t.replace(' %', '%'); });
    var texts = rows.map(function (r) { return r.t; });
    if (texts.some(function (t, i) { return texts.indexOf(t) !== i; })) return null;
    if (rows.some(function (r) { return !isFinite(num(r.t)) || num(r.t) <= 0; })) return null;
    rows.sort(function (a, b) { return num(a.t) - num(b.t); });
    var answer = rows.findIndex(function (r) { return r.ok; });
    return {
      id: 'gen:mole:' + kind + ':' + seed, section: 'gchem', topic: 'mole-conv', topicName: 'Mole Conversions',
      skill: SKILL[kind], skillName: kind === 'pct' ? 'Density and composition' : 'Mole concept', canon: SKILL[kind], sub: kind, subName: SUBSKILL[kind], difficulty: kind === 'g2atoms' || kind === 'pct' || kind === 'L2g' ? 3 : kind === 'g2part' ? 2 : 1,
      stem: q.stem, choices: rows.map(function (r) { return r.t; }), answer: answer,
      why: 'Everything goes through the pit. ' + q.steps.join(' '),
      traps: rows.map(function (r) { return r.ok ? null : FAMILIES[r.fam].name + '. You ' + r.why + '.'; }),
      fams: rows.map(function (r) { return r.ok ? null : r.fam; }),
      steps: q.steps, trick: 'GuacaMOLE: moles are the pit. Grams, particles and liters all go through it.', generated: true
    };
  }
  function many(n, seed, kinds) {
    var out = [], stems = {}, s = seed >>> 0, tries = 0;
    while (out.length < n && tries < n * 20) { tries += 1; s = (s + 2654435761) >>> 0; var it = make(s, kinds ? kinds[out.length % kinds.length] : null); var near = it && it.stem.replace(/^\D+?(?=[\d])/, '').split(' (')[0];  // same amount of the same compound, asked another way
      if (it && !stems[it.stem] && !stems[near]) { stems[it.stem] = 1; stems[near] = 1; out.push(it); } }
    return out;
  }
  return { make: make, many: many, KINDS: KINDS, SUBSKILL: SUBSKILL, FAMILIES: FAMILIES, fmt: fmt, num: num };
});
