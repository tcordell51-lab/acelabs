// The after-miss panel for an item that carries a walk-through (shared/ace-question.js):
// the answer line, the trap in the letter picked FIRST, the steps, the check question, then
// See it and Try one like it. Short lines, never one block of text.
// node --test tests/shell/ace-question-walk.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', '..');
const item = () => ({ id: 'oc:T1', section: 'ochem', topic: 'mech-sne', topicName: 'Substitution and elimination', stem: 'Which mechanism?', choices: ['SN1', 'SN2', 'E1', 'E2', 'None'], answer: 1,
  why: 'SN2 with inversion.', steps: ['Second order: SN2.', 'Backside attack.', 'The center inverts.'], traps: ['Trap in A.', null, 'Trap in C.', 'Trap in D.', 'Trap in E.'],
  check: { q: 'What does DMSO favor?', a: 'SN2.' }, walk: 'standard' });
function page(withVisuals) {
  const dom = new JSDOM('<!doctype html><body><div id="h"></div></body>', { runScripts: 'outside-only' });
  if (withVisuals) dom.window.AceVisuals = { chip: () => { const b = dom.window.document.createElement('button'); b.textContent = 'See it'; b.setAttribute('data-see-id', 'board-1'); return b; } };
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'shared', 'ace-question.js'), 'utf8'));
  return dom;
}
const titles = (fb) => [...fb.querySelectorAll('dt')].map((d) => d.textContent);

test('after a miss: answer line, the trap in the first pick, steps, check question, See it, Try one like it', () => {
  const dom = page(true), host = dom.window.document.getElementById('h');
  const q = dom.window.AceQuestion.mount(host, item(), { onRetry() {}, onNext() {} });
  q.pick(2, false); q.pick(3, false); q.check();          // first pick C, final pick D: both miss
  const fb = host.querySelector('.aui-q__fb');
  assert.strictEqual(fb.querySelector('.aui-q__verdict').textContent, 'Not this time. The answer is B.');
  assert.deepStrictEqual(titles(fb), ['Why', 'The trap in C, your first pick', 'How to get there', 'Check yourself']);
  const blocks = [...fb.querySelectorAll('dl')];
  assert.strictEqual(blocks[0].querySelector('dd').textContent, 'SN2 with inversion.');
  assert.strictEqual(blocks[1].querySelector('dd').textContent, 'Trap in C.');
  assert.strictEqual(fb.querySelectorAll('.aui-q__steps li').length, 3);
  const det = fb.querySelector('.aui-q__check details');
  assert.strictEqual(fb.querySelector('.aui-q__check-q').textContent, 'What does DMSO favor?');
  assert.strictEqual(det.open, false, 'the check answer waits for a tap');
  assert.strictEqual(det.querySelector('p').textContent, 'SN2.');
  // order on the page: the panel blocks, then See it, then Next and Try one like it
  const order = [...fb.children].map((n) => (n.matches('.aui-q__verdict') ? 'verdict' : n.matches('.aui-q__check') ? 'check' : n.matches('dl') ? 'block' : n.matches('.aui-q__seerow') ? 'see' : n.matches('.aui-q__actions') ? 'actions' : n.className));
  assert.deepStrictEqual(order, ['verdict', 'block', 'block', 'block', 'check', 'see', 'actions']);
  assert.ok(fb.querySelector('[data-act="retry"]')); assert.strictEqual(fb.querySelector('[data-act="retry"]').textContent, 'Try one like it');
  assert.ok(!/wrong|incorrect|failed/i.test(fb.textContent));
  for (const dd of fb.querySelectorAll('dd')) for (const line of [...dd.querySelectorAll('li, p')].map((n) => n.textContent).concat(dd.children.length ? [] : [dd.textContent])) assert.ok(line.length <= 170, 'short lines: ' + line);
});

test('first pick right, then switched away: the trap shown is the final pick', () => {
  const dom = page(false), host = dom.window.document.getElementById('h');
  const q = dom.window.AceQuestion.mount(host, item(), {});
  q.pick(1, false); q.pick(4, false); q.check();
  assert.deepStrictEqual(titles(host.querySelector('.aui-q__fb')), ['Why', 'The trap in E', 'How to get there', 'Check yourself']);
});

test('a right answer shows no trap; an item with no walk-through keeps its one paragraph', () => {
  const dom = page(false), host = dom.window.document.getElementById('h');
  let q = dom.window.AceQuestion.mount(host, item(), {});
  q.pick(1, false); q.check();
  assert.deepStrictEqual(titles(host.querySelector('.aui-q__fb')), ['Why', 'How to get there', 'Check yourself']);
  const plain = { id: 'oc:T2', section: 'ochem', topic: 't', stem: 'Q', choices: ['a', 'b', 'c', 'd', 'e'], answer: 0, why: 'One paragraph.' };
  q = dom.window.AceQuestion.mount(host, plain, {});
  q.pick(2, false); q.check();
  assert.deepStrictEqual(titles(host.querySelector('.aui-q__fb')), ['Why']);
});

test('review mode (coach sitting): revealed as a miss, every trap listed, check answer open, nothing recorded', () => {
  const dom = page(true), host = dom.window.document.getElementById('h');
  let answered = 0;
  dom.window.AceQuestion.mount(host, item(), { review: true, seeIt: false, onAnswer() { answered++; } });
  const fb = host.querySelector('.aui-q__fb');
  assert.strictEqual(fb.hidden, false);
  assert.deepStrictEqual(titles(fb), ['Why', 'The trap in A', 'The trap in C', 'The trap in D', 'The trap in E', 'How to get there', 'Check yourself']);
  assert.strictEqual(fb.querySelector('.aui-q__check details').open, true);
  const choices = [...host.querySelectorAll('.aui-q__choice')];
  assert.ok(choices.every((b) => b.disabled)); assert.strictEqual(choices.length, 5);
  assert.strictEqual(choices[1].getAttribute('data-state'), 'right'); assert.match(choices[1].textContent, /Correct answer/);
  assert.strictEqual(host.querySelector('.aui-q__stem').textContent, 'Which mechanism?');
  assert.ok(!fb.querySelector('[data-act="next"]')); assert.ok(!fb.querySelector('.aui-q__seerow')); assert.strictEqual(answered, 0);
});
