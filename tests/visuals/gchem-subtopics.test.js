// Gen Chem subtopic boards (2026-11-25): every canonical Gen Chem subtopic has a cheat sheet board and a
// worked board, the numbers on the worked boards are recomputed here, and the layout stays on the board.
// node --test
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');

global.window = global;
require(path.join(ROOT, 'shared/ace-skills.js'));
const B = require(path.join(ROOT, 'shared/ace-board.js'));
B.files.forEach((f) => require(path.join(ROOT, 'shared/boards/' + f + '.js')));
const S = global.AceSkills || {};

function gcSubtopics() {
  const src = require('node:fs').readFileSync(path.join(ROOT, 'shared/ace-skills.js'), 'utf8');
  const names = JSON.parse(/var NAMES = (\{.*?\});/.exec(src)[1]);
  return Object.keys(names).filter((k) => k.startsWith('gc_'));
}

test('every canonical Gen Chem subtopic has a cheat sheet and a worked board, tagged to it', () => {
  const subs = gcSubtopics();
  assert.ok(subs.length >= 60, 'the taxonomy loaded');
  for (const s of subs) {
    const slug = s.replace(/_/g, '-');
    const cs = B.get('cs-' + slug), wk = B.get('wk-' + slug);
    assert.ok(cs, 'cheat sheet for ' + s);
    assert.ok(wk, 'worked board for ' + s);
    assert.strictEqual(cs.subtopic, s); assert.strictEqual(wk.subtopic, s);
    assert.strictEqual(cs.kind, 'cheat'); assert.strictEqual(wk.kind, 'worked');
    assert.ok(cs.area && wk.area, s + ' carries its outline area');
    assert.strictEqual(cs.section, 'gchem');
  }
  const extra = B.list().filter((b) => b.subtopic && !subs.includes(b.subtopic));
  assert.deepStrictEqual(extra.map((b) => b.id), [], 'no board tagged to a subtopic that does not exist');
});

test('worked boards: every number in calc recomputes', () => {
  let n = 0;
  for (const b of B.list().filter((x) => x.kind === 'worked')) {
    for (const c of b.calc) {
      const got = Function('"use strict"; return (' + c[0] + ');')();
      const tol = c[2] != null ? c[2] : Math.max(1e-9, Math.abs(c[1]) * 0.005);
      assert.ok(Math.abs(got - c[1]) <= tol, b.id + ': ' + c[0] + ' = ' + got + ', board says ' + c[1]);
      n++;
    }
  }
  assert.ok(n >= 80, 'at least 80 recomputed numbers (' + n + ')');
});

test('subtopic boards fit, and keep the house style', () => {
  for (const b of B.list().filter((x) => x.subtopic)) {
    assert.ok(b.fitH <= 700, b.id + ' lays out within 700 board units (' + b.fitH + ')');
    const text = JSON.stringify(b) + b.svg;
    assert.ok(!/!/.test(text.replace(/<!--[\s\S]*?-->/g, '')), b.id + ' has no exclamation mark');
    assert.ok(!/[–—]/.test(text), b.id + ' has no long dashes');
    assert.ok(b.steps.length >= 3 && b.steps.length <= 6, b.id + ' steps');
    for (const m of b.svg.match(/font-size="[\d.]+"/g) || []) assert.ok(parseFloat(m.slice(11)) >= B.kit.MIN_TEXT, b.id + ' text size ' + m);
    for (const l of b.more) assert.ok(/^\/see\/\?b=(cs|wk)-/.test(l.href) ? !!B.get(l.href.split('=')[1]) : true, b.id + ' pair link ' + l.href);
  }
});

test('the mole boards wear the GuacaMOLE avocado', () => {
  for (const id of ['mole-bridge', 'cs-gc-mole-concept']) {
    const svg = B.get(id).svg;
    assert.ok(svg.includes('#8a5a2b') && svg.includes('#3d7a2e'), id + ' draws the pit and the skin');
    assert.ok(svg.includes('MOLES'), id + ' writes MOLES on the pit');
  }
  assert.ok(B.get('mole-bridge').svg.includes('GuacaMOLE'), 'the mole bridge carries the GuacaMOLE label');
  assert.ok(B.get('mole-bridge').steps.some((s) => /Everything goes through the pit/.test(s)), 'step text says everything goes through the pit');
});

void S;
